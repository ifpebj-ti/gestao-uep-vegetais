#!/usr/bin/env bash
set -euo pipefail

required=(
  COMPOSE_PROJECT_NAME
  HOMOLOGATION_NETWORK
  HOMOLOGATION_DB_VOLUME
  HOMOLOGATION_DB_NAME
  HOMOLOGATION_DB_USER
  HOMOLOGATION_DB_PASSWORD
  HOMOLOGATION_JWT_SECRET
  HOMOLOGATION_FRONTEND_PORT
  HOMOLOGATION_BACKEND_PORT
  HOMOLOGATION_MAILPIT_PORT
  HOMOLOGATION_FRONTEND_URL
  HOMOLOGATION_CORS_ALLOWED_ORIGINS
  HOMOLOGATION_ADMIN_EMAIL
  HOMOLOGATION_ADMIN_PASSWORD
  HOMOLOGATION_OLERICULTURA_EMAIL
  HOMOLOGATION_OLERICULTURA_PASSWORD
  HOMOLOGATION_FRUTICULTURA_EMAIL
  HOMOLOGATION_FRUTICULTURA_PASSWORD
  HOMOLOGATION_ALUNO_EMAIL
  HOMOLOGATION_ALUNO_PASSWORD
)

fail() {
  echo "[homologation-env] ERRO: $*" >&2
  exit 2
}

for variable in "${required[@]}"; do
  [[ -n "${!variable:-}" ]] || fail "Variavel obrigatoria ausente: ${variable}"
done

[[ "${COMPOSE_PROJECT_NAME}" =~ ^gestao-uep-homologation-[a-z0-9-]+$ ]] \
  || fail "COMPOSE_PROJECT_NAME deve usar o prefixo exclusivo gestao-uep-homologation-"
[[ "${HOMOLOGATION_NETWORK}" == "${COMPOSE_PROJECT_NAME}-network" ]] \
  || fail "HOMOLOGATION_NETWORK deve ser derivada do projeto de homologacao"
[[ "${HOMOLOGATION_DB_VOLUME}" == "${COMPOSE_PROJECT_NAME}-pgdata" ]] \
  || fail "HOMOLOGATION_DB_VOLUME deve ser derivado do projeto de homologacao"
[[ "${HOMOLOGATION_DB_NAME}" =~ ^gestao_uep_homologation(_[a-z0-9-]+)?$ ]] \
  || fail "HOMOLOGATION_DB_NAME nao e um banco exclusivo de homologacao"
[[ "${HOMOLOGATION_DB_USER}" == "postgres" ]] \
  || fail "HOMOLOGATION_DB_USER inesperado para o Compose descartavel"

[[ "${HOMOLOGATION_DB_PASSWORD}" != *'SUA_SENHA'* && "${HOMOLOGATION_DB_PASSWORD}" != *'troque-por'* ]] \
  || fail "Defina uma senha descartavel real para o banco de homologacao"
[[ "${#HOMOLOGATION_DB_PASSWORD}" -ge 16 ]] \
  || fail "A senha descartavel do banco deve ter pelo menos 16 caracteres"
[[ "${HOMOLOGATION_JWT_SECRET}" != *'SUA_CHAVE'* && "${HOMOLOGATION_JWT_SECRET}" != *'troque-por'* ]] \
  || fail "Defina um segredo JWT descartavel real para a homologacao"
[[ "${#HOMOLOGATION_JWT_SECRET}" -ge 32 ]] \
  || fail "O segredo JWT descartavel deve ter pelo menos 32 caracteres"

ports=("${HOMOLOGATION_FRONTEND_PORT}" "${HOMOLOGATION_BACKEND_PORT}" "${HOMOLOGATION_MAILPIT_PORT}")
for port in "${ports[@]}"; do
  [[ "${port}" =~ ^[0-9]+$ ]] || fail "Porta invalida na configuracao de homologacao"
  (( port >= 1024 && port <= 65535 )) || fail "Porta fora da faixa descartavel: ${port}"
done
[[ "${ports[0]}" != "${ports[1]}" && "${ports[0]}" != "${ports[2]}" && "${ports[1]}" != "${ports[2]}" ]] \
  || fail "As portas de homologacao devem ser diferentes"

[[ "${HOMOLOGATION_FRONTEND_URL}" =~ ^http://(127\.0\.0\.1|localhost):[0-9]+$ ]] \
  || fail "HOMOLOGATION_FRONTEND_URL deve apontar para localhost"
IFS=',' read -r -a origins <<< "${HOMOLOGATION_CORS_ALLOWED_ORIGINS}"
for origin in "${origins[@]}"; do
  [[ "${origin}" =~ ^http://(127\.0\.0\.1|localhost):[0-9]+$ ]] \
    || fail "CORS de homologacao deve apontar somente para localhost"
done

validate_email() {
  local variable="$1"
  local value="${!variable}"
  [[ "${value}" =~ ^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$ ]] \
    || fail "E-mail invalido em ${variable}"
}

validate_password() {
  local variable="$1"
  local value="${!variable}"
  [[ "${value}" != *'troque-por'* && "${value}" != *'SUA_SENHA'* ]] \
    || fail "Senha placeholder detectada em ${variable}"
  [[ "${#value}" -ge 16 ]] || fail "Senha de homologacao curta em ${variable}"
}

for variable in HOMOLOGATION_ADMIN_EMAIL HOMOLOGATION_OLERICULTURA_EMAIL \
  HOMOLOGATION_FRUTICULTURA_EMAIL HOMOLOGATION_ALUNO_EMAIL; do
  validate_email "${variable}"
done
for variable in HOMOLOGATION_ADMIN_PASSWORD HOMOLOGATION_OLERICULTURA_PASSWORD \
  HOMOLOGATION_FRUTICULTURA_PASSWORD HOMOLOGATION_ALUNO_PASSWORD; do
  validate_password "${variable}"
done

[[ "${HOMOLOGATION_ADMIN_EMAIL}" == *@belojardim.ifpe.edu.br || "${HOMOLOGATION_ADMIN_EMAIL}" == *@ifpe.edu.br ]] \
  || fail "O ADMIN de homologacao deve usar e-mail institucional"
[[ "${HOMOLOGATION_OLERICULTURA_EMAIL}" == *@belojardim.ifpe.edu.br ]] \
  || fail "O professor de Olericultura deve usar e-mail institucional docente"
[[ "${HOMOLOGATION_FRUTICULTURA_EMAIL}" == *@belojardim.ifpe.edu.br ]] \
  || fail "O professor de Fruticultura deve usar e-mail institucional docente"
[[ "${HOMOLOGATION_ALUNO_EMAIL}" == *@discente.ifpe.edu.br ]] \
  || fail "O aluno de homologacao deve usar e-mail institucional discente"

for value in "${HOMOLOGATION_FRONTEND_URL}" "${HOMOLOGATION_CORS_ALLOWED_ORIGINS}"; do
  [[ "${value}" != *'terrarium-uep.duckdns.org'* ]] \
    || fail "Dominio de producao detectado na configuracao de homologacao"
done

echo "[homologation-env] Configuracao validada para o projeto ${COMPOSE_PROJECT_NAME}."
