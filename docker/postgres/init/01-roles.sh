#!/bin/sh
# Papéis e bancos do modboard. Idempotente.
#
#   - Volume novo: roda sozinho na primeira subida do container (docker-entrypoint-initdb.d).
#   - Banco que já existe: `make db-roles` (os scripts de init não rodam de novo).
#
# Quem usa cada papel:
#   $POSTGRES_USER          superusuário. Só administração manual, pelo socket do container.
#   $DB_MIGRATOR_USERNAME   dono do banco e das tabelas. Só o serviço modboard-migrate.
#   $MODBOARD_APP_USER      a API. Lê e grava dados; não altera a estrutura.
#   modboard_test           dono do banco modboard_test. Não conecta no banco da aplicação.
#
# A senha do modboard_test é pública (docker/test.env): o papel só alcança o banco de testes.
set -eu

: "${POSTGRES_USER:?defina POSTGRES_USER (.env.admin)}"
: "${POSTGRES_DB:?defina POSTGRES_DB}"
: "${MODBOARD_APP_USER:?defina DB_USERNAME (.env)}"
: "${MODBOARD_APP_PASSWORD:?defina DB_PASSWORD (.env)}"
: "${DB_MIGRATOR_USERNAME:?defina DB_MIGRATOR_USERNAME (.env.admin)}"
: "${DB_MIGRATOR_PASSWORD:?defina DB_MIGRATOR_PASSWORD (.env.admin)}"

if [ "$MODBOARD_APP_USER" = "$POSTGRES_USER" ] || [ "$DB_MIGRATOR_USERNAME" = "$POSTGRES_USER" ]; then
    echo "01-roles: a API e as migrations não podem usar o superusuário ($POSTGRES_USER)" >&2
    exit 1
fi

TEST_DB=modboard_test
TEST_ROLE=modboard_test
TEST_PASSWORD=modboard_test

run() { psql -v ON_ERROR_STOP=1 --no-psqlrc --quiet --username "$POSTGRES_USER" "$@"; }

# 1. Papéis. As senhas entram como variáveis do psql, nunca na linha de comando.
run --dbname postgres \
    -v app="$MODBOARD_APP_USER" -v app_password="$MODBOARD_APP_PASSWORD" \
    -v migrator="$DB_MIGRATOR_USERNAME" -v migrator_password="$DB_MIGRATOR_PASSWORD" \
    -v test="$TEST_ROLE" -v test_password="$TEST_PASSWORD" <<'SQL'
SELECT format('CREATE ROLE %I', r) FROM unnest(ARRAY[:'app', :'migrator', :'test']) AS r
 WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) \gexec
ALTER ROLE :"app"      LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD :'app_password';
ALTER ROLE :"migrator" LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD :'migrator_password';
ALTER ROLE :"test"     LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD :'test_password';
SQL

# 2. Banco de testes, com dono próprio. Se ainda for do superusuário, é recriado: só tem dados de teste.
owner=$(run --dbname postgres -At -v db="$TEST_DB" <<'SQL'
SELECT pg_get_userbyid(datdba) FROM pg_database WHERE datname = :'db';
SQL
)
if [ "$owner" != "$TEST_ROLE" ]; then
    run --dbname postgres -c "DROP DATABASE IF EXISTS \"$TEST_DB\" WITH (FORCE);"
    run --dbname postgres -c "CREATE DATABASE \"$TEST_DB\" OWNER \"$TEST_ROLE\";"
fi

# 3. Quem conecta em cada banco.
run --dbname postgres -v db="$POSTGRES_DB" -v test_db="$TEST_DB" \
    -v app="$MODBOARD_APP_USER" -v migrator="$DB_MIGRATOR_USERNAME" -v test="$TEST_ROLE" <<'SQL'
REVOKE CONNECT ON DATABASE :"db" FROM PUBLIC;
GRANT  CONNECT ON DATABASE :"db" TO :"app", :"migrator";
REVOKE CONNECT ON DATABASE :"test_db" FROM PUBLIC;
GRANT  CONNECT ON DATABASE :"test_db" TO :"test";
SQL

# 4. Banco da aplicação: posse para o papel das migrations e permissões de dados para a API.
#    Uma transação só; lock_timeout para não enfileirar a API atrás de um ALTER.
run --dbname "$POSTGRES_DB" --single-transaction \
    -v db="$POSTGRES_DB" -v app="$MODBOARD_APP_USER" -v migrator="$DB_MIGRATOR_USERNAME" <<'SQL'
SET lock_timeout = '10s';

ALTER DATABASE :"db" OWNER TO :"migrator";

SELECT format('ALTER TABLE %I.%I OWNER TO %I', n.nspname, c.relname, :'migrator')
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
 WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p', 'v', 'm')
   AND pg_get_userbyid(c.relowner) <> :'migrator' \gexec

SELECT format('ALTER TYPE %I.%I OWNER TO %I', n.nspname, t.typname, :'migrator')
  FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace
 WHERE n.nspname = 'public' AND t.typtype = 'e'
   AND pg_get_userbyid(t.typowner) <> :'migrator' \gexec

GRANT USAGE ON SCHEMA public TO :"app";
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO :"app";
GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO :"app";

-- Tabelas que as migrations criarem daqui em diante.
ALTER DEFAULT PRIVILEGES FOR ROLE :"migrator" IN SCHEMA public
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO :"app";
ALTER DEFAULT PRIVILEGES FOR ROLE :"migrator" IN SCHEMA public
    GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO :"app";
SQL

echo "01-roles: papéis e permissões aplicados em $POSTGRES_DB e $TEST_DB"
