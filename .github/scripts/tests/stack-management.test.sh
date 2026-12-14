#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
cd "${repo_root}"

required_files=(
  docker-compose.yml
  docker-compose.management.yml
  docker-compose.observability.yml
  docs/stack-management.md
  .github/workflows/deploy-oracle.yml
  .env.example
)

for required_file in "${required_files[@]}"; do
  [[ -f "${required_file}" ]] || { printf 'Arquivo obrigatorio ausente: %s\n' "${required_file}" >&2; exit 1; }
done

if [[ -f .github/scripts/tests/stack-management-runtime-smoke.sh ]]; then
  bash -n .github/scripts/tests/stack-management-runtime-smoke.sh
fi

# Proibicao de tag latest, bind em todas as interfaces e variaveis mortas PUID/PGID
if grep -En '0\.0\.0\.0:5001|:latest|^\s*(PUID|PGID):' docker-compose.management.yml; then
  printf 'docker-compose.management.yml nao pode usar latest, publicar em 0.0.0.0 ou declarar PUID/PGID ineficazes.\n' >&2
  exit 1
fi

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
DOCKGE_PORT=15001
DOCKGE_STACKS_DIR=/home/opc
DOCKGE_STACK_NAME=gestao-uep-vegetais
EOF

if [[ ! -f .env ]]; then
  temporary_env_created=true
  cp "${valid_env}" .env
fi

# 1. Validar as 4 combinacoes possiveis de overlays (FASE 5)
# (a) Observabilidade OFF / Dockge OFF
docker compose --env-file "${valid_env}" \
  -f docker-compose.yml \
  config --quiet

# (b) Observabilidade ON / Dockge OFF
docker compose --env-file "${valid_env}" \
  -f docker-compose.yml \
  -f docker-compose.observability.yml \
  config --quiet

# (c) Observabilidade OFF / Dockge ON
docker compose --env-file "${valid_env}" \
  -f docker-compose.yml \
  -f docker-compose.management.yml \
  config --quiet

# (d) Observabilidade ON / Dockge ON (coexistencia completa)
rendered_all="${tmp_dir}/rendered-all.json"
docker compose --env-file "${valid_env}" \
  -f docker-compose.yml \
  -f docker-compose.observability.yml \
  -f docker-compose.management.yml \
  config --format json > "${rendered_all}"

# 2. Validacao estrutural, de seguranca e de coexistencia via JSON
node -e '
const fs = require("fs");
const cfg = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
const dockge = cfg.services && cfg.services.dockge;
if (!dockge) {
  throw new Error("Servico dockge ausente na configuracao renderizada");
}

// Imagem fixada (sem :latest)
if (dockge.image !== "louislam/dockge:1.5.0") {
  throw new Error(`Imagem inesperada para dockge: ${dockge.image}`);
}

// Porta publicada estritamente em 127.0.0.1
if (!Array.isArray(dockge.ports) || dockge.ports.length !== 1) {
  throw new Error("Dockge deve publicar exatamente uma porta");
}
const port = dockge.ports[0];
if (port.host_ip !== "127.0.0.1" || Number(port.target) !== 5001) {
  throw new Error(`Bind de porta inseguro ou inesperado: ${JSON.stringify(port)}`);
}

// Ambiente: console desativado, stacks dir definido, sem PUID/PGID mortos
const env = dockge.environment || {};
if (String(env.DOCKGE_ENABLE_CONSOLE) !== "false") {
  throw new Error("DOCKGE_ENABLE_CONSOLE deve ser false");
}
if (env.DOCKGE_STACKS_DIR !== "/home/opc") {
  throw new Error(`DOCKGE_STACKS_DIR inesperado: ${env.DOCKGE_STACKS_DIR}`);
}
if ("PUID" in env || "PGID" in env) {
  throw new Error("PUID/PGID nao devem ser declarados pois nao tem efeito em louislam/dockge:1.5.0");
}

// Volumes: diretorio da stack montado :ro como subdiretorio de DOCKGE_STACKS_DIR
const volumes = dockge.volumes || [];
const stackMount = volumes.find((v) => v.target === "/home/opc/gestao-uep-vegetais");
if (!stackMount || stackMount.read_only !== true) {
  throw new Error("O diretorio da stack deve ser montado como subdiretorio de DOCKGE_STACKS_DIR com read_only: true");
}
const sockMount = volumes.find((v) => v.target === "/var/run/docker.sock");
if (!sockMount) {
  throw new Error("Socket Docker nao encontrado na configuracao do Dockge");
}

// Mascara de .git via tmpfs
const tmpfsList = dockge.tmpfs || [];
if (!tmpfsList.some((t) => String(t).includes("/home/opc/gestao-uep-vegetais/.git"))) {
  throw new Error("tmpfs deve mascarar .git dentro do diretorio montado da stack");
}

// Isolamento de rede: somente management-network (nao app-network nem observability-db-network)
const dockgeNets = Object.keys(dockge.networks || {});
if (dockgeNets.length !== 1 || dockgeNets[0] !== "management-network") {
  throw new Error(`Redes do dockge devem conter apenas management-network; encontrado: ${dockgeNets.join(",")}`);
}
const mgmtNet = cfg.networks && cfg.networks["management-network"];
if (!mgmtNet || mgmtNet.driver !== "bridge" || mgmtNet.internal === true) {
  throw new Error("management-network deve ser bridge dedicada sem internal:true para permitir bind em 127.0.0.1");
}

// Hardening e confiabilidade
const secOpts = dockge.security_opt || [];
if (!secOpts.includes("no-new-privileges:true")) {
  throw new Error("Dockge deve configurar security_opt: no-new-privileges:true");
}
const capDrop = dockge.cap_drop || [];
if (!capDrop.includes("ALL")) {
  throw new Error("Dockge deve configurar cap_drop: ALL");
}
if (!dockge.mem_limit || Number(dockge.mem_limit) <= 0) {
  throw new Error("Dockge deve definir mem_limit");
}
if (Number(dockge.cpus) !== 0.5) {
  throw new Error("Dockge deve limitar CPU a 0.50");
}
if (Number(dockge.pids_limit) !== 256) {
  throw new Error("Dockge deve limitar processos a 256");
}
if (!dockge.logging || dockge.logging.driver !== "json-file" || !dockge.logging.options?.["max-size"]) {
  throw new Error("Dockge deve configurar rotacao de logs json-file");
}
if (!dockge.healthcheck || !Array.isArray(dockge.healthcheck.test)) {
  throw new Error("Dockge deve definir healthcheck explicito");
}

// Nenhum outro servico pode montar /var/run/docker.sock
for (const [name, svc] of Object.entries(cfg.services)) {
  if (name === "dockge") continue;
  const hasSock = (svc.volumes || []).some((v) => String(v.source || v.target || "").includes("docker.sock"));
  if (hasSock) {
    throw new Error(`Servico ${name} nao deve montar /var/run/docker.sock`);
  }
}

// Nenhuma colisao de portas publicadas no host entre base, observabilidade e gestao
const publishedPorts = new Set();
for (const [name, svc] of Object.entries(cfg.services)) {
  for (const p of svc.ports || []) {
    const key = `${p.host_ip || "0.0.0.0"}:${p.published}/${p.protocol || "tcp"}`;
    if (publishedPorts.has(key)) {
      throw new Error(`Colisao de porta publicada (${key}) envolvendo servico ${name}`);
    }
    publishedPorts.add(key);
  }
}
' "${rendered_all}"

# 3. Validar integracao e parser estrito de flags no workflow deploy-oracle.yml
grep -Fq 'parse_env_flag()' .github/workflows/deploy-oracle.yml
grep -Fq 'ENABLE_OBSERVABILITY' .github/workflows/deploy-oracle.yml
grep -Fq 'ENABLE_STACK_MANAGER' .github/workflows/deploy-oracle.yml
grep -Fq 'docker-compose.management.yml' .github/workflows/deploy-oracle.yml

# Testar o comportamento do parser real de flags do deploy-oracle.yml com casos validos e invalidos
test_env_dir="${tmp_dir}/flag-test"
mkdir -p "${test_env_dir}"
run_flag_parser() {
  local raw_content="$1"
  local flag_name="$2"
  printf '%b' "${raw_content}" > "${test_env_dir}/.env"
  (
    cd "${test_env_dir}"
    parse_env_flag() {
      local key="$1"
      awk -F= -v k="${key}" '$1 ~ "^[[:space:]]*" k "[[:space:]]*$" { sub(/^[^=]*=/, ""); gsub(/^[[:space:]"\x27]+|[[:space:]"\x27\r]+$/, ""); val=$0 } END { print val }' .env || true
    }
    val="$(parse_env_flag "${flag_name}")"
    case "${val}" in
      true|false|"") printf "%s" "${val}" ;;
      *) exit 42 ;;
    esac
  )
}

# Garantir que o awk do deploy-oracle.yml corresponde ao parser testado
grep -Fq 'gsub(/^[[:space:]"\x27]+|[[:space:]"\x27\r]+$/, "")' .github/workflows/deploy-oracle.yml

[[ "$(run_flag_parser 'ENABLE_STACK_MANAGER=true\n' ENABLE_STACK_MANAGER)" == "true" ]]
[[ "$(run_flag_parser 'ENABLE_STACK_MANAGER=false\n' ENABLE_STACK_MANAGER)" == "false" ]]
[[ "$(run_flag_parser 'OTHER=1\n' ENABLE_STACK_MANAGER)" == "" ]]
[[ "$(run_flag_parser '  ENABLE_STACK_MANAGER = "true" \r\n' ENABLE_STACK_MANAGER)" == "true" ]]
[[ "$(run_flag_parser "ENABLE_STACK_MANAGER='false'\r\n" ENABLE_STACK_MANAGER)" == "false" ]]
[[ "$(run_flag_parser 'ENABLE_STACK_MANAGER=false\nENABLE_STACK_MANAGER=true\n' ENABLE_STACK_MANAGER)" == "true" ]]

if run_flag_parser 'ENABLE_STACK_MANAGER=yes\n' ENABLE_STACK_MANAGER >/dev/null 2>&1; then
  printf 'Parser de flags deveria rejeitar valor invalido (yes).\n' >&2
  exit 1
fi
if run_flag_parser 'ENABLE_STACK_MANAGER=1\n' ENABLE_STACK_MANAGER >/dev/null 2>&1; then
  printf 'Parser de flags deveria rejeitar valor invalido (1).\n' >&2
  exit 1
fi

printf 'Stack management static, coexistence, and deploy flag validation passed.\n'
