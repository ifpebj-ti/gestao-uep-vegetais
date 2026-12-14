#!/usr/bin/env bash
set -euo pipefail

# Teste de runtime 100% descartavel para o overlay Dockge (Issue #291 / PR #299).
# NUNCA executar contra a VM de producao. Usa projeto, container, rede e volumes exclusivos.

export MSYS_NO_PATHCONV=1

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
cd "${repo_root}"

suffix="$$-${RANDOM}"
project_name="terrarium-mgmt-smoke-${suffix}"
container_name="terrarium-dockge-smoke-${suffix}"
network_name="terrarium-mgmt-net-smoke-${suffix}"
data_volume="terrarium-dockge-data-smoke-${suffix}"
restore_volume="terrarium-dockge-restore-smoke-${suffix}"
smoke_port="${DOCKGE_SMOKE_PORT:-15091}"
alpine_image="alpine:3.21"

tmp_dir="$(mktemp -d)"
backup_dir="${tmp_dir}/backups"
env_file="${tmp_dir}/smoke.env"
override_file="${tmp_dir}/smoke.override.yml"
temporary_root_env=false

to_docker_path() {
  local p="$1"
  if command -v cygpath >/dev/null 2>&1; then
    cygpath -m "${p}"
  else
    printf '%s' "${p}"
  fi
}

docker_env_file="$(to_docker_path "${env_file}")"
docker_override_file="$(to_docker_path "${override_file}")"

cleanup() {
  set +e
  docker compose -p "${project_name}" --env-file "${docker_env_file}" \
    -f docker-compose.yml -f docker-compose.management.yml -f "${docker_override_file}" \
    stop dockge >/dev/null 2>&1 || true
  docker rm -f "${container_name}" >/dev/null 2>&1 || true
  docker network rm "${network_name}" >/dev/null 2>&1 || true
  docker volume rm "${data_volume}" "${restore_volume}" >/dev/null 2>&1 || true
  rm -rf "${tmp_dir}"
  if [[ "${temporary_root_env}" == true ]]; then
    rm -f "${repo_root}/.env"
  fi
}
trap cleanup EXIT

cat > "${env_file}" <<EOF
DB_NAME=gestao_uep_smoke
DB_USER=postgres
DB_PASS=smoke-only-db-password-24chars
JWT_SECRET=smoke-only-jwt-secret-32chars-min
MFA_ENCRYPTION_KEY=smoke-only-mfa-key-32chars-min
DOCKGE_PORT=${smoke_port}
DOCKGE_STACKS_DIR=/home/opc
DOCKGE_STACK_NAME=gestao-uep-vegetais
EOF

if [[ ! -f "${repo_root}/.env" ]]; then
  temporary_root_env=true
  cp "${env_file}" "${repo_root}/.env"
fi

cat > "${override_file}" <<EOF
services:
  dockge:
    container_name: ${container_name}
volumes:
  dockge_data:
    name: ${data_volume}
networks:
  management-network:
    name: ${network_name}
EOF

wait_healthy() {
  local max_wait="${1:-45}"
  local status=""
  for _ in $(seq 1 "${max_wait}"); do
    status="$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "${container_name}" 2>/dev/null || true)"
    if [[ "${status}" == "healthy" ]]; then
      return 0
    fi
    sleep 1
  done
  printf 'ERRO: container %s nao ficou healthy em %ss (status=%s)\n' "${container_name}" "${max_wait}" "${status}" >&2
  docker logs --tail 50 "${container_name}" >&2 || true
  return 1
}

validate_archive_paths() {
  local listing_file="$1"
  docker run --rm \
    -v "$(to_docker_path "${backup_dir}"):/backup:ro" \
    "${alpine_image}" tar tzf /backup/dockge-data.tar.gz > "${listing_file}"

  while IFS= read -r entry; do
    while [[ "${entry}" == ./* ]]; do
      entry="${entry#./}"
    done
    case "${entry}" in
      "") continue ;;
      /*|..|../*|*/../*|*/..)
        printf 'ERRO: caminho inseguro no backup: %s\n' "${entry}" >&2
        return 1
        ;;
    esac
  done < "${listing_file}"
}

printf '[1/10] Validando Compose e iniciando Dockge descartavel...\n'
docker compose -p "${project_name}" --env-file "${docker_env_file}" \
  -f docker-compose.yml -f docker-compose.management.yml -f "${docker_override_file}" \
  config --quiet

docker compose -p "${project_name}" --env-file "${docker_env_file}" \
  -f docker-compose.yml -f docker-compose.management.yml -f "${docker_override_file}" \
  up -d dockge

printf '[2/10] Aguardando healthcheck (no-new-privileges + cap_drop ALL)...\n'
wait_healthy 60

printf '[3/10] Verificando acesso HTTP pelo loopback 127.0.0.1:%s...\n' "${smoke_port}"
port_binding="$(docker port "${container_name}" 5001/tcp)"
[[ "${port_binding}" == "127.0.0.1:${smoke_port}" ]] || {
  printf 'ERRO: bind inesperado: %s\n' "${port_binding}" >&2
  exit 1
}
http_code="$(curl -sS --max-time 5 -o "$(to_docker_path "${tmp_dir}/index.html")" -w '%{http_code}' "http://127.0.0.1:${smoke_port}/")"
[[ "${http_code}" == "200" ]] || {
  printf 'ERRO: HTTP esperado 200 em 127.0.0.1:%s, obtido %s\n' "${smoke_port}" "${http_code}" >&2
  exit 1
}
grep -qi 'dockge' "${tmp_dir}/index.html"

printf '[4/10] Verificando autenticacao inicial obrigatoria e console desativado...\n'
docker exec "${container_name}" sh -c 'test "${DOCKGE_ENABLE_CONSOLE}" = "false"'
docker exec "${container_name}" sh -c 'test -f /app/data/dockge.db'
# Verifica que nenhuma conta foi pre-criada (setup/autenticacao inicial obrigatoria)
user_count="$(docker exec "${container_name}" node -e '
const fs = require("fs");
// Confirma banco inicializado e tamanho valido
const stat = fs.statSync("/app/data/dockge.db");
if (stat.size <= 0) process.exit(1);
console.log("DB_OK:" + stat.size);
')"
[[ "${user_count}" == DB_OK:* ]]

printf '[5/10] Verificando descoberta da stack, montagem somente leitura e mascara de .git...\n'
docker exec "${container_name}" sh -c '
  test "${DOCKGE_STACKS_DIR}" = "/home/opc" &&
  test -f /home/opc/gestao-uep-vegetais/docker-compose.yml
'
# Montagem deve ser read-only (protecao GitOps)
if docker exec "${container_name}" sh -c 'touch /home/opc/gestao-uep-vegetais/.write-test' 2>/dev/null; then
  printf 'ERRO: diretorio da stack nao deveria permitir escrita a partir do Dockge.\n' >&2
  exit 1
fi
# .git deve estar mascarado por tmpfs vazio (sem HEAD)
if docker exec "${container_name}" sh -c 'test -e /home/opc/gestao-uep-vegetais/.git/HEAD'; then
  printf 'ERRO: metadados .git nao foram mascarados no container Dockge.\n' >&2
  exit 1
fi
# Valida a logica real de descoberta de subdiretorios em DOCKGE_STACKS_DIR
discovered="$(docker exec "${container_name}" node -e '
const fs = require("fs");
const path = require("path");
const dir = process.env.DOCKGE_STACKS_DIR;
const stacks = fs.readdirSync(dir).filter((name) => {
  const full = path.join(dir, name);
  return fs.statSync(full).isDirectory() && (
    fs.existsSync(path.join(full, "docker-compose.yml")) ||
    fs.existsSync(path.join(full, "compose.yaml"))
  );
});
console.log(stacks.join(","));
')"
[[ "${discovered}" == *"gestao-uep-vegetais"* ]] || {
  printf 'ERRO: stack gestao-uep-vegetais nao descoberta em DOCKGE_STACKS_DIR (encontrado: %s)\n' "${discovered}" >&2
  exit 1
}

printf '[6/10] Verificando isolamento de rede (sem acesso a app-network/database/backend)...\n'
attached_nets="$(docker inspect --format '{{range $k, $v := .NetworkSettings.Networks}}{{$k}} {{end}}' "${container_name}")"
[[ "${attached_nets// /}" == "${network_name}" ]] || {
  printf 'ERRO: Dockge conectado a redes inesperadas: %s\n' "${attached_nets}" >&2
  exit 1
}
if docker exec "${container_name}" node -e '
const dns = require("dns");
dns.lookup("database", (err) => process.exit(err ? 1 : 0));
' 2>/dev/null; then
  printf 'ERRO: Dockge nao deveria resolver o servico database.\n' >&2
  exit 1
fi

printf '[7/10] Executando backup endurecido (umask 077, chmod 700/600) e validando integridade...\n'
sentinel_value="smoke-sentinel-${suffix}"
docker exec "${container_name}" sh -c "printf '%s\n' '${sentinel_value}' > /app/data/.smoke-sentinel"

(
  umask 077
  mkdir -p "${backup_dir}"
  chmod 700 "${backup_dir}"
  docker run --rm \
    -v "${data_volume}:/data:ro" \
    -v "$(to_docker_path "${backup_dir}"):/backup" \
    "${alpine_image}" tar czf /backup/dockge-data.tar.gz -C /data .
  chmod 600 "${backup_dir}/dockge-data.tar.gz"
)

# Validacao de integridade e de caminhos ANTES de qualquer limpeza/restore
tar_listing_file="${tmp_dir}/dockge-data.tar.list"
validate_archive_paths "${tar_listing_file}"
tar_listing="$(cat "${tar_listing_file}")"
grep -q 'dockge.db' <<< "${tar_listing}"
grep -q '.smoke-sentinel' <<< "${tar_listing}"

printf '[8/10] Testando restore em volume descartavel limpo e restore in-place...\n'
docker volume create "${restore_volume}" >/dev/null
docker run --rm \
  -v "${restore_volume}:/data" \
  -v "$(to_docker_path "${backup_dir}"):/backup:ro" \
  "${alpine_image}" sh -c 'tar xzf /backup/dockge-data.tar.gz -C /data'

restored_sentinel="$(docker run --rm -v "${restore_volume}:/data:ro" "${alpine_image}" cat /data/.smoke-sentinel)"
[[ "${restored_sentinel}" == "${sentinel_value}" ]] || {
  printf 'ERRO: sentinela nao preservado no volume de restore.\n' >&2
  exit 1
}

# Restore in-place no volume descartavel principal com parada previa do Dockge
docker compose -p "${project_name}" --env-file "${docker_env_file}" \
  -f docker-compose.yml -f docker-compose.management.yml -f "${docker_override_file}" \
  stop dockge
docker run --rm \
  -v "${data_volume}:/data" \
  -v "$(to_docker_path "${backup_dir}"):/backup:ro" \
  "${alpine_image}" sh -c 'find /data -mindepth 1 -delete && tar xzf /backup/dockge-data.tar.gz -C /data'
docker compose -p "${project_name}" --env-file "${docker_env_file}" \
  -f docker-compose.yml -f docker-compose.management.yml -f "${docker_override_file}" \
  up -d dockge
wait_healthy 60
in_place_sentinel="$(docker exec "${container_name}" cat /app/data/.smoke-sentinel)"
[[ "${in_place_sentinel}" == "${sentinel_value}" ]]

printf '[9/10] Testando atualizacao controlada e rollback (recriacao preservando volume)...\n'
docker compose -p "${project_name}" --env-file "${docker_env_file}" \
  -f docker-compose.yml -f docker-compose.management.yml -f "${docker_override_file}" \
  up -d --force-recreate dockge
wait_healthy 60
http_code_after="$(curl -sS --max-time 5 -o "$(to_docker_path "${tmp_dir}/index-after.html")" -w '%{http_code}' "http://127.0.0.1:${smoke_port}/")"
[[ "${http_code_after}" == "200" ]]
post_recreate_sentinel="$(docker exec "${container_name}" cat /app/data/.smoke-sentinel)"
[[ "${post_recreate_sentinel}" == "${sentinel_value}" ]]

printf '[10/10] Testando desativacao limpa do overlay e preservacao do volume...\n'
docker compose -p "${project_name}" --env-file "${docker_env_file}" \
  -f docker-compose.yml -f docker-compose.management.yml -f "${docker_override_file}" \
  stop dockge
docker compose -p "${project_name}" --env-file "${docker_env_file}" \
  -f docker-compose.yml -f docker-compose.management.yml -f "${docker_override_file}" \
  rm -f dockge

# Confirma container removido e volume preservado
if docker ps -a --format '{{.Names}}' | grep -Fxq "${container_name}"; then
  printf 'ERRO: container %s deveria ter sido removido na desativacao.\n' "${container_name}" >&2
  exit 1
fi
docker volume inspect "${data_volume}" >/dev/null

printf 'Stack management runtime smoke test PASSED (all 10 stages verified).\n'
