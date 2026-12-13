#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
cd "${repo_root}"

required_files=(
  docker-compose.yml
  docker-compose.observability.yml
  Caddyfile
  observability/prometheus/prometheus.yml
  observability/prometheus/alerts.yml
  observability/alertmanager/alertmanager.yml
  observability/blackbox/blackbox.yml
  observability/tempo/tempo.yml
  observability/postgres/provision-exporter-user.sh
  observability/grafana/provisioning/datasources/datasources.yml
  observability/grafana/provisioning/dashboards/dashboards.yml
  observability/grafana/dashboards/terrarium-overview.json
)

for required_file in "${required_files[@]}"; do
  [[ -f "${required_file}" ]] || { printf 'Arquivo obrigatorio ausente: %s\n' "${required_file}" >&2; exit 1; }
done

# 1. Sintaxe de script de provisionamento
bash -n observability/postgres/provision-exporter-user.sh

# 2. Validacao JSON do dashboard Grafana e estrutura minima
node -e '
const fs = require("fs");
const dash = JSON.parse(fs.readFileSync("observability/grafana/dashboards/terrarium-overview.json", "utf8"));
if (!dash.uid || !Array.isArray(dash.panels) || dash.panels.length < 6) {
  throw new Error("Dashboard JSON invalido ou incompleto");
}
for (const panel of dash.panels) {
  if (!panel.datasource || panel.datasource.uid !== "prometheus") {
    throw new Error(`Painel ${panel.id} sem datasource prometheus explicito`);
  }
}
'

# 3. Proibicao de socket Docker, tag latest, portas publicas e reuso de DB_USER/DB_PASS no exporter
if grep -RIn --exclude='*.md' 'docker.sock\|:latest\|0\.0\.0\.0:3000\|0\.0\.0\.0:9090\|0\.0\.0\.0:9093\|0\.0\.0\.0:3200\|0\.0\.0\.0:9115\|0\.0\.0\.0:9187' \
  docker-compose.observability.yml observability; then
  printf 'A configuracao nao pode expor socket Docker, usar latest ou publicar portas administrativas.\n' >&2
  exit 1
fi

if grep -En 'DATA_SOURCE_(USER|PASS).*\$\{DB_(USER|PASS)' docker-compose.observability.yml; then
  printf 'postgres-exporter nao pode reutilizar DB_USER/DB_PASS; use usuario dedicado de observabilidade.\n' >&2
  exit 1
fi

# 4. Consistencia do caminho de dashboards provisionados no Grafana
grep -q 'path: /etc/grafana/dashboards' observability/grafana/provisioning/dashboards/dashboards.yml \
  || { printf 'dashboards.yml deve apontar para /etc/grafana/dashboards\n' >&2; exit 1; }
grep -q './observability/grafana/dashboards:/etc/grafana/dashboards:ro' docker-compose.observability.yml \
  || { printf 'docker-compose.observability.yml deve montar /etc/grafana/dashboards:ro\n' >&2; exit 1; }

# 5. Validacao Compose (base sozinho, base + overlay, isolamento de redes, e cenarios de falha)
tmp_dir="$(mktemp -d)"
temporary_env_created=false
cleanup() {
  rm -rf "${tmp_dir}"
  if [[ "${temporary_env_created}" == true ]]; then
    rm -f .env
  fi
}
trap cleanup EXIT

valid_env="${tmp_dir}/valid.env"
cat > "${valid_env}" <<'EOF'
DB_NAME=gestao_uep_ci
DB_USER=postgres
DB_PASS=ci-only-db-password-24chars
JWT_SECRET=ci-only-jwt-secret-32chars-minimum
MFA_ENCRYPTION_KEY=ci-only-mfa-key-32chars-minimum
GRAFANA_ADMIN_PASSWORD=ci-only-grafana-password
ALERTMANAGER_WEBHOOK_URL=http://example.invalid/alert
POSTGRES_EXPORTER_USER=obs_exporter
POSTGRES_EXPORTER_PASS=ci-only-exporter-password
PROMETHEUS_PORT=19090
GRAFANA_PORT=13000
EOF

if [[ ! -f .env ]]; then
  temporary_env_created=true
  cp "${valid_env}" .env
fi

# Base compose sem overlay deve continuar valido
docker compose --env-file "${valid_env}" -f docker-compose.yml config --quiet

# Base + overlay com todas as variaveis obrigatorias (validacao estrutural em JSON)
rendered="${tmp_dir}/rendered.json"
docker compose \
  --env-file "${valid_env}" \
  -f docker-compose.yml \
  -f docker-compose.observability.yml \
  config --format json > "${rendered}"

# Verificar isolamento de rede, portas e ausencias de privilegios excessivos
node -e '
const fs = require("fs");
const cfg = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
const dbNets = Object.keys(cfg.services.database.networks || {});
if (!dbNets.includes("observability-db-network")) {
  throw new Error("database deve pertencer a observability-db-network");
}
if (dbNets.includes("observability-network")) {
  throw new Error("database nao deve pertencer a observability-network");
}
if (!cfg.networks["observability-db-network"]?.internal) {
  throw new Error("observability-db-network deve ter internal: true");
}
for (const svc of ["prometheus", "grafana", "tempo", "alertmanager", "blackbox-exporter"]) {
  const nets = Object.keys(cfg.services[svc].networks || {});
  if (nets.includes("observability-db-network") || nets.includes("app-network")) {
    throw new Error(`Servico ${svc} nao deve conectar-se a app-network ou observability-db-network`);
  }
}
for (const svc of ["alertmanager", "blackbox-exporter", "postgres-exporter", "tempo"]) {
  if ((cfg.services[svc].ports || []).length > 0) {
    throw new Error(`Servico interno ${svc} nao deve publicar portas no host`);
  }
}
for (const svc of ["prometheus", "grafana"]) {
  for (const p of cfg.services[svc].ports || []) {
    if (p.host_ip !== "127.0.0.1") {
      throw new Error(`Servico ${svc} deve publicar somente em 127.0.0.1, encontrado: ${p.host_ip}`);
    }
  }
}
' "${rendered}"

# Cenarios negativos: variaveis obrigatorias ausentes devem falhar
for missing_var in GRAFANA_ADMIN_PASSWORD ALERTMANAGER_WEBHOOK_URL POSTGRES_EXPORTER_PASS; do
  bad_env="${tmp_dir}/missing-${missing_var}.env"
  grep -v "^${missing_var}=" "${valid_env}" > "${bad_env}"
  if docker compose --env-file "${bad_env}" -f docker-compose.yml -f docker-compose.observability.yml config --quiet 2>/dev/null; then
    printf 'ERRO: compose aceitou configuracao sem %s obrigatorio.\n' "${missing_var}" >&2
    exit 1
  fi
done

printf 'Observability compose and security validation passed.\n'
