import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    environment: 'node',
    globalSetup: ['test/support/global-setup.ts'],
    // Todos os arquivos usam o mesmo banco modboard_test e o limpam antes de cada teste.
    fileParallelism: false,
  },
});
