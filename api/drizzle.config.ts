import { defineConfig } from 'drizzle-kit';

// Só gera as migrations a partir do schema (make db-generate); não conecta no banco.
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema.ts',
  out: './drizzle',
});
