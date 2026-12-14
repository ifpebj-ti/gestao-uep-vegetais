#!/usr/bin/env bash
set -euo pipefail

# Teste de integracao reproduzivel do stack descartavel de observabilidade.
# Requer Docker ativo. Usa projeto, rede e volumes 100% descartaveis (nao altera
# volumes persistentes existentes como gestao-uep-pgdata) e nao envia webhooks externos.

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
cd "${repo_root}"

tmp_dir="$(mktemp -d)"
backup_env=""
if [[ -f .env ]]; then
  backup_env="${tmp_dir}/orig.env"
  cp .env "${backup_env}"
fi

run_id="obs-test-$(date +%s)-$$"
project_name="gestao-uep-${run_id}"

random_hex() {
  openssl rand -hex 32
}

db_pass="$(random_hex)"
jwt_secret="$(random_hex)"
mfa_key="$(random_hex)"
grafana_pass="$(random_hex)"
exporter_pass="$(random_hex)"
prom_port="${OBS_TEST_PROM_PORT:-19090}"
grafana_port="${OBS_TEST_GRAFANA_PORT:-13000}"

umask 077
cat > .env <<EOF
COMPOSE_PROJECT_NAME=${project_name}
DB_NAME=gestao_uep_obs_test
DB_USER=postgres
DB_PASS=${db_pass}
JWT_SECRET=${jwt_secret}
MFA_ENCRYPTION_KEY=${mfa_key}
SPRING_PROFILES_ACTIVE=prod
FRONTEND_URL=http://127.0.0.1:8080
CORS_ALLOWED_ORIGINS=http://127.0.0.1:8080
ENABLE_OBSERVABILITY=true
OTEL_SDK_ENABLED=true
OTEL_TRACES_SAMPLER_ARG=1.0
GRAFANA_ADMIN_PASSWORD=${grafana_pass}
ALERTMANAGER_WEBHOOK_URL=http://127.0.0.1:9/noop
POSTGRES_EXPORTER_USER=obs_exporter
POSTGRES_EXPORTER_PASS=${exporter_pass}
PROMETHEUS_PORT=${prom_port}
GRAFANA_PORT=${grafana_port}
EOF

# Override descartavel: isola container_name, portas 80/443 do Caddy, redes e volume pgdata
override_file="${tmp_dir}/disposable.yml"
cat > "${override_file}" <<EOF
services:
  caddy:
    container_name: !reset null
    ports: !reset []
  backend:
    container_name: !reset null
  frontend:
    container_name: !reset null
  database:
    container_name: !reset null
  mailpit:
    container_name: !reset null
  prometheus:
    container_name: !reset null
  alertmanager:
    container_name: !reset null
  blackbox-exporter:
    container_name: !reset null
  postgres-exporter:
    container_name: !reset null
  tempo:
    container_name: !reset null
  grafana:
    container_name: !reset null

volumes:
  pgdata:
    name: ${project_name}-pgdata

networks:
  app-network:
    name: ${project_name}-app
  observability-network:
    name: ${project_name}-obs
  observability-db-network:
    name: ${project_name}-obs-db
EOF

compose_cmd=(docker compose --env-file .env -f docker-compose.yml -f docker-compose.observability.yml -f "${override_file}")

cleanup() {
  set +e
  "${compose_cmd[@]}" down -v --remove-orphans >/dev/null 2>&1
  if [[ -n "${backup_env}" && -f "${backup_env}" ]]; then
    mv "${backup_env}" .env
  else
    rm -f .env
  fi
  rm -rf "${tmp_dir}"
}
trap cleanup EXIT

repo_win="${repo_root}"
if command -v cygpath >/dev/null 2>&1; then
  repo_win="$(cygpath -m "${repo_root}")"
fi

echo "[obs-test] 1. Validando configuracao Prometheus (promtool) e Alertmanager (amtool)..."
MSYS_NO_PATHCONV=1 docker run --rm --entrypoint promtool \
  -v "${repo_win}/observability/prometheus:/etc/prometheus:ro" \
  prom/prometheus:v3.5.0 check config /etc/prometheus/prometheus.yml

MSYS_NO_PATHCONV=1 docker run --rm --entrypoint promtool \
  -v "${repo_win}/observability/prometheus:/etc/prometheus:ro" \
  prom/prometheus:v3.5.0 check rules /etc/prometheus/alerts.yml

MSYS_NO_PATHCONV=1 docker run --rm --entrypoint sh \
  -e ALERTMANAGER_WEBHOOK_URL=http://127.0.0.1:9/noop \
  -v "${repo_win}/observability/alertmanager/alertmanager.yml:/etc/alertmanager/alertmanager.yml:ro" \
  prom/alertmanager:v0.28.1 -c 'sed "s|\${ALERTMANAGER_WEBHOOK_URL}|${ALERTMANAGER_WEBHOOK_URL}|g" /etc/alertmanager/alertmanager.yml > /tmp/am.yml && amtool check-config /tmp/am.yml'

echo "[obs-test] 2. Subindo database descartavel e provisionando usuario obs_exporter..."
"${compose_cmd[@]}" up -d database
for _ in $(seq 1 30); do
  if "${compose_cmd[@]}" exec -T database pg_isready -U postgres -d gestao_uep_obs_test >/dev/null 2>&1; then
    break
  fi
  sleep 2
done

set -a
source .env
set +a
"${compose_cmd[@]}" exec -T database \
  psql -v ON_ERROR_STOP=1 -U postgres -d gestao_uep_obs_test \
    -v exporter_user=obs_exporter -v exporter_pass="${exporter_pass}" -v db_name=gestao_uep_obs_test <<'SQL'
SELECT format('CREATE ROLE %I WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE INHERIT PASSWORD %L', :'exporter_user', :'exporter_pass')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'exporter_user')\gexec
SELECT format('GRANT pg_monitor TO %I', :'exporter_user')\gexec
SELECT format('GRANT CONNECT ON DATABASE %I TO %I', :'db_name', :'exporter_user')\gexec
SELECT format('REVOKE CREATE ON SCHEMA public FROM %I', :'exporter_user')\gexec
SQL

echo "[obs-test] 3. Subindo stack completo descartavel (app + observabilidade)..."
"${compose_cmd[@]}" up -d --build --wait

echo "[obs-test] 4. Validando permissoes minimas do obs_exporter no PostgreSQL 16..."
rolsuper="$("${compose_cmd[@]}" exec -T database \
  psql -U postgres -d gestao_uep_obs_test -tAc "SELECT rolsuper FROM pg_roles WHERE rolname = 'obs_exporter';")"
[[ "${rolsuper}" == "f" ]] || { echo "ERRO: obs_exporter nao pode ser superuser" >&2; exit 1; }

if "${compose_cmd[@]}" exec -T -e PGPASSWORD="${exporter_pass}" database \
  psql -U obs_exporter -d gestao_uep_obs_test -c "SELECT count(*) FROM usuarios;" >/dev/null 2>&1; then
  echo "ERRO: obs_exporter nao deve ter SELECT na tabela usuarios" >&2
  exit 1
fi
echo "[obs-test] obs_exporter confirmado: rolsuper=f e SELECT em usuarios negado."

echo "[obs-test] 5. Validando isolamento de rede (Grafana nao pode alcancar database:5432)..."
if "${compose_cmd[@]}" exec -T grafana sh -c 'nc -z -w 2 database 5432' >/dev/null 2>&1; then
  echo "ERRO: Grafana alcancou database:5432 indevidamente!" >&2
  exit 1
fi
echo "[obs-test] Isolamento de rede confirmado: Grafana nao alcanca database:5432."

echo "[obs-test] 6. Validando protecao do Actuator no prefixo /api e gerando trafego com X-Request-Id..."
req_id="11111111-2222-3333-4444-555555555555"
api_prom_code="$({ "${compose_cmd[@]}" exec -T frontend \
  wget -q -S -O /dev/null --header="X-Request-Id: ${req_id}" http://127.0.0.1:80/api/actuator/prometheus 2>&1 || true; } | sed -nE 's/.*HTTP\/[0-9.]+ ([0-9]{3}).*/\1/p' | tail -n 1)"
[[ "${api_prom_code}" == "403" ]] || { echo "ERRO: /api/actuator/prometheus retornou ${api_prom_code}, esperado 403" >&2; exit 1; }
echo "[obs-test] /api/actuator/prometheus bloqueado com HTTP 403."

for _ in 1 2 3 4 5; do
  "${compose_cmd[@]}" exec -T frontend \
    wget -q -O /dev/null --header="X-Request-Id: ${req_id}" http://127.0.0.1:80/api/auth/csrf || true
done

echo "[obs-test] 7. Verificando /actuator/prometheus com histograma http_server_requests_seconds_bucket..."
prom_metrics="$("${compose_cmd[@]}" exec -T backend wget -q -O - http://127.0.0.1:8080/actuator/prometheus)"
[[ "${prom_metrics}" == *'http_server_requests_seconds_bucket'* ]] \
  || { echo "ERRO: http_server_requests_seconds_bucket ausente em /actuator/prometheus" >&2; exit 1; }
echo "[obs-test] Histograma http_server_requests_seconds_bucket confirmado."

echo "[obs-test] 8. Aguardando scrape do Prometheus e validando targets + pg_up..."
sleep 20
prom_targets="$(curl -sf "http://127.0.0.1:${prom_port}/api/v1/targets")"
echo "${prom_targets}" | node -e '
const data = JSON.parse(require("fs").readFileSync(0, "utf8"));
const active = data.data.activeTargets || [];
if (active.length < 5) throw new Error("Targets insuficientes: " + active.length);
const down = active.filter(t => t.health !== "up");
if (down.length > 0) throw new Error("Targets DOWN: " + JSON.stringify(down.map(d => [d.scrapeUrl, d.lastError])));
console.log("[obs-test] Todos os " + active.length + " targets do Prometheus estao UP.");
'

pg_up_val="$(curl -sf "http://127.0.0.1:${prom_port}/api/v1/query?query=pg_up" | node -e 'const d=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(d.data.result[0]?.value?.[1] ?? "missing")')"
[[ "${pg_up_val}" == "1" ]] || { echo "ERRO: pg_up=${pg_up_val}, esperado 1" >&2; exit 1; }
echo "[obs-test] pg_up=1 confirmado no Prometheus."

echo "[obs-test] 9. Validando Grafana (anonimo bloqueado, autenticado retorna dashboard)..."
anon_code="$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:${grafana_port}/api/dashboards/uid/terrarium-overview")"
[[ "${anon_code}" == "401" || "${anon_code}" == "403" ]] || { echo "ERRO: Grafana anonimo retornou ${anon_code}" >&2; exit 1; }

dash_json="$(curl -sf -u "admin:${grafana_pass}" "http://127.0.0.1:${grafana_port}/api/dashboards/uid/terrarium-overview")"
[[ "${dash_json}" == *'"uid":"terrarium-overview"'* ]] \
  || { echo "ERRO: Grafana nao retornou dashboard terrarium-overview" >&2; exit 1; }
echo "[obs-test] Grafana autenticado retornou dashboard terrarium-overview."

echo "[obs-test] 10. Validando correlacao requestId/traceId/spanId nos logs e recebimento no Tempo..."
backend_logs="$("${compose_cmd[@]}" logs backend)"
req_lines="$(grep "requestId=${req_id}" <<< "${backend_logs}" || true)"
grep -Eq 'traceId=[0-9a-f]{32} spanId=[0-9a-f]{16}' <<< "${req_lines}" \
  || { echo "ERRO: traceId/spanId ausentes no log do backend para requestId=${req_id}" >&2; printf '%s\n' "${req_lines}" | head -n 5 >&2; exit 1; }
trace_id="$(sed -nE 's/.*traceId=([0-9a-f]{32}).*/\1/p' <<< "${req_lines}" | tail -n 1)"
echo "[obs-test] Correlacao requestId=${req_id} -> traceId=${trace_id} confirmada nos logs do backend."

trace_found=false
for _ in 1 2 3 4 5; do
  if "${compose_cmd[@]}" exec -T tempo wget -q -O - "http://127.0.0.1:3200/api/traces/${trace_id}" 2>/dev/null | grep -q '"batches"'; then
    trace_found=true
    break
  fi
  sleep 3
done

if [[ "${trace_found}" != true ]]; then
  echo "ERRO: Trace ${trace_id} nao encontrado no Tempo." >&2
  echo "--- Tempo logs ---" >&2
  "${compose_cmd[@]}" logs --tail=30 tempo >&2 || true
  echo "--- Backend OTLP/OpenTelemetry logs ---" >&2
  grep -iE 'otel|otlp|tempo|trace|export' <<< "${backend_logs}" | tail -n 20 >&2 || true
  exit 1
fi
echo "[obs-test] Recebimento do trace real ${trace_id} no Tempo confirmado!"

echo "[obs-test] Integracao completa de observabilidade aprovada!"
