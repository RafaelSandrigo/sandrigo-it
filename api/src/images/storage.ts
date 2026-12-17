import { randomBytes } from 'node:crypto';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

/** Onde as imagens ficam (docs/adr/0002). Trocar por S3/R2 é escrever outra implementação. */
export interface ImageStorage {
  save(key: string, webp: Buffer): Promise<void>;
  delete(key: string): Promise<void>;
}

// O mesmo formato que o nginx aceita em /uploads: nenhum outro nome chega ao disco.
const KEY_PATTERN = /^[0-9a-f]{32}$/;

export function newImageKey(): string {
  return randomBytes(16).toString('hex');
}

function assertKey(key: string): void {
  if (!KEY_PATTERN.test(key)) {
    throw new Error(`Invalid image key "${key}": expected 32 lowercase hex characters`);
  }
}

export function createDiskImageStorage(dir: string): ImageStorage {
  const pathOf = (key: string) => join(dir, `${key}.webp`);

  return {
    async save(key, webp) {
      assertKey(key);
      await mkdir(dir, { recursive: true });
      // Grava num nome temporário e renomeia: o nginx nunca serve um arquivo pela metade.
      const temporary = join(dir, `.${key}.${newImageKey()}.tmp`);
      await writeFile(temporary, webp, { flag: 'wx' });
      await rename(temporary, pathOf(key));
    },
    async delete(key) {
      assertKey(key);
      await rm(pathOf(key), { force: true });
    },
  };
}
