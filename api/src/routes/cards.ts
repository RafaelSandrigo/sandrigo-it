import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import type { Logger } from 'pino';
import type { z } from 'zod';
import { presentCard } from '../cards/presenter.js';
import type { CardChanges, CardRepository } from '../cards/repository.js';
import {
  CardIdSchema,
  CreateCardSchema,
  UpdateCardSchema,
  VoterIdSchema,
  invalidFields,
  type UpdateCardInput,
} from '../cards/validation.js';
import { ImageTooLargeError, NotFoundError, ValidationError } from '../http/errors.js';
import type { ImageService } from '../images/image-service.js';

export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
// Folga para os campos de texto do multipart; o nginx tem o mesmo teto (client_max_body_size).
const MAX_BODY_BYTES = 9 * 1024 * 1024;
const TEXT_FIELDS = ['title', 'description', 'authorName', 'status', 'priority', 'dependsOn', 'removeImage'] as const;

type Form = Record<string, string | File | (string | File)[]>;

export interface CardRoutesDeps {
  cards: CardRepository;
  images: ImageService;
  logger: Logger;
}

function parse<T extends z.ZodType>(schema: T, data: unknown): z.infer<T> {
  const result = schema.safeParse(data);
  if (!result.success) {
    throw new ValidationError(invalidFields(result.error));
  }
  return result.data;
}

function cardIdOf(c: Context): string {
  const id = c.req.param('id') ?? '';
  if (!CardIdSchema.safeParse(id).success) {
    throw new NotFoundError('card', id);
  }
  return id;
}

/** X-Voter-Id é opcional nas leituras e edições: um valor malformado conta como ausente. */
function optionalVoterId(c: Context): string | undefined {
  const parsed = VoterIdSchema.safeParse(c.req.header('X-Voter-Id'));
  return parsed.success ? parsed.data : undefined;
}

function requiredVoterId(c: Context): string {
  const voterId = optionalVoterId(c);
  if (!voterId) {
    throw new ValidationError(['X-Voter-Id']);
  }
  return voterId;
}

function textFields(form: Form): Record<string, unknown> {
  return Object.fromEntries(TEXT_FIELDS.filter((name) => name in form).map((name) => [name, form[name]]));
}

/** Bytes do arquivo enviado em "image", ou null se nenhum arquivo foi escolhido. */
async function readUpload(form: Form): Promise<Uint8Array | null> {
  const value = form.image;
  if (!(value instanceof File) || value.size === 0) {
    return null;
  }
  if (value.size > MAX_IMAGE_BYTES) {
    throw new ImageTooLargeError(value.size, MAX_IMAGE_BYTES);
  }
  return new Uint8Array(await value.arrayBuffer());
}

function textChanges(input: UpdateCardInput): CardChanges {
  const { removeImage: _removeImage, dependsOn: _dependsOn, ...changes } = input;
  return Object.fromEntries(Object.entries(changes).filter(([, value]) => value !== undefined));
}

export function cardRoutes({ cards, images, logger }: CardRoutesDeps): Hono {
  const routes = new Hono();
  const limitBody = bodyLimit({
    maxSize: MAX_BODY_BYTES,
    onError: (c) => c.json({ error: 'payload_too_large' }, 413),
  });

  // Apagar o arquivo antigo é limpeza: se falhar, o card já está certo e só sobra um arquivo órfão.
  async function removeImageQuietly(key: string): Promise<void> {
    await images.remove(key).catch((error: unknown) => {
      logger.warn({ event: 'image.remove_failed', imageKey: key, err: error });
    });
  }

  routes.get('/', async (c) => {
    const list = await cards.list(optionalVoterId(c));
    return c.json(list.map(presentCard));
  });

  routes.post('/', limitBody, async (c) => {
    const form: Form = await c.req.parseBody();
    const { dependsOn, ...input } = parse(CreateCardSchema, textFields(form));
    const upload = await readUpload(form);
    const imageKey = upload ? await images.store(upload) : null;
    try {
      const card = await cards.create({ ...input, imageKey }, dependsOn);
      return c.json(presentCard(card), 201);
    } catch (error) {
      if (imageKey) {
        await removeImageQuietly(imageKey);
      }
      throw error;
    }
  });

  routes.patch('/:id', limitBody, async (c) => {
    const id = cardIdOf(c);
    const form: Form = await c.req.parseBody();
    const input = parse(UpdateCardSchema, textFields(form));
    const upload = await readUpload(form);
    const removeImage = input.removeImage === 'true';
    const changes = textChanges(input);
    const { dependsOn } = input;
    if (upload && removeImage) {
      throw new ValidationError(['image', 'removeImage']);
    }
    if (!upload && !removeImage && !dependsOn && Object.keys(changes).length === 0) {
      throw new ValidationError([]);
    }
    // Confere antes de converter a imagem: não grava arquivo para um card que não existe.
    if (upload && !(await cards.exists(id))) {
      throw new NotFoundError('card', id);
    }
    if (upload) {
      changes.imageKey = await images.store(upload);
    } else if (removeImage) {
      changes.imageKey = null;
    }

    // Se nada for gravado (card sumiu, dependência inválida, ciclo), a imagem recém-convertida vira lixo.
    const discardNewImage = async (): Promise<void> => {
      if (changes.imageKey) {
        await removeImageQuietly(changes.imageKey);
      }
    };
    const result = await cards
      .update(id, changes, { voterId: optionalVoterId(c), dependsOn })
      .catch(async (error: unknown) => {
        await discardNewImage();
        throw error;
      });
    if (!result) {
      await discardNewImage();
      throw new NotFoundError('card', id);
    }
    const replaced = result.previousImageKey && 'imageKey' in changes && result.previousImageKey !== changes.imageKey;
    if (replaced && result.previousImageKey) {
      await removeImageQuietly(result.previousImageKey);
    }
    return c.json(presentCard(result.card));
  });

  routes.delete('/:id', async (c) => {
    const id = cardIdOf(c);
    if (!(await cards.softDelete(id))) {
      throw new NotFoundError('card', id);
    }
    return c.body(null, 204);
  });

  routes.post('/:id/vote', async (c) => {
    const id = cardIdOf(c);
    const voterId = requiredVoterId(c);
    const result = await cards.toggleVote(id, voterId);
    if (!result) {
      throw new NotFoundError('card', id);
    }
    return c.json(result);
  });

  return routes;
}
