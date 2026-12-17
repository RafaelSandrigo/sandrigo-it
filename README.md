# modboard

Mural de post-its para um grupo de amigos anotar ideias de mods de Terraria: título, descrição, imagem,
autor, status e votos. Sem login. Plano e decisões em [docs/plano.md](docs/plano.md) e [docs/adr](docs/adr).

## Requisitos

Docker com Compose v2 e `make`. Node, npm e Postgres rodam só dentro dos containers.

## Primeira instalação

```bash
cp .env.example .env               # preencha DB_PASSWORD
cp .env.admin.example .env.admin   # preencha POSTGRES_PASSWORD e DB_MIGRATOR_PASSWORD
make hooks                         # verificador de vazamento nos commits (docs/adr/0004)
make install                       # dependências da API e do front
make release                       # imagens do commit atual, migrations e subida da stack
make test-infra                    # teste de fumaça
```

Nenhum serviço publica porta no host. Para expor o `modboard-web` (porta 80 do container), crie um
`docker-compose.override.yml`, não versionado, que o ligue ao seu proxy reverso.

## Comandos

`make help` lista todos. Os principais:

| Comando | O que faz |
|---|---|
| `make test` | Testes da API (banco `modboard_test`) e do front |
| `make lint` / `make typecheck` | oxlint e tsc |
| `make check` | Tudo que precisa passar antes de um commit |
| `make release` | Coloca no ar o commit atual (`REF=<sha>` para outro) |
| `make backup` | Banco e imagens em `backups/` ([como restaurar](docs/backup.md)) |
| `make logs s=modboard-api` | Logs de um serviço |
| `make npm-api c="install pacote"` | npm na API (`npm-web` para o front) |
