import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { InvalidImageError, toWebp } from '../src/images/processor.js';
import { createDiskImageStorage } from '../src/images/storage.js';

describe('toWebp (docs/adr/0002)', () => {
  it('remove os metadados, como EXIF e GPS', async () => {
    const withExif = await sharp({ create: { width: 20, height: 10, channels: 3, background: 'blue' } })
      .jpeg()
      .withExif({ IFD0: { Copyright: 'Ana', Artist: 'Ana' } })
      .toBuffer();
    expect((await sharp(withExif).metadata()).exif).toBeDefined();

    const output = await toWebp(withExif);

    const metadata = await sharp(output).metadata();
    expect(metadata.format).toBe('webp');
    expect(metadata.exif).toBeUndefined();
  });

  it('aplica a rotação do EXIF antes de descartá-lo', async () => {
    // Orientação 6: a foto foi tirada com o celular de lado e precisa girar 90°.
    const sideways = await sharp({ create: { width: 40, height: 10, channels: 3, background: 'red' } })
      .jpeg()
      .withMetadata({ orientation: 6 })
      .toBuffer();

    const { width, height } = await sharp(await toWebp(sideways)).metadata();

    expect([width, height]).toEqual([10, 40]);
  });

  it('não aumenta imagens pequenas', async () => {
    const small = await sharp({ create: { width: 30, height: 20, channels: 3, background: 'red' } }).png().toBuffer();

    const { width, height } = await sharp(await toWebp(small)).metadata();

    expect([width, height]).toEqual([30, 20]);
  });

  it('lança InvalidImageError para bytes que não são imagem', async () => {
    await expect(toWebp(new TextEncoder().encode('texto'))).rejects.toBeInstanceOf(InvalidImageError);
  });
});

describe('createDiskImageStorage', () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'modboard-storage-'));
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('grava <chave>.webp sem deixar arquivo temporário e apaga depois', async () => {
    const storage = createDiskImageStorage(dir);
    const key = 'a'.repeat(32);

    await storage.save(key, Buffer.from('webp'));
    expect(await readdir(dir)).toEqual([`${key}.webp`]);

    await storage.delete(key);
    expect(await readdir(dir)).toEqual([]);
  });

  it('apagar um arquivo que não existe não é erro', async () => {
    await expect(createDiskImageStorage(dir).delete('b'.repeat(32))).resolves.toBeUndefined();
  });

  it.each(['../../etc/passwd', 'A'.repeat(32), 'a'.repeat(31)])('recusa a chave %s', async (key) => {
    const storage = createDiskImageStorage(dir);

    await expect(storage.save(key, Buffer.from('x'))).rejects.toThrow(/key/);
    await expect(storage.delete(key)).rejects.toThrow(/key/);
  });
});
