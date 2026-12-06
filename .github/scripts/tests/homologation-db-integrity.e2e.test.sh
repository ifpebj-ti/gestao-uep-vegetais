#!/usr/bin/env bash
set -euo pipefail
umask 077

# Teste de integracao ponta a ponta (E2E) com PostgreSQL 16 isolado.
# Sobe um container exclusivo em projeto Compose temporario (sem portas expostas
# no host e sem tocar em containers, redes, volumes ou bancos preexistentes).

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPOSITORY_ROOT="$(cd "${SCRIPT_DIR}/../../.." && pwd)"
INTEGRITY_SCRIPT="${REPOSITORY_ROOT}/.github/scripts/homologation-db-integrity.sh"
MIGRATIONS_DIR="${REPOSITORY_ROOT}/backend/src/main/resources/db/migration"

run_id="$(date +%s)"
project_name="gestao-uep-homologation-e2e-${run_id}-$$"
source_db="gestao_uep_homologation"
validation_db="${source_db}_restore_validation_${run_id}"
tamper_db="${validation_db}_tamper"
marker="homologation-${run_id}"

admin_email="admin.e2e.${run_id}@belojardim.ifpe.edu.br"
olericultura_email="prof.olericultura.e2e.${run_id}@belojardim.ifpe.edu.br"
fruticultura_email="prof.fruticultura.e2e.${run_id}@belojardim.ifpe.edu.br"
aluno_email="aluno.e2e.${run_id}@discente.ifpe.edu.br"

tmp_dir="$(mktemp -d)"
compose_file="${tmp_dir}/docker-compose.e2e.yml"
archive_file="${tmp_dir}/backup-${run_id}.dump"
snapshot_file="${tmp_dir}/backup-${run_id}.snapshot.tsv"
log_file="${tmp_dir}/e2e-output.log"
: >"${log_file}"

passed=0
failed=0
db_container=""

docker_exec() {
  MSYS2_ARG_CONV_EXCL='*' docker exec "$@"
}

cleanup() {
  local exit_code="$?"
  docker compose --project-name "${project_name}" --file "${compose_file}" \
    down -v --remove-orphans >/dev/null 2>&1 || true
  rm -rf -- "${tmp_dir}"
  exit "${exit_code}"
}
trap cleanup EXIT

pass() {
  printf 'PASS %s\n' "$1"
  passed=$((passed + 1))
}

fail_check() {
  printf 'FAIL %s: %s\n' "$1" "${2:-falha inesperada}" >&2
  failed=$((failed + 1))
}

run_expect_success() {
  local name="$1"
  local output
  shift
  if output="$("$@" 2>&1)"; then
    printf '%s\n' "${output}" >>"${log_file}"
    pass "${name}"
  else
    printf '%s\n' "${output}" >>"${log_file}"
    fail_check "${name}" "${output}"
    return 1
  fi
}

run_expect_failure() {
  local name="$1"
  local expected_substring="$2"
  local output
  shift 2
  if output="$("$@" 2>&1)"; then
    printf '%s\n' "${output}" >>"${log_file}"
    fail_check "${name}" "sucesso inesperado"
    return 1
  fi
  printf '%s\n' "${output}" >>"${log_file}"
  if [[ -n "${expected_substring}" ]] && ! grep -Fq "${expected_substring}" <<<"${output}"; then
    fail_check "${name}" "falhou sem a mensagem esperada (${expected_substring}): ${output}"
    return 1
  fi
  pass "${name}"
}

psql_exec() {
  local database="$1"
  shift
  docker_exec -i "${db_container}" psql -X -q -v ON_ERROR_STOP=1 \
    -U "${HOMOLOGATION_DB_USER}" -d "${database}" "$@"
}

psql_scalar() {
  local database="$1"
  local sql="$2"
  docker_exec -i "${db_container}" psql -X -q -A -t -v ON_ERROR_STOP=1 \
    -U "${HOMOLOGATION_DB_USER}" -d "${database}" -c "${sql}" | tr -d '\r\n'
}

export COMPOSE_PROJECT_NAME="${project_name}"
export HOMOLOGATION_COMPOSE_FILE="${compose_file}"
export HOMOLOGATION_DB_NAME="${source_db}"
export HOMOLOGATION_DB_USER="postgres"

db_password="e2e-isolated-pass-${run_id}-$$"
cat >"${compose_file}" <<EOF
name: ${project_name}

services:
  database:
    image: postgres:16-alpine
    environment:
      POSTGRES_DB: ${source_db}
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: ${db_password}
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres -d ${source_db}"]
      interval: 2s
      timeout: 5s
      retries: 30
      start_period: 2s
EOF

printf '[e2e] 1. Inicializando PostgreSQL 16 exclusivo (%s)...\n' "${project_name}"
run_expect_success 'PostgreSQL exclusivo inicializado' \
  docker compose --project-name "${project_name}" --file "${compose_file}" up -d --wait

db_container="$(docker compose --project-name "${project_name}" --file "${compose_file}" ps --quiet database | tr -d '\r\n')"
[[ -n "${db_container}" ]] || { fail_check 'localizar container database' 'container vazio'; exit 1; }

printf '[e2e] 2. Aplicando migrations Flyway (V1..V18)...\n'
migration_count=0
while IFS= read -r migration_file; do
  migration_name="$(basename "${migration_file}")"
  if ! psql_exec "${source_db}" -f - <"${migration_file}" >/dev/null 2>&1; then
    fail_check "aplicar migration ${migration_name}" "erro SQL na migration"
    exit 1
  fi
  migration_count=$((migration_count + 1))
done < <(find "${MIGRATIONS_DIR}" -maxdepth 1 -type f -name 'V*__*.sql' | sort -V)

[[ "${migration_count}" -ge 18 ]] \
  && pass "migrations aplicadas em ordem (${migration_count} arquivos)" \
  || { fail_check 'contagem de migrations' "esperado >= 18, aplicado ${migration_count}"; exit 1; }

printf '[e2e] 3. Inserindo usuarios institucionais, marcador e dados reais de negocio...\n'
psql_exec "${source_db}" \
  -v "run_id=${run_id}" \
  -v "admin_email=${admin_email}" \
  -v "olericultura_email=${olericultura_email}" \
  -v "fruticultura_email=${fruticultura_email}" \
  -v "aluno_email=${aluno_email}" <<'SQL'
INSERT INTO usuarios (id, nome, email, senha, role, email_verificado, confirmacao_novo_email_pendente, ativo, versao_sessao, uep)
VALUES
  (md5('e2e-admin-' || :'run_id')::uuid, 'Admin E2E', :'admin_email', '!e2e-disabled!', 'ADMIN', TRUE, FALSE, TRUE, 0, NULL),
  (md5('e2e-prof-ol-' || :'run_id')::uuid, 'Prof Olericultura E2E', :'olericultura_email', '!e2e-disabled!', 'PROFESSOR', TRUE, FALSE, TRUE, 0, 'olericultura'),
  (md5('e2e-prof-fr-' || :'run_id')::uuid, 'Prof Fruticultura E2E', :'fruticultura_email', '!e2e-disabled!', 'PROFESSOR', TRUE, FALSE, TRUE, 0, 'fruticultura'),
  (md5('e2e-aluno-' || :'run_id')::uuid, 'Aluno E2E', :'aluno_email', '!e2e-disabled!', 'ALUNO', TRUE, FALSE, TRUE, 0, NULL);

INSERT INTO equipamentos_pomar (
  id, nome, categoria, quantidade_total, quantidade_disponivel, unidade, estado, localizacao, uep, atualizado_por
)
SELECT
  md5('e2e-equip-' || :'run_id')::uuid,
  'Tesoura de poda E2E',
  'FERRAMENTA',
  5,
  4,
  'unidade',
  'BOM',
  'Galpao Fruticultura E2E',
  'fruticultura',
  u.id
FROM usuarios u
WHERE u.email = :'fruticultura_email';
SQL
pass 'usuarios de teste e equipamento de fruticultura inseridos'

run_expect_success 'seed-marker na origem' \
  bash "${INTEGRITY_SCRIPT}" seed-marker "${source_db}" "${marker}"

run_expect_success 'seed-fixture (Olericultura, Fruticultura e Turmas)' \
  bash "${INTEGRITY_SCRIPT}" seed-fixture "${source_db}" "${run_id}" \
  "${olericultura_email}" "${fruticultura_email}" "${aluno_email}"

printf '[e2e] 4-5. Registrando contagens/fingerprints e executando backup...\n'
run_expect_success 'backup custom e snapshot da origem' \
  bash "${INTEGRITY_SCRIPT}" backup "${source_db}" "${archive_file}" "${snapshot_file}" "${marker}"

run_expect_failure 'backup existente nunca e sobrescrito' \
  'já existe' \
  bash "${INTEGRITY_SCRIPT}" backup "${source_db}" "${archive_file}" "${snapshot_file}" "${marker}"

printf '[e2e] 6. Validando archive gerado e rejeicoes negativas...\n'
run_expect_success 'validate-archive confirma archive custom valido' \
  bash "${INTEGRITY_SCRIPT}" validate-archive "${archive_file}"

: >"${tmp_dir}/empty.dump"
run_expect_failure 'validate-archive rejeita arquivo vazio' \
  'ausente ou vazio' \
  bash "${INTEGRITY_SCRIPT}" validate-archive "${tmp_dir}/empty.dump"

printf 'not-a-valid-pg-custom-archive\n' >"${tmp_dir}/corrupt.dump"
run_expect_failure 'validate-archive rejeita arquivo corrompido' \
  'archive PostgreSQL custom válido' \
  bash "${INTEGRITY_SCRIPT}" validate-archive "${tmp_dir}/corrupt.dump"

printf '[e2e] 7-9. Restaurando em banco isolado e comparando dados e relacionamentos...\n'
run_expect_success 'restore-verify cria banco novo e valida equivalencia total' \
  bash "${INTEGRITY_SCRIPT}" restore-verify "${source_db}" "${validation_db}" \
  "${archive_file}" "${snapshot_file}" "${marker}"

run_expect_failure 'restore-verify recusa sobrescrever banco de destino existente' \
  'já existe' \
  bash "${INTEGRITY_SCRIPT}" restore-verify "${source_db}" "${validation_db}" \
  "${archive_file}" "${snapshot_file}" "${marker}"

run_expect_failure 'restore-verify recusa banco de destino fora do padrao' \
  'inválido' \
  bash "${INTEGRITY_SCRIPT}" restore-verify "${source_db}" "production_db" \
  "${archive_file}" "${snapshot_file}" "${marker}"

run_expect_success 'compare confirma equivalencia posterior no banco restaurado' \
  bash "${INTEGRITY_SCRIPT}" compare "${validation_db}" "${snapshot_file}" "${marker}"

# Verifica explicitamente relacionamentos reais nas 3 areas de negocio no banco restaurado.
restored_links="$(psql_scalar "${validation_db}" "
  SELECT (
    (SELECT count(*) FROM fichas_campo f
       JOIN canteiros c ON c.id = f.canteiro_id
       JOIN usuarios u ON u.id = f.updated_by
      WHERE c.id = 'homologation-restore-ol-${run_id}' AND c.uep = 'olericultura')
    + (SELECT count(*) FROM canteiro_responsaveis cr
         JOIN canteiros c ON c.id = cr.canteiro_id
         JOIN usuarios u ON u.id = cr.usuario_id
        WHERE c.id = 'homologation-restore-ol-${run_id}')
    + (SELECT count(*) FROM manejos_pomar m
         JOIN quadras_pomar q ON q.id = m.quadra_id
         JOIN plantas_pomar p ON p.id = m.planta_id
         JOIN usuarios u ON u.id = m.responsavel_id
        WHERE q.id = 'homologation-restore-fr-${run_id}' AND q.uep = 'fruticultura')
    + (SELECT count(*) FROM equipamentos_pomar e
         JOIN usuarios u ON u.id = e.atualizado_por
        WHERE e.id = md5('e2e-equip-${run_id}')::uuid AND e.uep = 'fruticultura')
    + (SELECT count(*) FROM turma_alunos ta
         JOIN turmas t ON t.id = ta.turma_id
         JOIN usuarios prof ON prof.id = t.professor_id
         JOIN usuarios al ON al.id = ta.aluno_id
        WHERE t.id IN (md5('restore-fixture-turma-ol-${run_id}')::uuid,
                       md5('restore-fixture-turma-fr-${run_id}')::uuid))
  )::text
")"
[[ "${restored_links}" == "6" ]] \
  && pass 'relacionamentos reais de Olericultura, Fruticultura, Equipamentos e Turmas preservados no destino' \
  || { fail_check 'relacionamentos reais no destino' "esperado 6 vinculos validados, obtido ${restored_links}"; exit 1; }

printf '[e2e] 10-11. Executando alteracoes controladas e confirmando deteccao de divergencia...\n'
run_expect_success 'restore-verify cria segundo banco descartavel (_tamper)' \
  bash "${INTEGRITY_SCRIPT}" restore-verify "${source_db}" "${tamper_db}" \
  "${archive_file}" "${snapshot_file}" "${marker}"

# Caso A: marcador presente, mas dado de negocio alterado (Olericultura / fichas_campo)
psql_exec "${tamper_db}" -c \
  "UPDATE public.fichas_campo SET observacoes = COALESCE(observacoes, '') || ' [e2e-divergence]' WHERE canteiro_id = 'homologation-restore-ol-${run_id}';"
run_expect_failure 'divergencia de dado com marcador presente e detectada em fichas_campo' \
  'table:fichas_campo' \
  bash "${INTEGRITY_SCRIPT}" compare "${tamper_db}" "${snapshot_file}" "${marker}"

# Caso B: contagem divergente (remocao de registro em manejos_pomar)
psql_exec "${tamper_db}" -c \
  "DELETE FROM public.manejos_pomar WHERE id = md5('restore-fixture-manejo-${run_id}')::uuid;"
run_expect_failure 'contagem divergente e detectada em manejos_pomar' \
  'table:manejos_pomar' \
  bash "${INTEGRITY_SCRIPT}" compare "${tamper_db}" "${snapshot_file}" "${marker}"

# Caso C: relacionamento removido (remocao de matricula em turma_alunos + drop FK)
psql_exec "${tamper_db}" -c \
  "DELETE FROM public.turma_alunos WHERE turma_id = md5('restore-fixture-turma-ol-${run_id}')::uuid;"
psql_exec "${tamper_db}" -c \
  "ALTER TABLE public.turma_alunos DROP CONSTRAINT turma_alunos_turma_id_fkey;"
run_expect_failure 'remocao de relacionamento e FK e detectada em turma_alunos e foreign-keys:public' \
  'foreign-keys:public' \
  bash "${INTEGRITY_SCRIPT}" compare "${tamper_db}" "${snapshot_file}" "${marker}"

# Verifica ausencia de exposicao de dados pessoais (e-mails) nos logs emitidos pelos scripts.
if grep -Fq "${olericultura_email}" "${log_file}" \
    || grep -Fq "${fruticultura_email}" "${log_file}" \
    || grep -Fq "${aluno_email}" "${log_file}" \
    || grep -Fq "${admin_email}" "${log_file}"; then
  fail_check 'ausencia de PII nos logs' 'e-mail pessoal encontrado na saida dos scripts'
  exit 1
fi
pass 'nenhum e-mail ou dado pessoal exposto nos logs'

printf '\n[e2e] Resumo do snapshot da origem (sem PII):\n'
grep -E '^(table:|sequences:|foreign-keys:)' "${snapshot_file}" | sed 's/^/  /'

printf '\nResultado E2E: %d aprovados, %d falhas.\n' "${passed}" "${failed}"
(( failed == 0 ))
