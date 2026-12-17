import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  build: {
    // Sem source maps em produção: o código-fonte não é publicado pelo site.
    sourcemap: false,
  },
});
