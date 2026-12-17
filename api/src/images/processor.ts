import sharp from 'sharp';

export const MAX_IMAGE_SIDE = 1600;

// Formatos de foto e print. SVG fica de fora: é um documento (XML) e não uma imagem rasterizada.
const ACCEPTED_FORMATS = new Set(['jpeg', 'png', 'webp', 'gif', 'avif', 'heif']);

// Teto de pixels decodificados: barra "bombas" de descompressão (um PNG pequeno que vira gigapixels).
const MAX_INPUT_PIXELS = 40_000_000;

export class InvalidImageError extends Error {
  constructor(detail: string, options?: ErrorOptions) {
    super(`Expected a decodable image (${[...ACCEPTED_FORMATS].join(', ')}): ${detail}`, options);
    this.name = 'InvalidImageError';
  }
}

/**
 * Reconverte qualquer imagem aceita para WebP (docs/adr/0002): aplica a rotação do EXIF, reduz para no
 * máximo MAX_IMAGE_SIDE no maior lado e descarta os metadados (o sharp só os copia com withMetadata).
 */
export async function toWebp(input: Uint8Array): Promise<Buffer> {
  const format = await detectFormat(input);
  if (!ACCEPTED_FORMATS.has(format)) {
    throw new InvalidImageError(`got format "${format}"`);
  }
  try {
    return await sharp(input, { limitInputPixels: MAX_INPUT_PIXELS, animated: false })
      .rotate()
      .resize({ width: MAX_IMAGE_SIDE, height: MAX_IMAGE_SIDE, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer();
  } catch (error) {
    throw new InvalidImageError('could not convert', { cause: error });
  }
}

async function detectFormat(input: Uint8Array): Promise<string> {
  try {
    const { format } = await sharp(input, { limitInputPixels: MAX_INPUT_PIXELS }).metadata();
    return format ?? 'unknown';
  } catch (error) {
    throw new InvalidImageError('could not read the file', { cause: error });
  }
}
