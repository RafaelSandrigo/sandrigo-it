# 0001 — Stack: Node + Hono, Postgres, React

- **Status:** Aceito
- **Data:** 2026-12-17

## Contexto
O projeto é um MVP pequeno (um mural de ideias para um grupo de amigos), mas serve também para praticar
padrões profissionais: migrations versionadas, validação de entrada, logs estruturados e testes.

## Decisão
- API em Node 22 com TypeScript e Hono, validação com Zod, Drizzle ORM com migrations e logs JSON com pino.
- Postgres 17 como banco, em vez de SQLite: um container a mais em troca do banco usado no mercado,
  com migrations e backup por `pg_dump`.
- Front com Vite, React e TanStack Query, servido como arquivos estáticos pelo nginx.
- Uma só linguagem (TypeScript) no front e no back.

## Consequências
- Pouco código de infraestrutura e imagens pequenas.
- Sem Redis, fila ou agendador: não há trabalho em segundo plano no MVP.
- Trocar o Postgres por outro banco exigiria rever as migrations, o que não está nos planos.
