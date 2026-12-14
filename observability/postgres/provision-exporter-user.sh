#!/usr/bin/env bash
set -euo pipefail

# Provisiona ou rotaciona a senha do usuario exclusivo de observabilidade do PostgreSQL.
# Requer variaveis no ambiente (ex.: carregadas de .env):
#   DB_NAME, DB_USER, POSTGRES_EXPORTER_USER (padrao: obs_exporter), POSTGRES_EXPORTER_PASS

: "${DB_NAME:?DB_NAME e obrigatorio}"
: "${DB_USER:?DB_USER e obrigatorio}"
exporter_user="${POSTGRES_EXPORTER_USER:-obs_exporter}"
: "${POSTGRES_EXPORTER_PASS:?POSTGRES_EXPORTER_PASS e obrigatorio}"

if [[ ! "${exporter_user}" =~ ^[a-z][a-z0-9_]{1,31}$ ]]; then
  echo "[obs-db] ERRO: POSTGRES_EXPORTER_USER deve usar apenas [a-z0-9_] e comecar com letra." >&2
  exit 1
fi

if [[ ! "${DB_NAME}" =~ ^[a-zA-Z0-9_-]{1,63}$ ]]; then
  echo "[obs-db] ERRO: DB_NAME contem caracteres invalidos." >&2
  exit 1
fi

if [[ "${#POSTGRES_EXPORTER_PASS}" -lt 16 ]]; then
  echo "[obs-db] ERRO: POSTGRES_EXPORTER_PASS deve ter pelo menos 16 caracteres." >&2
  exit 1
fi

compose_env_file="${COMPOSE_ENV_FILE:-.env}"
compose_base_file="${COMPOSE_BASE_FILE:-docker-compose.yml}"

docker compose --env-file "${compose_env_file}" -f "${compose_base_file}" \
  exec -T database \
  psql -v ON_ERROR_STOP=1 \
    -U "${DB_USER}" \
    -d "${DB_NAME}" \
    -v exporter_user="${exporter_user}" \
    -v exporter_pass="${POSTGRES_EXPORTER_PASS}" \
    -v db_name="${DB_NAME}" <<'SQL'
SELECT format(
  'CREATE ROLE %I WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE INHERIT PASSWORD %L',
  :'exporter_user',
  :'exporter_pass'
)
WHERE NOT EXISTS (
  SELECT 1 FROM pg_roles WHERE rolname = :'exporter_user'
)\gexec

SELECT format(
  'ALTER ROLE %I WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE INHERIT PASSWORD %L',
  :'exporter_user',
  :'exporter_pass'
)\gexec

SELECT format('GRANT pg_monitor TO %I', :'exporter_user')\gexec
SELECT format('GRANT CONNECT ON DATABASE %I TO %I', :'db_name', :'exporter_user')\gexec
SELECT format('REVOKE CREATE ON SCHEMA public FROM %I', :'exporter_user')\gexec
SELECT format('REVOKE ALL ON ALL TABLES IN SCHEMA public FROM %I', :'exporter_user')\gexec
SELECT format('REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM %I', :'exporter_user')\gexec
SQL

echo "[obs-db] Usuario de observabilidade '${exporter_user}' provisionado com permissao minima (pg_monitor)."
