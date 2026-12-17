import { toWebp } from './processor.js';
import { newImageKey, type ImageStorage } from './storage.js';

export interface ImageService {
  /** Converte e grava a imagem; devolve a chave. Lança InvalidImageError se os bytes não forem uma imagem aceita. */
  store(upload: Uint8Array): Promise<string>;
  remove(key: string): Promise<void>;
}

export function createImageService(storage: ImageStorage): ImageService {
  return {
    async store(upload) {
      const webp = await toWebp(upload);
      const key = newImageKey();
      await storage.save(key, webp);
      return key;
    },
    remove: (key) => storage.delete(key),
  };
}
