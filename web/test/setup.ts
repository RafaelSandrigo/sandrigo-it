import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

// Pré-visualização da imagem escolhida: o URL.createObjectURL do ambiente de teste não lê um File do jsdom.
URL.createObjectURL = () => 'blob:preview';
URL.revokeObjectURL = () => {};
