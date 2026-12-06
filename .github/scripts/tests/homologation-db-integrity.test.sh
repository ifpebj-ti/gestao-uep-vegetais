#!/usr/bin/env bash
set -euo pipefail

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# shellcheck source=../homologation-db-integrity.sh
source "${script_dir}/homologation-db-integrity.sh"

tmp_dir="$(mktemp -d)"
trap 'rm -rf -- "${tmp_dir}"' EXIT
export HOMOLOGATION_COMPOSE_FILE="${tmp_dir}/mock-compose.yml"
export COMPOSE_PROJECT_NAME='gestao-uep-homologation-integrity-test'
export HOMOLOGATION_DB_NAME='gestao_uep_homologation'
export HOMOLOGATION_DB_USER='postgres'
export MOCK_SCENARIO='valid'

passed=0
failed=0
valid_marker='homologation-123456'
source_db='gestao_uep_homologation'
target_db='gestao_uep_homologation_restore_validation_123456'
archive_file="${tmp_dir}/valid.dump"
snapshot_file="${tmp_dir}/source.snapshot"

mock_psql() {
  local database='' sql='' previous='' argument
  for argument in "$@"; do
    if [[ "${previous}" == '-d' ]]; then database="${argument}"; fi
    if [[ "${previous}" == '-c' ]]; then sql="${argument}"; fi
    previous="${argument}"
  done
  if [[ "${MOCK_SCENARIO}" == "target_unavailable" && "${database}" == "${target_db}" \
      && "${sql}" == *"current_database()"* ]]; then
    return 1
  fi
  if [[ "${MOCK_SCENARIO}" == "source_unavailable" && "${sql}" == *"current_database()"* ]]; then
    return 1
  fi
  if [[ "${sql}" == *"current_database()"* ]]; then
    if [[ "${MOCK_SCENARIO}" == "wrong_source" && "${database}" == "${source_db}" ]]; then
      printf 'unexpected_database\tprimary\n'
    else
      printf '%s\tprimary\n' "${database}"
    fi
    return 0
  fi
  if [[ "${sql}" == *"FROM pg_database"* ]]; then
    [[ "${MOCK_SCENARIO}" != "destination_exists" ]] || { printf '1\n'; return 0; }
    printf '0\n'
    return 0
  fi
  if [[ "${sql}" == *"homologation_restore_markers"* && "${sql}" != *" AS t"* ]]; then
    if [[ "${MOCK_SCENARIO}" == "marker_missing" && "${database}" != "${source_db}" ]] \
        || [[ "${MOCK_SCENARIO}" == "source_marker_missing" && "${database}" == "${source_db}" ]]; then
      printf '0\n'
    else
      printf '1\n'
    fi
    return 0
  fi
  if [[ "${MOCK_SCENARIO}" == "compare_connection_error" && "${database}" == "${target_db}" \
      && "${sql}" == *"FROM public.usuarios AS t"* ]]; then
    return 1
  fi
  if [[ "${sql}" == *"FROM pg_sequences"* ]]; then
    printf '0\t11111111111111111111111111111111\n'
    return 0
  fi
  if [[ "${sql}" == *"FROM (SELECT c.conname"* ]]; then
    if [[ "${MOCK_SCENARIO}" == "fk_mismatch" && "${database}" != "${source_db}" ]]; then
      printf '19\t99999999999999999999999999999999\n'
    else
      printf '20\t22222222222222222222222222222222\n'
    fi
    return 0
  fi
  if [[ "${sql}" == *"NOT c.convalidated"* ]]; then
    if [[ "${MOCK_SCENARIO}" == "unvalidated_constraint" && "${database}" != "${source_db}" ]]; then
      printf '1\n'
    else
      printf '0\n'
    fi
    return 0
  fi
  if [[ "${sql}" == *" AS t" && "${sql}" == *"FROM public."* ]]; then
    local table=''
    table="${sql#*FROM public.}"
    table="${table%% AS t*}"
    if [[ "${table}" == "homologation_restore_markers" ]]; then
      printf '1\t33333333333333333333333333333333\n'
    elif [[ "${MOCK_SCENARIO}" == "count_mismatch" && "${database}" != "${source_db}" && "${table}" == "canteiros" ]]; then
      printf '1\t44444444444444444444444444444444\n'
    elif [[ "${MOCK_SCENARIO}" == "fingerprint_mismatch" && "${database}" != "${source_db}" && "${table}" == "usuarios" ]]; then
      printf '0\t55555555555555555555555555555555\n'
    else
      printf '0\t11111111111111111111111111111111\n'
    fi
    return 0
  fi
  if [[ "${sql}" == *"SELECT count(*) FROM public."* ]]; then
    if [[ "${MOCK_SCENARIO}" == "orphan_relationship" && "${sql}" == *"canteiro_responsaveis r LEFT JOIN"* ]]; then
      printf '1\n'
    elif [[ "${MOCK_SCENARIO}" == "orphan_email_token" && "${sql}" == *"email_verification_tokens t LEFT JOIN"* ]]; then
      printf '1\n'
    elif [[ "${MOCK_SCENARIO}" == "orphan_quadra_atualizado_por" && "${sql}" == *"quadras_pomar q LEFT JOIN"* ]]; then
      printf '1\n'
    elif [[ "${MOCK_SCENARIO}" == "invalid_equipamento_uep" && "${sql}" == *"equipamentos_pomar WHERE uep"* ]]; then
      printf '1\n'
    else
      printf '0\n'
    fi
    return 0
  fi
  printf 'unhandled mock SQL: %s\n' "${sql}" >&2
  return 90
}

docker() {
  local arguments="$*"
  case "${1:-}" in
    compose)
      if [[ "${arguments}" == *"ps --quiet database"* ]]; then
        [[ "${MOCK_SCENARIO}" != "missing_database_container" ]] || return 1
        printf '%s\n' 'mock-database-container'
        return 0
      fi
      if [[ "${arguments}" == *"exec -T database psql"* ]]; then
        mock_psql "$@"
      fi
      return 0
      ;;
    inspect)
      if [[ "$*" == *"com.docker.compose.project"* ]]; then
        [[ "${MOCK_SCENARIO}" != "wrong_project_label" ]] || { printf 'another-project\n'; return 0; }
        printf '%s\n' "${COMPOSE_PROJECT_NAME}"
      elif [[ "$*" == *"com.docker.compose.service"* ]]; then
        printf '%s\n' database
      else
        return 91
      fi
      ;;
    cp)
      local source_path="${2:-}" destination_path="${3:-}"
      if [[ "${source_path}" == mock-database-container:* ]]; then
        if [[ "${MOCK_SCENARIO}" == "corrupt_dump" ]]; then
          printf 'not-a-postgres-archive\n' >"${destination_path}"
        elif [[ "${MOCK_SCENARIO}" == "empty_dump" ]]; then
          : >"${destination_path}"
        else
          printf 'MOCK_CUSTOM_ARCHIVE\n' >"${destination_path}"
        fi
      elif [[ "${destination_path}" == mock-database-container:* ]]; then
        [[ "${MOCK_SCENARIO}" == "corrupt_dump" || "$(cat "${source_path}")" == *"MOCK_CUSTOM_ARCHIVE"* ]] || return 1
      else
        return 94
      fi
      ;;
    exec)
      local executable="${4:-}"
      case "${executable}" in
        mktemp)
          if [[ "${6:-}" == *"homologation-backup."* ]]; then
            printf '%s\n' '/tmp/homologation-backup.ABC123'
          else
            printf '%s\n' '/tmp/homologation-restore.DEF456'
          fi
          ;;
        test)
          [[ "${MOCK_SCENARIO}" != "empty_dump" ]]
          ;;
        rm|rmdir) return 0 ;;
        psql) mock_psql "$@" ;;
        pg_dump)
          [[ "${MOCK_SCENARIO}" != "pg_dump_error" ]] || return 1
          return 0
          ;;
        pg_restore)
          if [[ "${5:-}" == "--list" ]]; then
            [[ "${MOCK_SCENARIO}" != "corrupt_dump" ]] || return 1
            printf '1; 1259 16384 TABLE public usuarios postgres\n'
            return 0
          fi
          [[ "${MOCK_SCENARIO}" != "restore_sql_error" ]] || return 1
          return 0
          ;;
        createdb)
          [[ "${MOCK_SCENARIO}" != "create_database_error" ]]
          ;;
        *)
          printf 'unhandled docker exec: %s\n' "$*" >&2
          return 92
          ;;
      esac
      ;;
    *)
      printf 'unhandled docker command: %s\n' "$*" >&2
      return 93
      ;;
  esac
}

assert_success() {
  local name="$1"
  local output
  shift
  if output="$("$@" 2>&1)"; then
    printf 'PASS %s\n' "${name}"
    passed=$((passed + 1))
  else
    printf 'FAIL %s: %s\n' "${name}" "${output}" >&2
    failed=$((failed + 1))
  fi
}

assert_failure() {
  local name="$1"
  shift
  if "$@" >/dev/null 2>&1; then
    printf 'FAIL %s (unexpected success)\n' "${name}" >&2
    failed=$((failed + 1))
  else
    printf 'PASS %s\n' "${name}"
    passed=$((passed + 1))
  fi
}

fresh_output_paths() {
  archive_file="${tmp_dir}/backup-$1.dump"
  snapshot_file="${tmp_dir}/backup-$1.snapshot"
}

MOCK_SCENARIO='valid'
fresh_output_paths valid
assert_success 'backup custom válido' backup_database "$source_db" "$archive_file" "$snapshot_file" "$valid_marker"
assert_success 'restore completo e fingerprints equivalentes' restore_and_verify \
  "$source_db" "$target_db" "$archive_file" "$snapshot_file" "$valid_marker"

MOCK_SCENARIO='empty_dump'
fresh_output_paths empty
assert_failure 'backup vazio rejeitado' backup_database "$source_db" "$archive_file" "$snapshot_file" "$valid_marker"

MOCK_SCENARIO='corrupt_dump'
fresh_output_paths corrupt
assert_failure 'archive corrompido rejeitado por pg_restore --list' backup_database "$source_db" "$archive_file" "$snapshot_file" "$valid_marker"

MOCK_SCENARIO='pg_dump_error'
fresh_output_paths pgdump-error
assert_failure 'erro no pg_dump interrompe backup' backup_database "$source_db" "$archive_file" "$snapshot_file" "$valid_marker"

MOCK_SCENARIO='source_unavailable'
fresh_output_paths unavailable
assert_failure 'banco de origem indisponível rejeitado' backup_database "$source_db" "$archive_file" "$snapshot_file" "$valid_marker"

MOCK_SCENARIO='wrong_source'
fresh_output_paths wrong-source
assert_failure 'database de origem diferente rejeitado' backup_database "$source_db" "$archive_file" "$snapshot_file" "$valid_marker"

MOCK_SCENARIO='valid'
fresh_output_paths restore
assert_success 'preparação de archive válido para casos de restore' backup_database "$source_db" "$archive_file" "$snapshot_file" "$valid_marker"
MOCK_SCENARIO='restore_sql_error'
assert_failure 'erro SQL no restore interrompe validação' restore_and_verify \
  "$source_db" "$target_db" "$archive_file" "$snapshot_file" "$valid_marker"

MOCK_SCENARIO='marker_missing'
assert_failure 'marcador ausente no destino rejeitado' restore_and_verify \
  "$source_db" "$target_db" "$archive_file" "$snapshot_file" "$valid_marker"

MOCK_SCENARIO='count_mismatch'
assert_failure 'contagem de registros divergente rejeitada' restore_and_verify \
  "$source_db" "$target_db" "$archive_file" "$snapshot_file" "$valid_marker"

MOCK_SCENARIO='fingerprint_mismatch'
assert_failure 'marcador presente e dados de negócio divergentes rejeitados' restore_and_verify \
  "$source_db" "$target_db" "$archive_file" "$snapshot_file" "$valid_marker"

MOCK_SCENARIO='orphan_relationship'
assert_failure 'relacionamento órfão rejeitado' restore_and_verify \
  "$source_db" "$target_db" "$archive_file" "$snapshot_file" "$valid_marker"

MOCK_SCENARIO='valid'
assert_failure 'destino igual à origem recusado' restore_and_verify \
  "$source_db" "$source_db" "$archive_file" "$snapshot_file" "$valid_marker"
assert_failure 'destino fora do padrão descartável recusado' restore_and_verify \
  "$source_db" 'production' "$archive_file" "$snapshot_file" "$valid_marker"

MOCK_SCENARIO='destination_exists'
assert_failure 'destino preexistente nunca é sobrescrito' restore_and_verify \
  "$source_db" "$target_db" "$archive_file" "$snapshot_file" "$valid_marker"

MOCK_SCENARIO='wrong_project_label'
assert_failure 'container de outro projeto Compose rejeitado' backup_database \
  "$source_db" "${tmp_dir}/wrong-project.dump" "${tmp_dir}/wrong-project.snapshot" "$valid_marker"

MOCK_SCENARIO='source_marker_missing'
assert_failure 'marcador de origem ausente rejeitado' backup_database \
  "$source_db" "${tmp_dir}/source-marker.dump" "${tmp_dir}/source-marker.snapshot" "$valid_marker"

printf 'preservar-backup-existente\n' >"${tmp_dir}/existing.dump"
MOCK_SCENARIO='valid'
assert_failure 'backup existente nunca é sobrescrito' backup_database \
  "$source_db" "${tmp_dir}/existing.dump" "${tmp_dir}/existing.snapshot" "$valid_marker"
assert_success 'conteúdo do backup existente permanece intacto' test \
  "$(cat "${tmp_dir}/existing.dump")" = 'preservar-backup-existente'

printf 'arquivo-corrompido\n' >"${tmp_dir}/corrupt-input.dump"
assert_failure 'archive corrompido fornecido ao restore é rejeitado' restore_and_verify \
  "$source_db" "$target_db" "${tmp_dir}/corrupt-input.dump" "$snapshot_file" "$valid_marker"

MOCK_SCENARIO='target_unavailable'
assert_failure 'falha de conexão durante validação do destino é rejeitada' restore_and_verify \
  "$source_db" "$target_db" "$archive_file" "$snapshot_file" "$valid_marker"

MOCK_SCENARIO='valid'
assert_success 'snapshot de dados equivale ao arquivo pré-restore' compare_snapshot "$target_db" "$snapshot_file"
MOCK_SCENARIO='fingerprint_mismatch'
assert_failure 'comparação posterior detecta alteração controlada' compare_snapshot "$target_db" "$snapshot_file"

# Cobertura adicional: validate-archive, sufixo _tamper do workflow, limite 63 bytes,
# integridade de FKs/constraints, órfãos adicionais e falha de conexão na comparação.
MOCK_SCENARIO='valid'
assert_success 'validate-archive aceita archive custom válido' main validate-archive "$archive_file"

: >"${tmp_dir}/empty-input.dump"
assert_failure 'validate-archive rejeita archive vazio' main validate-archive "${tmp_dir}/empty-input.dump"
assert_failure 'restore rejeita archive vazio' restore_and_verify \
  "$source_db" "$target_db" "${tmp_dir}/empty-input.dump" "$snapshot_file" "$valid_marker"

MOCK_SCENARIO='corrupt_dump'
assert_failure 'validate-archive rejeita archive corrompido via pg_restore --list' main validate-archive "$archive_file"
assert_failure 'restore rejeita archive corrompido via pg_restore --list' restore_and_verify \
  "$source_db" "$target_db" "$archive_file" "$snapshot_file" "$valid_marker"

MOCK_SCENARIO='valid'
tamper_db="${target_db}_tamper"
assert_success 'restore aceita banco de destino com sufixo _tamper do workflow' restore_and_verify \
  "$source_db" "$tamper_db" "$archive_file" "$snapshot_file" "$valid_marker"
assert_success 'compare aceita banco com sufixo _tamper do workflow' main compare \
  "$tamper_db" "$snapshot_file" "$valid_marker"

long_target_db="${source_db}_restore_validation_1234567890123456789012345"
assert_failure 'banco de destino acima de 63 bytes é recusado' restore_and_verify \
  "$source_db" "$long_target_db" "$archive_file" "$snapshot_file" "$valid_marker"

MOCK_SCENARIO='fk_mismatch'
assert_failure 'foreign key ausente no banco restaurado é rejeitada' restore_and_verify \
  "$source_db" "$target_db" "$archive_file" "$snapshot_file" "$valid_marker"

MOCK_SCENARIO='unvalidated_constraint'
assert_failure 'constraint não validada no banco restaurado é rejeitada' restore_and_verify \
  "$source_db" "$target_db" "$archive_file" "$snapshot_file" "$valid_marker"

MOCK_SCENARIO='orphan_email_token'
assert_failure 'órfão em email_verification_tokens é rejeitado' restore_and_verify \
  "$source_db" "$target_db" "$archive_file" "$snapshot_file" "$valid_marker"

MOCK_SCENARIO='orphan_quadra_atualizado_por'
assert_failure 'órfão em quadras_pomar.atualizado_por é rejeitado' restore_and_verify \
  "$source_db" "$target_db" "$archive_file" "$snapshot_file" "$valid_marker"

MOCK_SCENARIO='invalid_equipamento_uep'
assert_failure 'UEP inválida em equipamentos_pomar é rejeitada' restore_and_verify \
  "$source_db" "$target_db" "$archive_file" "$snapshot_file" "$valid_marker"

MOCK_SCENARIO='compare_connection_error'
assert_failure 'falha de conexão durante comparação do snapshot é rejeitada' restore_and_verify \
  "$source_db" "$target_db" "$archive_file" "$snapshot_file" "$valid_marker"

MOCK_SCENARIO='valid'
assert_failure 'compare rejeita snapshot ausente' main compare "$target_db" "${tmp_dir}/missing.snapshot" "$valid_marker"

MOCK_SCENARIO='fingerprint_mismatch'
mismatch_output="$(compare_snapshot "$target_db" "$snapshot_file" 2>&1 || true)"
assert_success 'mensagem de divergência aponta item estrutural sem dados pessoais' test \
  -n "$(printf '%s' "${mismatch_output}" | grep -F 'table:usuarios')"

printf '\nResultado: %d aprovados, %d falhas.\n' "${passed}" "${failed}"
(( failed == 0 ))
