# Plano — modboard

Mural de post-its para um grupo de amigos anotar ideias de mods de Terraria. Qualquer pessoa com o link cria,
edita, vota e apaga cards. Sem login no MVP.

## Escopo do MVP

- Card com **título**, **descrição**, **imagem opcional** (upload ou Ctrl+V), **nome do autor** e **status**.
- Mural em 3 colunas por status: **Ideia**, **Em desenvolvimento**, **Feito**. O status muda arrastando o card para
  outra coluna ou pelo seletor do modal. Em telas de toque, onde o arrastar nativo não funciona, cada card mostra um
  seletor de status próprio.
- Responsivo: uma coluna abaixo de 860 px, alvos de toque com 44 px, campos com 16 px (sem zoom automático no iOS).
- **Votos (+1)** por navegador, com alternância (clicar de novo retira o voto).
- **Prioridade** Baixa, Média (padrão) ou Alta. Cada coluna ordena por prioridade, depois votos, depois o mais novo.
- **Dependências:** um card pode depender de outros, que precisam ser finalizados antes ([abaixo](#dependências)).
- Qualquer pessoa edita e apaga. A exclusão é **lógica** (`deleted_at`), para recuperar um card apagado sem querer.
- A lista recarrega ao voltar para a aba e a cada 30 s.
- **Sem indexação** em buscadores ([ADR 0003](adr/0003-sem-indexacao.md)).

Fora do MVP: login, tempo real, comentários, tags, várias imagens por card, painel admin
(a restauração de um card apagado é feita direto no banco).

## Arquitetura

```
proxy reverso (TLS)
      │
  modboard-web  (nginx: SPA, /uploads só leitura, proxy /api, headers, limite de requisições)
      │ rede interna
  modboard-api  (Node + Hono) ── modboard-postgres (Postgres 17)
      │
  volume uploads (a API grava, o nginx lê)
```

- Só o `modboard-web` é alcançável pelo proxy. API e banco ficam numa rede interna, sem saída para a internet.
- Nenhum serviço publica porta no host. A ligação com o proxy reverso fica num `docker-compose.override.yml`
  local, não versionado ([ADR 0004](adr/0004-sem-dados-do-ambiente-no-repositorio.md)).
- Todo container tem limite de CPU e memória, healthcheck e logs com rotação.
- Dois papéis no banco: o dono das tabelas (só para migrations, senha em `.env.admin`) e o da aplicação, que só
  lê e grava dados.

## Stack ([ADR 0001](adr/0001-stack.md))

| Camada | Escolha |
|---|---|
| API | Node 22, TypeScript, Hono, Zod (validação), Drizzle ORM + migrations, pino (logs JSON) |
| Imagens | sharp: toda imagem é reconvertida para WebP de até 1600 px, sem metadados ([ADR 0002](adr/0002-armazenamento-de-imagens.md)) |
| Front | Vite, React, TypeScript, TanStack Query |
| Testes | Vitest (API contra um banco de teste; componentes principais do front) |
| Web | nginx 1.29 |

## Modelo de dados

```
cards
  id            uuid PK
  title         varchar(120) not null
  description   text (≤ 5000) not null default ''
  image_key     varchar(64) null        -- nome aleatório do arquivo WebP
  author_name   varchar(40) not null
  status        enum('idea','in_progress','done') not null default 'idea'
  priority      enum('low','medium','high') not null default 'medium'
  votes_count   int not null default 0  -- desnormalizado, atualizado na mesma transação do voto
  created_at, updated_at  timestamptz
  deleted_at    timestamptz null

votes
  card_id       uuid FK → cards
  voter_id      uuid                    -- gerado pelo navegador e guardado no localStorage
  created_at    timestamptz
  PK (card_id, voter_id)

card_dependencies                       -- card_id depende de depends_on_id
  card_id       uuid FK → cards
  depends_on_id uuid FK → cards
  created_at    timestamptz
  PK (card_id, depends_on_id), check card_id <> depends_on_id
```

## Dependências

- "B depende de A" quer dizer que A precisa estar em **Feito** antes de B andar. Um card pode depender de vários.
- **Só avisa, não bloqueia:** o post-it de B mostra "Depende de: A" enquanto A não estiver em Feito, e mover B para
  Em desenvolvimento ou Feito (arrastando ou pelo modal) mostra um aviso. Quem decide se dá para adiantar é o grupo.
- **Sem ciclos:** a API recusa (409) uma dependência que fecharia um ciclo, inclusive um card depender de si mesmo.
  As escritas de dependências passam por um *advisory lock*, para duas edições simultâneas não fecharem um ciclo
  juntas.
- Um card apagado sai da lista de dependências de quem dependia dele (a linha fica no banco, como o próprio card).

## API

| Método e rota | O que faz |
|---|---|
| `GET /api/cards` | Lista os cards não apagados, com as dependências. Com `X-Voter-Id`, indica em quais o navegador votou |
| `POST /api/cards` | Cria (multipart: campos + imagem opcional) |
| `PATCH /api/cards/:id` | Edita título, descrição, autor, status, prioridade, dependências, troca ou remove a imagem |
| `DELETE /api/cards/:id` | Exclusão lógica |
| `POST /api/cards/:id/vote` | Alterna o voto do `X-Voter-Id` |
| `GET /api/health` | Healthcheck |

Imagens: `GET /uploads/<32 hex>.webp`, servidas pelo nginx com cache longo. Qualquer outro caminho de `/uploads` é 404.

Detalhes do contrato:
- `POST` e `PATCH` recebem `multipart/form-data` com os campos `title`, `description`, `authorName`, `status`,
  `priority`, `dependsOn`, `image` (arquivo) e, só no `PATCH`, `removeImage=true`. Um campo de arquivo vazio conta
  como "sem imagem".
- `dependsOn` são ids separados por vírgula (até 20; repetidos são ignorados). Vazio limpa as dependências; ausente
  no `PATCH` mantém as atuais. Na resposta, `dependsOn` é a lista de ids dos cards não apagados de que o card
  depende.
- `X-Voter-Id` (UUID) é obrigatório no voto e opcional em `GET` e `PATCH`, onde só serve para preencher `votedByMe`.
- Imagens aceitas: JPEG, PNG, WebP, GIF (só o primeiro quadro), AVIF e HEIF, até 8 MB. SVG é recusado.

| Status | Corpo | Quando |
|---|---|---|
| 400 | `{"error":"invalid_input","fields":[...]}` | Campo inválido; `fields` vazio num `PATCH` sem alterações |
| 400 | `{"error":"invalid_input","fields":["dependsOn"]}` | Dependência inexistente, apagada ou malformada |
| 404 | `{"error":"not_found"}` | Card inexistente, apagado ou id malformado |
| 409 | `{"error":"dependency_cycle"}` | A dependência fecharia um ciclo |
| 413 | `{"error":"image_too_large"}` | Imagem acima de 8 MB |
| 422 | `{"error":"invalid_image"}` | Arquivo que não é uma imagem aceita |
| 429 | (nginx) | Limite de requisições por IP |

## Proteções (sem login)

- Limite de requisições por IP no nginx, mais restrito nas rotas que escrevem. O cabeçalho com o IP real do
  cliente é configurável por variável de ambiente.
- Limites de tamanho: 8 MB por upload e os de texto do modelo, validados com Zod.
- Upload aceito só se o sharp conseguir decodificar como imagem. O arquivo gravado é sempre um WebP novo.
- Headers: CSP restrita, HSTS, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, `X-Robots-Tag`.
- Exclusão lógica como rede de segurança contra apagamentos.

## Fases

1. **Infra:** compose, Dockerfiles (API e web), template do nginx, `Makefile`, papéis do banco, `.env.example`.
2. **API (TDD):** schema e migrations, CRUD de cards, votos, upload.
3. **Front:** mural, modal de criar e editar, votos, recarga ao voltar para a aba.
4. **No ar:** `make release`, teste de fumaça (rotas, headers e `noindex`), backup diário do banco e dos uploads ([docs/backup.md](backup.md)).
5. **Opcional:** CI no GitHub Actions e deploy automático.
6. **Depois do MVP:** arrastar entre colunas, prioridade e dependências.

## Convenções

- Código em inglês. Documentação, commits ([Conventional Commits](https://www.conventionalcommits.org/pt-br/))
  e interface em pt-BR.
- Desenvolvimento pelos containers do perfil `dev`, via `make`. Nada é instalado no host.
- Produção roda imagens geradas de um `git archive` do commit (`make release`). Mudança sem commit não vai ao ar.
- Nenhum dado do ambiente de execução entra no repositório ([ADR 0004](adr/0004-sem-dados-do-ambiente-no-repositorio.md)).
