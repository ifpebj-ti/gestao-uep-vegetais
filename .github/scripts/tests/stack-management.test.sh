#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
cd "${repo_root}"

required_files=(
  docker-compose.management.yml
  docs/stack-management.md
)

for required_file in "${required_files[@]}"; do
  [[ -f "${required_file}" ]] || { printf 'Arquivo obrigatorio ausente: %s\n' "${required_file}" >&2; exit 1; }
done

grep -Fq 'image: louislam/dockge:1.5.0' docker-compose.management.yml
grep -Fq '127.0.0.1:${DOCKGE_PORT:-5001}:5001' docker-compose.management.yml
grep -Fq 'DOCKGE_ENABLE_CONSOLE: "false"' docker-compose.management.yml
grep -Fq 'internal: true' docker-compose.management.yml

if grep -Eq '0\.0\.0\.0:5001|:latest' docker-compose.management.yml; then
  printf 'Dockge nao pode usar latest ou publicar a interface em todas as interfaces.\n' >&2
  exit 1
fi

temporary_env_created=false
if [[ ! -f .env ]]; then
  temporary_env_created=true
  cat > .env <<'EOF'
DB_NAME=gestao_uep_ci
DB_USER=postgres
DB_PASS=ci-only-password
JWT_SECRET=ci-only-jwt-secret
MFA_ENCRYPTION_KEY=ci-only-mfa-key
DOCKGE_PORT=15001
DOCKGE_STACKS_DIR=/home/opc/gestao-uep-vegetais
DOCKGE_PUID=1000
DOCKGE_PGID=1000
EOF
fi

cleanup() {
  if [[ "${temporary_env_created}" == true ]]; then
    rm -f .env
  fi
}
trap cleanup EXIT

docker compose \
  --env-file .env \
  -f docker-compose.yml \
  -f docker-compose.management.yml \
  config --quiet

printf 'Stack management compose validation passed.\n'
