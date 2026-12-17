# modboard — comandos do projeto. Todos atuam só no projeto "modboard" (name: no docker-compose.yml).
# Nada de "docker ... prune", nada global, nada em containers de outros projetos.

COMPOSE  := docker compose
API_DEV  := $(COMPOSE) run --rm -T modboard-api-dev
API_NPM  := $(COMPOSE) run --rm -T --no-deps modboard-api-dev npm
WEB_NPM  := $(COMPOSE) run --rm -T --no-deps modboard-web-dev npm
# Commit que o "make release" coloca no ar.
REF      ?= HEAD

.DEFAULT_GOAL := help
.PHONY: help hooks check-leaks install release up down restart ps logs sh migrate db-roles backup psql \
        npm-api npm-web db-generate test test-api test-web test-infra lint typecheck check

help: ## Lista os comandos
	@grep -E '^[a-z-]+:.*## ' $(MAKEFILE_LIST) | awk -F':.*## ' '{printf "  %-12s %s\n", $$1, $$2}'

hooks: ## Instala os hooks do git que bloqueiam dados do ambiente nos commits (docs/adr/0004)
	sh scripts/install-hooks.sh

check-leaks: ## Procura dados do ambiente em todos os arquivos versionados (docs/adr/0004)
	sh scripts/check-leaks.sh all

install: ## Instala as dependências da API e do front (nos volumes dos containers de desenvolvimento)
	$(API_NPM) ci
	$(WEB_NPM) ci

release: ## Deploy: imagens do commit REF (padrão HEAD), migrations e troca dos containers
	@git rev-parse --verify --quiet "$(REF)^{commit}" >/dev/null || { echo "release: ref inválida: $(REF)"; exit 1; }
	@# A orquestração (este Makefile e o compose) vem da árvore de trabalho: precisa ser a do commit.
	@git diff --quiet "$(REF)" -- docker-compose.yml Makefile docker/postgres || { echo "release: docker-compose.yml, Makefile ou docker/postgres diferem de $(REF); faça commit antes"; exit 1; }
	rm -rf .release && mkdir .release && git archive "$(REF)" | tar -x -C .release
	$(COMPOSE) build modboard-api modboard-web
	@# Migrations com a imagem nova antes da troca: se falharem, a versão atual continua no ar.
	$(COMPOSE) up -d --wait modboard-postgres
	$(COMPOSE) run --rm -T modboard-migrate
	$(COMPOSE) up -d --wait --remove-orphans
	@echo "release: $$(git rev-parse --short "$(REF)") no ar"

up: ## Sobe a stack com as imagens do último release
	$(COMPOSE) up -d --wait

down: ## Para a stack (preserva os volumes e os dados)
	$(COMPOSE) down

restart: ## Recria os containers (necessário após alterar o .env)
	$(COMPOSE) up -d --force-recreate --wait

ps: ## Estado dos containers do projeto
	$(COMPOSE) ps

logs: ## Logs (ex.: make logs s=modboard-api)
	$(COMPOSE) logs -f --tail=100 $(s)

sh: ## Shell no container da API
	$(COMPOSE) exec modboard-api sh

migrate: ## Aplica as migrations com o papel dono das tabelas
	$(COMPOSE) run --rm -T modboard-migrate

db-roles: ## Cria ou atualiza os papéis e as permissões do banco (idempotente)
	@# Lê as variáveis dos arquivos e as passa só pelo nome: nenhuma senha vai para a linha de comando.
	@set -a; . ./.env; . ./.env.admin; set +a; \
	MODBOARD_APP_USER="$$DB_USERNAME" MODBOARD_APP_PASSWORD="$$DB_PASSWORD" \
	$(COMPOSE) exec -T -e POSTGRES_USER -e POSTGRES_DB="$$DB_DATABASE" -e MODBOARD_APP_USER -e MODBOARD_APP_PASSWORD \
		-e DB_MIGRATOR_USERNAME -e DB_MIGRATOR_PASSWORD modboard-postgres sh -s < docker/postgres/init/01-roles.sh

backup: ## Backup do banco e das imagens em backups/ (mantém 14 dias)
	sh scripts/backup.sh

psql: ## psql como superusuário no banco da aplicação
	@set -a; . ./.env; . ./.env.admin; set +a; \
	$(COMPOSE) exec modboard-postgres psql -U "$$POSTGRES_USER" -d "$$DB_DATABASE"

npm-api: ## npm na API (ex.: make npm-api c="install pacote")
	$(API_NPM) $(c)

npm-web: ## npm no front (ex.: make npm-web c="install pacote")
	$(WEB_NPM) $(c)

db-generate: ## Gera uma migration a partir de api/src/db/schema.ts
	$(API_NPM) run db:generate

test: test-api test-web ## Testes da API e do front

test-api: ## Testes da API (banco modboard_test)
	$(API_DEV) npm test

test-web: ## Testes do front
	$(WEB_NPM) test

test-infra: ## Teste de fumaça da stack no ar: rotas, headers e noindex
	sh tests/infra/smoke.sh

lint: ## oxlint na API e no front
	$(API_NPM) run lint
	$(WEB_NPM) run lint

typecheck: ## tsc na API e no front
	$(API_NPM) run typecheck
	$(WEB_NPM) run typecheck

check: check-leaks lint typecheck test ## Tudo que precisa passar antes de um commit
