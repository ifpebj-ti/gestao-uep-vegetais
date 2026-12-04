#!/usr/bin/env bash
set -euo pipefail

backend_url="${HOMOLOGATION_BACKEND_URL:-http://127.0.0.1:18081}"
frontend_url="${HOMOLOGATION_FRONTEND_URL:-http://127.0.0.1:18080}"
api_url="${HOMOLOGATION_API_URL:-${frontend_url}}"
timeout_seconds="${HOMOLOGATION_REQUEST_TIMEOUT_SECONDS:-15}"
anonymous_probes="${HOMOLOGATION_CONTRACT_PROBES:-/api/canteiros|401,403;/api/modelos-cultivo|401,403}"
authenticated_probes="${HOMOLOGATION_AUTHENTICATED_PROBES:-/api/canteiros|200;/api/modelos-cultivo|200}"
session_probe="${HOMOLOGATION_SESSION_PROBE:-/api/auth/me|200}"
tmp_dir="$(mktemp -d)"
response_file="${tmp_dir}/response.json"
cookie_jar="${tmp_dir}/cookies.txt"
csrf_header='X-XSRF-TOKEN'
csrf_token=''
trap 'rm -rf "${tmp_dir}"' EXIT

log() {
  echo "[homologation-smoke] $*"
}

fail() {
  echo "[homologation-smoke] ERRO: $*" >&2
  exit 1
}

request_status() {
  local method="$1"
  local url="$2"
  local token="${3:-}"
  local body="${4:-}"
  local -a args=(--silent --show-error --max-time "${timeout_seconds}" --output "${response_file}" --write-out '%{http_code}' --cookie "${cookie_jar}" -X "${method}")

  if [[ "${HOMOLOGATION_SAVE_COOKIES:-false}" == "true" ]]; then
    args+=(--cookie-jar "${cookie_jar}")
  fi

  if [[ -n "${token}" ]]; then
    args+=(--header "Authorization: Bearer ${token}")
  fi
  if [[ -n "${csrf_token}" ]]; then
    args+=(--header "${csrf_header}: ${csrf_token}")
  fi
  if [[ -n "${body}" ]]; then
    args+=(--header 'Content-Type: application/json' --data "${body}")
  fi

  curl "${args[@]}" "${url}"
}

bootstrap_csrf() {
  local status
  status="$(HOMOLOGATION_SAVE_COOKIES=true request_status GET "${api_url}/api/auth/csrf")"
  [[ "${status}" == "200" ]] || fail "token CSRF: esperado 200, recebido ${status}"
  csrf_token="$(jq -r --arg header "${csrf_header}" 'select(.headerName == $header) | .token // empty' "${response_file}")"
  [[ -n "${csrf_token}" ]] || fail "token CSRF: resposta invalida ou sem token"
  log "token CSRF: obtido"
}

status_allowed() {
  local status="$1"
  local expected_csv="$2"
  local expected
  IFS=',' read -r -a expected_values <<< "${expected_csv}"
  for expected in "${expected_values[@]}"; do
    [[ "${status}" == "${expected}" ]] && return 0
  done
  return 1
}

probe() {
  local mode="$1"
  local token="$2"
  local spec="$3"
  local path="${spec%%|*}"
  local expected_csv="${spec#*|}"

  [[ "${path}" == /* ]] || fail "Probe inválido (${mode}): ${spec}"
  [[ "${expected_csv}" != "${spec}" && -n "${expected_csv}" ]] || fail "Probe sem status esperado: ${spec}"

  local status
  status="$(request_status GET "${api_url}${path}" "${token}")"
  if ! status_allowed "${status}" "${expected_csv}"; then
    fail "${mode} ${path}: esperado ${expected_csv}, recebido ${status}"
  fi
  log "${mode} ${path}: ${status}"
}

IFS=';' read -r -a anonymous_values <<< "${anonymous_probes}"
for spec in "${anonymous_values[@]}"; do
  [[ -z "${spec}" ]] || probe "anonymous" "" "${spec}"
done

frontend_status="$(request_status GET "${frontend_url}/")"
[[ "${frontend_status}" == "200" ]] || fail "frontend /: esperado 200, recebido ${frontend_status}"
log "frontend /: ${frontend_status}"

health_status="$(request_status GET "${backend_url}/actuator/health")"
[[ "${health_status}" == "200" ]] || fail "backend health: esperado 200, recebido ${health_status}"
jq -e '.status == "UP"' "${response_file}" >/dev/null || fail "backend health não informou status UP"
log "backend /actuator/health: UP"

if [[ "${HOMOLOGATION_RUN_AUTH_FLOW:-false}" == "true" ]]; then
  : "${HOMOLOGATION_AUTH_EMAIL:?HOMOLOGATION_AUTH_EMAIL é obrigatório no fluxo autenticado}"
  : "${HOMOLOGATION_AUTH_PASSWORD:?HOMOLOGATION_AUTH_PASSWORD é obrigatório no fluxo autenticado}"

  bootstrap_csrf
  login_body="$(jq -nc --arg email "${HOMOLOGATION_AUTH_EMAIL}" --arg senha "${HOMOLOGATION_AUTH_PASSWORD}" '{email:$email,senha:$senha}')"
  csrf_for_login="${csrf_token}"
  csrf_token=''
  csrf_missing_status="$(request_status POST "${api_url}/api/auth/login" "" "${login_body}")"
  status_allowed "${csrf_missing_status}" "403" \
    || fail "CSRF ausente: esperado 403, recebido ${csrf_missing_status}"
  log "CSRF ausente: ${csrf_missing_status}"
  csrf_token="${csrf_for_login}"
  login_status="$(request_status POST "${api_url}/api/auth/login" "" "${login_body}")"
  [[ "${login_status}" == "200" ]] || fail "login por senha: esperado 200, recebido ${login_status}"
  token="$(jq -r '.token // empty' "${response_file}")"
  [[ -n "${token}" ]] || fail "login por senha não retornou token"
  log "login por senha: 200"

  IFS=';' read -r -a authenticated_values <<< "${authenticated_probes}"
  for spec in "${authenticated_values[@]}"; do
    [[ -z "${spec}" ]] || probe "authenticated" "${token}" "${spec}"
  done

  probe "session-reload" "${token}" "${session_probe}"

  logout_status="$(request_status POST "${api_url}/api/auth/logout" "${token}")"
  status_allowed "${logout_status}" "200,204" \
    || fail "logout: esperado 200 ou 204, recebido ${logout_status}"
  log "logout: ${logout_status}"

  revoked_status="$(request_status GET "${api_url}/api/auth/me" "${token}")"
  status_allowed "${revoked_status}" "401,403" \
    || fail "token revogado: esperado 401 ou 403, recebido ${revoked_status}"
  log "token revogado: ${revoked_status}"
fi

if [[ "${HOMOLOGATION_CHECK_GOOGLE_NEGATIVE:-false}" == "true" ]]; then
  bootstrap_csrf
  google_body='{"credential":"homologation-invalid-google-credential"}'
  google_status="$(request_status POST "${api_url}/api/auth/login/google" "" "${google_body}")"
  status_allowed "${google_status}" "401,422" || fail "Google inválido: esperado 401 ou 422, recebido ${google_status}"
  log "Google inválido: ${google_status}"
fi

log "Smoke full-stack concluído sem registrar tokens ou senhas."
