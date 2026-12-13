#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
cd "${repo_root}"

required_files=(
  docker-compose.observability.yml
  observability/prometheus/prometheus.yml
  observability/prometheus/alerts.yml
  observability/alertmanager/alertmanager.yml
  observability/blackbox/blackbox.yml
  observability/tempo/tempo.yml
  observability/grafana/provisioning/datasources/datasources.yml
  observability/grafana/provisioning/dashboards/dashboards.yml
  observability/grafana/dashboards/terrarium-overview.json
)

for required_file in "${required_files[@]}"; do
  [[ -f "${required_file}" ]] || { printf 'Arquivo obrigatorio ausente: %s\n' "${required_file}" >&2; exit 1; }
done

if grep -RIn --exclude='*.md' 'docker.sock\|:latest\|0\.0\.0\.0:3000\|0\.0\.0\.0:9090' \
  docker-compose.observability.yml observability; then
  printf 'A configuracao nao pode expor socket Docker, usar latest ou publicar portas publicas.\n' >&2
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
GRAFANA_ADMIN_PASSWORD=ci-only-grafana-password
ALERTMANAGER_WEBHOOK_URL=http://example.invalid/alert
PROMETHEUS_PORT=19090
GRAFANA_PORT=13000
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
  -f docker-compose.observability.yml \
  config --quiet

printf 'Observability compose validation passed.\n'
