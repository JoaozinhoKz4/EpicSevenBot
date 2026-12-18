#!/bin/sh
# Backup do PostgreSQL com pg_dump (formato custom, comprimido).
# Uso: DATABASE_URL=postgres://... BACKUP_DIR=./backups sh scripts/db-backup.sh
# Mantém só os BACKUP_KEEP arquivos mais recentes (padrão 14).
# Serve tanto para o serviço "backup" do docker-compose quanto para um banco
# externo (ex.: Render), usando a "External Database URL" no DATABASE_URL.
set -eu

: "${DATABASE_URL:?defina DATABASE_URL}"
BACKUP_DIR="${BACKUP_DIR:-./backups}"
BACKUP_KEEP="${BACKUP_KEEP:-14}"

mkdir -p "$BACKUP_DIR"
file="$BACKUP_DIR/e7bot-$(date +%Y%m%d-%H%M%S).dump"

# Escreve num arquivo temporário e só renomeia no fim, para nunca deixar um
# backup pela metade com cara de backup válido.
pg_dump --format=custom --no-owner --no-privileges --dbname="$DATABASE_URL" --file="$file.tmp"
mv "$file.tmp" "$file"
echo "backup criado: $file"

# Rotação: apaga só arquivos e7bot-*.dump desta pasta além do limite
# (o nome com data e hora ordena do mais novo para o mais antigo).
ls -1 "$BACKUP_DIR"/e7bot-*.dump 2>/dev/null | sort -r | tail -n +"$((BACKUP_KEEP + 1))" | while read -r old; do
  rm -f -- "$old"
  echo "backup antigo removido: $old"
done
