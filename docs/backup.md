# Backup e restauração

`make backup` grava em `backups/` (ignorado pelo git):

- `modboard-db-<data>.dump`: `pg_dump` do banco em formato custom, com os donos e as permissões dos objetos;
- `modboard-uploads-<data>.tar.gz`: as imagens do volume `uploads`.

Os arquivos com mais de 14 dias são apagados a cada execução (`BACKUP_KEEP_DAYS` muda o prazo). O agendamento
(diário) é configurado no servidor, fora do repositório. `backups/` fica no mesmo disco do projeto: para
sobreviver a uma falha do disco, copie a pasta para outro lugar.

## Restaurar

Com a stack no ar (`make up`):

```sh
# Banco: apaga os objetos atuais e os recria a partir do dump, com os mesmos donos e permissões.
docker compose exec -T modboard-postgres \
  sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --exit-on-error' \
  < backups/modboard-db-<data>.dump

# Imagens: o modboard-web monta o volume só para leitura, então a extração passa pela API.
docker compose exec -T -u node modboard-api tar -xzf - -C /var/modboard/uploads \
  < backups/modboard-uploads-<data>.tar.gz
```

Os papéis precisam existir no servidor do banco (`make db-roles` os cria). Para conferir um dump sem tocar
no banco em uso, restaure num banco temporário:

```sh
docker compose exec -T modboard-postgres sh -c 'createdb -U "$POSTGRES_USER" modboard_restore_check &&
  pg_restore -U "$POSTGRES_USER" -d modboard_restore_check --exit-on-error &&
  psql -U "$POSTGRES_USER" -d modboard_restore_check -Atc "select count(*) from cards";
  dropdb -U "$POSTGRES_USER" modboard_restore_check' < backups/modboard-db-<data>.dump
```
