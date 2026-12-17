#!/bin/sh
# Backup do banco (pg_dump em formato custom) e das imagens enviadas (tar do volume de uploads).
# Uso: sh scripts/backup.sh [diretório]  (padrão: backups/). Mantém os últimos BACKUP_KEEP_DAYS dias (padrão 14).
# Lê as credenciais de .env e .env.admin e as passa só pelo nome: nenhuma senha vai para a linha de comando.
set -eu

DIR="${1:-backups}"
KEEP_DAYS="${BACKUP_KEEP_DAYS:-14}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
COMPOSE="docker compose"

set -a; . ./.env; . ./.env.admin; set +a

# Os arquivos têm todos os dados do mural: só o dono lê.
umask 077
mkdir -p "$DIR"

DB_FILE="$DIR/modboard-db-$STAMP.dump"
UPLOADS_FILE="$DIR/modboard-uploads-$STAMP.tar.gz"

# Escreve em .part e renomeia no fim: um backup interrompido nunca parece completo.
$COMPOSE exec -T -e POSTGRES_USER modboard-postgres \
  sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom' > "$DB_FILE.part"
mv "$DB_FILE.part" "$DB_FILE"

$COMPOSE exec -T modboard-web tar -czf - -C /srv/uploads . > "$UPLOADS_FILE.part"
mv "$UPLOADS_FILE.part" "$UPLOADS_FILE"

find "$DIR" -maxdepth 1 -name 'modboard-*' -type f -mtime "+$KEEP_DAYS" -delete

echo "backup: $DB_FILE ($(wc -c < "$DB_FILE") bytes), $UPLOADS_FILE ($(wc -c < "$UPLOADS_FILE") bytes)"
