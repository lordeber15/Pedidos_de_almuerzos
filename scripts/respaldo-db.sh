#!/bin/sh
# Respaldo diario de la base de datos del almuerzo.
#
# Uso (desde la carpeta del proyecto, en el servidor):
#   ./scripts/respaldo-db.sh
#
# Programarlo todos los dias a las 23:30 (crontab -e):
#   30 23 * * * cd /ruta/al/proyecto && ./scripts/respaldo-db.sh >> backups/respaldo.log 2>&1
#
# Variables opcionales (en el .env o al ejecutar):
#   PG_CONTAINER   contenedor de PostgreSQL       (por defecto: postgres_db)
#   RESPALDO_DIR   carpeta de los respaldos       (por defecto: ./backups)
#   DIAS_RESPALDO  dias que se guardan            (por defecto: 14)
#
# Restaurar un respaldo (BORRA los datos actuales y los reemplaza):
#   docker exec -i postgres_db pg_restore -U <POSTGRES_USER> -d <POSTGRES_DB> \
#     --clean --if-exists --no-owner < backups/almuerzo-AAAAMMDD-HHMM.dump

set -eu

cd "$(dirname "$0")/.."

# Lee una variable del .env sin ejecutarlo (no se usa `source`).
leer_env() {
  [ -f .env ] || return 0
  sed -n "s/^$1=//p" .env | tail -n 1 | sed -e 's/^["'\'']//' -e 's/["'\'']$//'
}

POSTGRES_USER="${POSTGRES_USER:-$(leer_env POSTGRES_USER)}"
POSTGRES_DB="${POSTGRES_DB:-$(leer_env POSTGRES_DB)}"
PG_CONTAINER="${PG_CONTAINER:-$(leer_env PG_CONTAINER)}"
PG_CONTAINER="${PG_CONTAINER:-postgres_db}"
RESPALDO_DIR="${RESPALDO_DIR:-$(leer_env RESPALDO_DIR)}"
RESPALDO_DIR="${RESPALDO_DIR:-./backups}"
DIAS_RESPALDO="${DIAS_RESPALDO:-$(leer_env DIAS_RESPALDO)}"
DIAS_RESPALDO="${DIAS_RESPALDO:-14}"

if [ -z "$POSTGRES_USER" ] || [ -z "$POSTGRES_DB" ]; then
  echo "[respaldo] ERROR: faltan POSTGRES_USER o POSTGRES_DB en el .env" >&2
  exit 1
fi
case "$DIAS_RESPALDO" in
  ''|*[!0-9]*) echo "[respaldo] ERROR: DIAS_RESPALDO debe ser un numero" >&2; exit 1 ;;
esac
if ! docker ps --format '{{.Names}}' | grep -qx "$PG_CONTAINER"; then
  echo "[respaldo] ERROR: el contenedor '$PG_CONTAINER' no esta corriendo (ajusta PG_CONTAINER)" >&2
  exit 1
fi

mkdir -p "$RESPALDO_DIR"
chmod 700 "$RESPALDO_DIR"
umask 077

archivo="$RESPALDO_DIR/almuerzo-$(date +%Y%m%d-%H%M).dump"
temporal="$archivo.tmp"
trap 'rm -f "$temporal"' EXIT

# Formato comprimido de pg_dump (-Fc): permite restaurar con pg_restore.
docker exec "$PG_CONTAINER" pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc > "$temporal"

# Verifica que el respaldo se pueda leer antes de darlo por bueno.
tablas=$(docker exec -i "$PG_CONTAINER" pg_restore --list < "$temporal" | grep -c " TABLE " || true)
if [ "$tablas" -eq 0 ]; then
  echo "[respaldo] ERROR: el respaldo salio vacio o danado" >&2
  exit 1
fi
mv "$temporal" "$archivo"
trap - EXIT

# Borra los respaldos mas viejos que DIAS_RESPALDO.
find "$RESPALDO_DIR" -name 'almuerzo-*.dump' -type f -mtime +"$DIAS_RESPALDO" -delete

echo "[respaldo] $(date '+%F %T') OK: $archivo ($(du -h "$archivo" | cut -f1), $tablas tablas)"
