#!/usr/bin/env bash
set -euo pipefail

required=(
  COMPOSE_PROJECT_NAME
  HOMOLOGATION_NETWORK
  HOMOLOGATION_DB_VOLUME
  HOMOLOGATION_DB_PASSWORD
  HOMOLOGATION_JWT_SECRET
  HOMOLOGATION_FRONTEND_PORT
  HOMOLOGATION_BACKEND_PORT
  HOMOLOGATION_MAILPIT_PORT
)

for variable in "${required[@]}"; do
  [[ -n "${!variable:-}" ]] || {
    echo "Variável obrigatória ausente: ${variable}" >&2
    exit 2
  }
done

for value in "${COMPOSE_PROJECT_NAME}" "${HOMOLOGATION_NETWORK}" "${HOMOLOGATION_DB_VOLUME}"; do
  [[ "${value}" != "gestao-uep-network" && "${value}" != "gestao-uep-pgdata" ]] || {
    echo "Recurso de produção detectado na configuração de homologação." >&2
    exit 2
  }
done

[[ "${HOMOLOGATION_DB_PASSWORD}" != *'SUA_SENHA'* && "${HOMOLOGATION_DB_PASSWORD}" != *'troque-por'* ]] || {
  echo "Defina uma senha descartável real para o banco de homologação." >&2
  exit 2
}
[[ "${HOMOLOGATION_JWT_SECRET}" != *'SUA_CHAVE'* && "${HOMOLOGATION_JWT_SECRET}" != *'troque-por'* ]] || {
  echo "Defina um segredo JWT descartável real para a homologação." >&2
  exit 2
}

for variable in HOMOLOGATION_FRONTEND_PORT HOMOLOGATION_BACKEND_PORT HOMOLOGATION_MAILPIT_PORT; do
  [[ "${!variable}" =~ ^[0-9]+$ ]] || {
    echo "Porta inválida em ${variable}." >&2
    exit 2
  }
  case "${!variable}" in
    80|443|1025|5432|8080) echo "Porta de produção/desenvolvimento detectada em ${variable}." >&2; exit 2 ;;
  esac
done

for value in "${HOMOLOGATION_FRONTEND_URL:-}" "${HOMOLOGATION_CORS_ALLOWED_ORIGINS:-}"; do
  [[ "${value}" != *'terrarium-uep.duckdns.org'* ]] || {
    echo "Domínio de produção detectado na configuração de homologação." >&2
    exit 2
  }
done

echo "Configuração de homologação validada para o projeto ${COMPOSE_PROJECT_NAME}."
