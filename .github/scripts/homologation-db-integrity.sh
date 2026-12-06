#!/usr/bin/env bash
set -euo pipefail
umask 077

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPOSITORY_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
COMPOSE_FILE="${HOMOLOGATION_COMPOSE_FILE:-${REPOSITORY_ROOT}/docker-compose.homologation.yml}"
TABLES=(
  usuarios
  email_verification_tokens
  convites_professor
  canteiros
  canteiro_responsaveis
  fichas_campo
  historico_fichas_campo
  historico_fichas_campo_alteracoes
  modelos_cultivo
  quadras_pomar
  quadra_pomar_culturas
  plantas_pomar
  quadra_pomar_responsaveis
  manejos_pomar
  equipamentos_pomar
  turmas
  turma_alunos
  homologation_restore_markers
)

fail() {
  echo "[homologation-db] ERRO: $*" >&2
  return 1
}

# Git Bash on Windows otherwise rewrites container paths such as /tmp/... into
# Windows host paths before passing them to docker.exe. On Linux this setting is
# inert; on MSYS it preserves the container-side arguments for exec/cp.
docker_exec() {
  MSYS2_ARG_CONV_EXCL='*' docker exec "$@"
}

docker_copy() {
  local src="$1"
  local dst="$2"
  if command -v cygpath >/dev/null 2>&1; then
    [[ "${src}" == *:* ]] || src="$(cygpath -m "${src}")"
    [[ "${dst}" == *:* ]] || dst="$(cygpath -m "${dst}")"
  fi
  MSYS2_ARG_CONV_EXCL='*' docker cp "${src}" "${dst}"
}

validate_identifier() {
  local name="$1"
  local value="$2"
  local pattern="$3"
  [[ "${value}" =~ ${pattern} ]] || { fail "${name} inválido; operação recusada."; return 1; }
}

validate_context() {
  validate_identifier "COMPOSE_PROJECT_NAME" "${COMPOSE_PROJECT_NAME:-}" '^gestao-uep-homologation-[a-z0-9-]+$' || return 1
  validate_identifier "HOMOLOGATION_DB_NAME" "${HOMOLOGATION_DB_NAME:-}" '^gestao_uep_homologation(_[a-z0-9_-]+)?$' || return 1
  (( ${#HOMOLOGATION_DB_NAME} <= 63 )) || { fail "HOMOLOGATION_DB_NAME excede o limite de 63 bytes do PostgreSQL."; return 1; }
  [[ "${HOMOLOGATION_DB_USER:-}" == "postgres" ]] || { fail "HOMOLOGATION_DB_USER deve ser postgres no banco descartável."; return 1; }

  local container project_label service_label
  if ! container="$(docker compose --project-name "${COMPOSE_PROJECT_NAME}" --file "${COMPOSE_FILE}" ps --quiet database 2>/dev/null)"; then
    fail "Não foi possível localizar o serviço database do projeto Compose de homologação."
    return 1
  fi
  [[ -n "${container}" && "${container}" != *$'\n'* ]] || {
    fail "O projeto precisa ter exatamente um container database ativo."
    return 1
  }
  if ! project_label="$(docker inspect --format '{{ index .Config.Labels "com.docker.compose.project" }}' "${container}" 2>/dev/null)"; then
    fail "Não foi possível confirmar o projeto Compose do container database."
    return 1
  fi
  if ! service_label="$(docker inspect --format '{{ index .Config.Labels "com.docker.compose.service" }}' "${container}" 2>/dev/null)"; then
    fail "Não foi possível confirmar o serviço Compose do container database."
    return 1
  fi
  [[ "${project_label}" == "${COMPOSE_PROJECT_NAME}" && "${service_label}" == "database" ]] || {
    fail "O container PostgreSQL não pertence ao projeto de homologação esperado."
    return 1
  }
  DATABASE_CONTAINER="${container}"
}

psql_value() {
  local database="$1"
  local sql="$2"
  local output
  if ! output="$(docker_exec -i "${DATABASE_CONTAINER}" psql -X -q -A -t -F $'\t' \
      -v ON_ERROR_STOP=1 -U "${HOMOLOGATION_DB_USER}" -d "${database}" -c "${sql}" 2>/dev/null)"; then
    fail "Falha de conexão ou consulta PostgreSQL no banco descartável."
    return 1
  fi
  printf '%s' "${output}"
}

assert_database_identity() {
  local database="$1"
  local identity current_database role_state
  identity="$(psql_value "${database}" \
    "SELECT current_database(), CASE WHEN pg_is_in_recovery() THEN 'replica' ELSE 'primary' END")" || return 1
  IFS=$'\t' read -r current_database role_state <<<"${identity}"
  [[ "${current_database}" == "${database}" && "${role_state}" == "primary" ]] || {
    fail "A conexão não aponta para o banco primário explicitamente solicitado."
    return 1
  }
}

assert_snapshot_value() {
  local label="$1"
  local value="$2"
  local record_count fingerprint
  IFS=$'\t' read -r record_count fingerprint <<<"${value}"
  [[ "${record_count}" =~ ^[0-9]+$ && "${fingerprint}" =~ ^[0-9a-f]{32}$ ]] || {
    fail "A consulta de integridade ${label} retornou resultado vazio ou malformado."
    return 1
  }
  printf '%s\t%s\t%s\n' "${label}" "${record_count}" "${fingerprint}"
}

snapshot_database() {
  local database="$1"
  local output_file="$2"
  local table sql result

  assert_database_identity "${database}" || return 1
  : >"${output_file}"

  for table in "${TABLES[@]}"; do
    sql="SELECT count(*)::text, COALESCE(md5(string_agg(md5(to_jsonb(t)::text), '' ORDER BY to_jsonb(t)::text COLLATE \"C\")), md5('')) FROM public.${table} AS t"
    result="$(psql_value "${database}" "${sql}")" || return 1
    assert_snapshot_value "table:${table}" "${result}" >>"${output_file}" || return 1
  done

  sql="SELECT count(*)::text, COALESCE(md5(string_agg(md5(to_jsonb(s)::text), '' ORDER BY s.sequencename COLLATE \"C\")), md5('')) FROM pg_sequences AS s WHERE s.schemaname = 'public'"
  result="$(psql_value "${database}" "${sql}")" || return 1
  assert_snapshot_value "sequences:public" "${result}" >>"${output_file}" || return 1

  sql="SELECT count(*)::text, COALESCE(md5(string_agg(md5(to_jsonb(f)::text), '' ORDER BY f.source_table COLLATE \"C\", f.conname COLLATE \"C\")), md5('')) FROM (SELECT c.conname, c.conrelid::regclass::text AS source_table, c.confrelid::regclass::text AS target_table, c.convalidated, pg_get_constraintdef(c.oid) AS definition FROM pg_constraint c JOIN pg_namespace n ON n.oid = c.connamespace WHERE c.contype = 'f' AND n.nspname = 'public') AS f"
  result="$(psql_value "${database}" "${sql}")" || return 1
  assert_snapshot_value "foreign-keys:public" "${result}" >>"${output_file}" || return 1

  assert_no_orphans "${database}" "constraints.not_validated" \
    "SELECT count(*) FROM pg_constraint c JOIN pg_namespace n ON n.oid = c.connamespace WHERE n.nspname = 'public' AND NOT c.convalidated" "${output_file}" || return 1

  assert_no_orphans "${database}" "email_verification_tokens.usuario" \
    "SELECT count(*) FROM public.email_verification_tokens t LEFT JOIN public.usuarios u ON u.id = t.usuario_id WHERE u.id IS NULL" "${output_file}" || return 1
  assert_no_orphans "${database}" "canteiro_responsaveis.canteiro" \
    "SELECT count(*) FROM public.canteiro_responsaveis r LEFT JOIN public.canteiros c ON c.id = r.canteiro_id WHERE c.id IS NULL" "${output_file}" || return 1
  assert_no_orphans "${database}" "canteiro_responsaveis.usuario" \
    "SELECT count(*) FROM public.canteiro_responsaveis r LEFT JOIN public.usuarios u ON u.id = r.usuario_id WHERE u.id IS NULL" "${output_file}" || return 1
  assert_no_orphans "${database}" "fichas_campo.canteiro" \
    "SELECT count(*) FROM public.fichas_campo f LEFT JOIN public.canteiros c ON c.id = f.canteiro_id WHERE c.id IS NULL" "${output_file}" || return 1
  assert_no_orphans "${database}" "fichas_campo.updated_by" \
    "SELECT count(*) FROM public.fichas_campo f LEFT JOIN public.usuarios u ON u.id = f.updated_by WHERE f.updated_by IS NOT NULL AND u.id IS NULL" "${output_file}" || return 1
  assert_no_orphans "${database}" "fichas_campo.modelo_cultivo" \
    "SELECT count(*) FROM public.fichas_campo f LEFT JOIN public.modelos_cultivo m ON m.id = f.modelo_cultivo_id WHERE f.modelo_cultivo_id IS NOT NULL AND m.id IS NULL" "${output_file}" || return 1
  assert_no_orphans "${database}" "historico_fichas_campo" \
    "SELECT count(*) FROM public.historico_fichas_campo h LEFT JOIN public.canteiros c ON c.id = h.canteiro_id LEFT JOIN public.usuarios u ON u.id = h.usuario_id WHERE c.id IS NULL OR (h.usuario_id IS NOT NULL AND u.id IS NULL)" "${output_file}" || return 1
  assert_no_orphans "${database}" "historico_fichas_campo_alteracoes" \
    "SELECT count(*) FROM public.historico_fichas_campo_alteracoes a LEFT JOIN public.historico_fichas_campo h ON h.id = a.evento_id WHERE h.id IS NULL" "${output_file}" || return 1
  assert_no_orphans "${database}" "convites_professor.usuario" \
    "SELECT count(*) FROM public.convites_professor c LEFT JOIN public.usuarios u ON u.id = c.usuario_id WHERE u.id IS NULL" "${output_file}" || return 1
  assert_no_orphans "${database}" "modelos_cultivo.updated_by" \
    "SELECT count(*) FROM public.modelos_cultivo m LEFT JOIN public.usuarios u ON u.id = m.atualizado_por WHERE m.atualizado_por IS NOT NULL AND u.id IS NULL" "${output_file}" || return 1
  assert_no_orphans "${database}" "quadras_pomar.atualizado_por" \
    "SELECT count(*) FROM public.quadras_pomar q LEFT JOIN public.usuarios u ON u.id = q.atualizado_por WHERE q.atualizado_por IS NOT NULL AND u.id IS NULL" "${output_file}" || return 1
  assert_no_orphans "${database}" "quadra_pomar_culturas.quadra" \
    "SELECT count(*) FROM public.quadra_pomar_culturas c LEFT JOIN public.quadras_pomar q ON q.id = c.quadra_id WHERE q.id IS NULL" "${output_file}" || return 1
  assert_no_orphans "${database}" "plantas_pomar.quadra" \
    "SELECT count(*) FROM public.plantas_pomar p LEFT JOIN public.quadras_pomar q ON q.id = p.quadra_id WHERE q.id IS NULL" "${output_file}" || return 1
  assert_no_orphans "${database}" "quadra_pomar_responsaveis" \
    "SELECT count(*) FROM public.quadra_pomar_responsaveis r LEFT JOIN public.quadras_pomar q ON q.id = r.quadra_id LEFT JOIN public.usuarios u ON u.id = r.usuario_id WHERE q.id IS NULL OR u.id IS NULL" "${output_file}" || return 1
  assert_no_orphans "${database}" "manejos_pomar" \
    "SELECT count(*) FROM public.manejos_pomar m LEFT JOIN public.quadras_pomar q ON q.id = m.quadra_id LEFT JOIN public.plantas_pomar p ON p.id = m.planta_id LEFT JOIN public.usuarios u ON u.id = m.responsavel_id WHERE q.id IS NULL OR (m.planta_id IS NOT NULL AND p.id IS NULL) OR u.id IS NULL" "${output_file}" || return 1
  assert_no_orphans "${database}" "equipamentos_pomar.updated_by" \
    "SELECT count(*) FROM public.equipamentos_pomar e LEFT JOIN public.usuarios u ON u.id = e.atualizado_por WHERE e.atualizado_por IS NOT NULL AND u.id IS NULL" "${output_file}" || return 1
  assert_no_orphans "${database}" "turmas.professor" \
    "SELECT count(*) FROM public.turmas t LEFT JOIN public.usuarios u ON u.id = t.professor_id WHERE u.id IS NULL" "${output_file}" || return 1
  assert_no_orphans "${database}" "turma_alunos" \
    "SELECT count(*) FROM public.turma_alunos a LEFT JOIN public.turmas t ON t.id = a.turma_id LEFT JOIN public.usuarios u ON u.id = a.aluno_id WHERE t.id IS NULL OR u.id IS NULL" "${output_file}" || return 1

  assert_no_orphans "${database}" "usuarios.uep" \
    "SELECT count(*) FROM public.usuarios WHERE uep IS NOT NULL AND uep NOT IN ('olericultura', 'fruticultura')" "${output_file}" || return 1
  assert_no_orphans "${database}" "canteiros.uep" \
    "SELECT count(*) FROM public.canteiros WHERE uep NOT IN ('olericultura', 'fruticultura')" "${output_file}" || return 1
  assert_no_orphans "${database}" "modelos_cultivo.uep" \
    "SELECT count(*) FROM public.modelos_cultivo WHERE uep NOT IN ('olericultura', 'fruticultura')" "${output_file}" || return 1
  assert_no_orphans "${database}" "quadras_pomar.uep" \
    "SELECT count(*) FROM public.quadras_pomar WHERE uep <> 'fruticultura'" "${output_file}" || return 1
  assert_no_orphans "${database}" "equipamentos_pomar.uep" \
    "SELECT count(*) FROM public.equipamentos_pomar WHERE uep <> 'fruticultura'" "${output_file}" || return 1
  assert_no_orphans "${database}" "turmas.uep" \
    "SELECT count(*) FROM public.turmas WHERE uep NOT IN ('olericultura', 'fruticultura')" "${output_file}" || return 1
}

assert_no_orphans() {
  local database="$1"
  local label="$2"
  local sql="$3"
  local output_file="$4"
  local count
  count="$(psql_value "${database}" "${sql}")" || return 1
  [[ "${count}" =~ ^[0-9]+$ ]] || { fail "A validação de relacionamento ${label} retornou resultado inválido."; return 1; }
  [[ "${count}" == "0" ]] || { fail "Integridade referencial/UEP inválida em ${label}; nenhuma cópia foi aprovada."; return 1; }
  printf 'integrity:%s\t0\n' "${label}" >>"${output_file}"
}

validate_marker() {
  local database="$1"
  local marker="$2"
  local count
  validate_identifier "marcador" "${marker}" '^homologation-[0-9]+$' || return 1
  count="$(psql_value "${database}" "SELECT count(*) FROM public.homologation_restore_markers WHERE marker = '${marker}'")" || return 1
  [[ "${count}" == "1" ]] || { fail "Marcador de backup ausente ou duplicado no banco validado."; return 1; }
}

validate_custom_archive() {
  local archive_in_container="$1"
  local toc_file="$2"
  if ! docker_exec -i "${DATABASE_CONTAINER}" pg_restore --list "${archive_in_container}" >"${toc_file}" 2>/dev/null; then
    fail "O arquivo não é um archive PostgreSQL custom válido."
    return 1
  fi
  local entries
  entries="$(grep -Ec '^[0-9]+; [0-9]+ [0-9]+ ' "${toc_file}" || true)"
  [[ "${entries}" =~ ^[0-9]+$ && "${entries}" -gt 0 ]] || {
    fail "O índice do archive PostgreSQL não contém entradas restauráveis."
    return 1
  }
}

create_container_temp_directory() {
  local kind="$1"
  local path
  path="$(docker_exec -i "${DATABASE_CONTAINER}" mktemp -d "/tmp/homologation-${kind}.XXXXXX" 2>/dev/null)" || {
    fail "Não foi possível preparar arquivo temporário privado dentro do container PostgreSQL."
    return 1
  }
  path="${path//$'\r'/}"
  [[ "${path}" =~ ^/tmp/homologation-(backup|restore)\.[A-Za-z0-9]+$ ]] || {
    fail "O container PostgreSQL retornou um caminho temporário inválido."
    return 1
  }
  printf '%s\n' "${path}"
}

remove_container_temp_directory() {
  local path="$1"
  docker_exec -i "${DATABASE_CONTAINER}" rm -f -- \
    "${path}/homologation.dump" "${path}/homologation.restore.dump" >/dev/null 2>&1 \
    && docker_exec -i "${DATABASE_CONTAINER}" rmdir -- "${path}" >/dev/null 2>&1
}

backup_database() {
  local source_db="$1"
  local archive_file="$2"
  local snapshot_file="$3"
  local marker="$4"

  validate_context || return 1
  [[ "${source_db}" == "${HOMOLOGATION_DB_NAME}" ]] || { fail "O banco de origem não corresponde ao HOMOLOGATION_DB_NAME do projeto."; return 1; }
  [[ -d "$(dirname "${archive_file}")" && -d "$(dirname "${snapshot_file}")" ]] || {
    fail "O diretório de destino do backup precisa existir."
    return 1
  }
  [[ ! -e "${archive_file}" && ! -L "${archive_file}" ]] || { fail "O arquivo de backup já existe; ele não será sobrescrito."; return 1; }
  [[ ! -e "${snapshot_file}" && ! -L "${snapshot_file}" ]] || { fail "O snapshot já existe; ele não será sobrescrito."; return 1; }
  assert_database_identity "${source_db}" || return 1
  validate_marker "${source_db}" "${marker}" || return 1

  local archive_tmp snapshot_tmp toc_tmp container_tmp container_archive
  archive_tmp="$(mktemp "${archive_file}.partial.XXXXXX")" || { fail "Não foi possível preparar arquivo temporário de backup."; return 1; }
  snapshot_tmp="$(mktemp "${snapshot_file}.partial.XXXXXX")" || { rm -f -- "${archive_tmp}"; fail "Não foi possível preparar snapshot temporário."; return 1; }
  toc_tmp="$(mktemp)" || { rm -f -- "${archive_tmp}" "${snapshot_tmp}"; fail "Não foi possível preparar validação temporária do archive."; return 1; }

  if ! snapshot_database "${source_db}" "${snapshot_tmp}"; then
    rm -f -- "${archive_tmp}" "${snapshot_tmp}" "${toc_tmp}"
    return 1
  fi
  container_tmp="$(create_container_temp_directory backup)" || {
    rm -f -- "${archive_tmp}" "${snapshot_tmp}" "${toc_tmp}"
    return 1
  }
  container_archive="${container_tmp}/homologation.dump"
  if ! docker_exec -i "${DATABASE_CONTAINER}" pg_dump --format=custom --no-owner --no-privileges \
      --compress=6 -U "${HOMOLOGATION_DB_USER}" -d "${source_db}" \
      --file="${container_archive}" >/dev/null 2>&1; then
    fail "pg_dump falhou; o backup não será publicado como válido."
    remove_container_temp_directory "${container_tmp}" || true
    rm -f -- "${archive_tmp}" "${snapshot_tmp}" "${toc_tmp}"
    return 1
  fi
  if ! docker_exec -i "${DATABASE_CONTAINER}" test -s "${container_archive}"; then
    fail "pg_dump produziu arquivo vazio."
    remove_container_temp_directory "${container_tmp}" || true
    rm -f -- "${archive_tmp}" "${snapshot_tmp}" "${toc_tmp}"
    return 1
  fi
  rm -f -- "${archive_tmp}"
  if ! docker_copy "${DATABASE_CONTAINER}:${container_archive}" "${archive_tmp}" >/dev/null 2>&1; then
    fail "Não foi possível copiar o archive custom para o runner isolado."
    remove_container_temp_directory "${container_tmp}" || true
    rm -f -- "${archive_tmp}" "${snapshot_tmp}" "${toc_tmp}"
    return 1
  fi
  [[ -s "${archive_tmp}" ]] || {
    fail "O arquivo copiado do PostgreSQL está vazio."
    remove_container_temp_directory "${container_tmp}" || true
    rm -f -- "${archive_tmp}" "${snapshot_tmp}" "${toc_tmp}"
    return 1
  }
  validate_custom_archive "${container_archive}" "${toc_tmp}" || {
    remove_container_temp_directory "${container_tmp}" || true
    rm -f -- "${archive_tmp}" "${snapshot_tmp}" "${toc_tmp}"
    return 1
  }
  if ! remove_container_temp_directory "${container_tmp}"; then
    fail "Não foi possível remover o arquivo temporário do container; o backup não será publicado como válido."
    rm -f -- "${archive_tmp}" "${snapshot_tmp}" "${toc_tmp}"
    return 1
  fi

  # Hard-link creation is atomic and fails if another process creates either
  # destination after the initial existence check; this prevents overwrites.
  if ! ln -- "${archive_tmp}" "${archive_file}"; then
    rm -f -- "${archive_tmp}" "${snapshot_tmp}" "${toc_tmp}"
    fail "Não foi possível publicar os arquivos de backup sem sobrescrever destinos existentes."
    return 1
  fi
  if ! ln -- "${snapshot_tmp}" "${snapshot_file}"; then
    rm -f -- "${archive_file}" "${archive_tmp}" "${snapshot_tmp}" "${toc_tmp}"
    fail "Não foi possível publicar os arquivos de backup sem sobrescrever destinos existentes."
    return 1
  fi
  rm -f -- "${archive_tmp}" "${snapshot_tmp}" "${toc_tmp}"
  printf '[homologation-db] backup estruturalmente válido; fingerprints e relações gravados em snapshot privado.\n'
}

validate_archive_file() {
  local archive_file="$1"

  validate_context || return 1
  [[ -f "${archive_file}" && -s "${archive_file}" ]] || {
    fail "O arquivo de backup está ausente ou vazio."
    return 1
  }

  local toc_tmp container_tmp container_archive
  toc_tmp="$(mktemp)" || { fail "Não foi possível preparar validação temporária do archive."; return 1; }
  container_tmp="$(create_container_temp_directory restore)" || { rm -f -- "${toc_tmp}"; return 1; }
  container_archive="${container_tmp}/homologation.restore.dump"

  if ! docker_copy "${archive_file}" "${DATABASE_CONTAINER}:${container_archive}" >/dev/null 2>&1; then
    remove_container_temp_directory "${container_tmp}" || true
    rm -f -- "${toc_tmp}"
    fail "Não foi possível copiar o archive para o container PostgreSQL isolado."
    return 1
  fi
  if ! validate_custom_archive "${container_archive}" "${toc_tmp}"; then
    remove_container_temp_directory "${container_tmp}" || true
    rm -f -- "${toc_tmp}"
    return 1
  fi
  if ! remove_container_temp_directory "${container_tmp}"; then
    rm -f -- "${toc_tmp}"
    fail "Não foi possível remover o arquivo temporário do container após validar o archive."
    return 1
  fi
  rm -f -- "${toc_tmp}"
  printf '[homologation-db] archive PostgreSQL custom estruturalmente válido.\n'
}

restore_and_verify() {
  local source_db="$1"
  local target_db="$2"
  local archive_file="$3"
  local snapshot_file="$4"
  local marker="$5"

  validate_context || return 1
  [[ "${source_db}" == "${HOMOLOGATION_DB_NAME}" ]] || { fail "Banco de origem incorreto para este projeto."; return 1; }
  validate_identifier "banco de destino" "${target_db}" "^${source_db}_restore_validation_[a-z0-9_-]+$" || return 1
  (( ${#target_db} <= 63 )) || { fail "O nome do banco de destino excede o limite de 63 bytes do PostgreSQL."; return 1; }
  [[ "${target_db}" != "${source_db}" ]] || { fail "Origem e destino do restore precisam ser bancos diferentes."; return 1; }
  [[ -f "${archive_file}" && -s "${archive_file}" ]] || { fail "O arquivo de backup está ausente ou vazio."; return 1; }
  [[ -f "${snapshot_file}" && -s "${snapshot_file}" ]] || { fail "O snapshot de origem está ausente ou vazio."; return 1; }
  assert_database_identity "${source_db}" || return 1
  validate_marker "${source_db}" "${marker}" || return 1

  local existing toc_tmp container_tmp container_archive
  existing="$(psql_value "${source_db}" "SELECT count(*) FROM pg_database WHERE datname = '${target_db}'")" || return 1
  [[ "${existing}" == "0" ]] || { fail "O banco de destino já existe; o restore não irá sobrescrevê-lo."; return 1; }
  toc_tmp="$(mktemp)" || { fail "Não foi possível preparar validação temporária do archive."; return 1; }
  container_tmp="$(create_container_temp_directory restore)" || { rm -f -- "${toc_tmp}"; return 1; }
  container_archive="${container_tmp}/homologation.restore.dump"
  if ! docker_copy "${archive_file}" "${DATABASE_CONTAINER}:${container_archive}" >/dev/null 2>&1; then
    remove_container_temp_directory "${container_tmp}" || true
    rm -f -- "${toc_tmp}"
    fail "Não foi possível copiar o archive para o container PostgreSQL isolado."
    return 1
  fi
  validate_custom_archive "${container_archive}" "${toc_tmp}" || {
    remove_container_temp_directory "${container_tmp}" || true
    rm -f -- "${toc_tmp}"
    return 1
  }

  if ! docker_exec -i "${DATABASE_CONTAINER}" createdb --maintenance-db="${source_db}" \
      --username="${HOMOLOGATION_DB_USER}" "${target_db}" >/dev/null 2>&1; then
    remove_container_temp_directory "${container_tmp}" || true
    rm -f -- "${toc_tmp}"
    fail "Não foi possível criar o banco de destino descartável."
    return 1
  fi
  if ! docker_exec -i "${DATABASE_CONTAINER}" pg_restore --exit-on-error --single-transaction \
      --no-owner --no-privileges --username="${HOMOLOGATION_DB_USER}" \
      --dbname="${target_db}" "${container_archive}" >/dev/null 2>&1; then
    remove_container_temp_directory "${container_tmp}" || true
    rm -f -- "${toc_tmp}"
    fail "pg_restore falhou; a validação do banco restaurado foi interrompida."
    return 1
  fi

  assert_database_identity "${target_db}" || { remove_container_temp_directory "${container_tmp}" || true; rm -f -- "${toc_tmp}"; return 1; }
  validate_marker "${target_db}" "${marker}" || { remove_container_temp_directory "${container_tmp}" || true; rm -f -- "${toc_tmp}"; return 1; }
  compare_snapshot "${target_db}" "${snapshot_file}" || { remove_container_temp_directory "${container_tmp}" || true; rm -f -- "${toc_tmp}"; return 1; }
  if ! remove_container_temp_directory "${container_tmp}"; then
    rm -f -- "${toc_tmp}"
    fail "Não foi possível remover o arquivo temporário do container após o restore."
    return 1
  fi
  rm -f -- "${toc_tmp}"
  printf '[homologation-db] restore equivalente ao snapshot; tabelas de negócio, sequências, FKs, vínculos e UEPs verificados.\n'
}

seed_marker() {
  local database="$1"
  local marker="$2"
  validate_context || return 1
  [[ "${database}" == "${HOMOLOGATION_DB_NAME}" ]] || { fail "O marcador só pode ser criado no banco de homologação configurado."; return 1; }
  assert_database_identity "${database}" || return 1
  validate_identifier "marcador" "${marker}" '^homologation-[0-9]+$' || return 1
  if ! docker_exec -i "${DATABASE_CONTAINER}" psql -X -q -v ON_ERROR_STOP=1 --single-transaction \
      -U "${HOMOLOGATION_DB_USER}" -d "${database}" \
      -c "CREATE TABLE IF NOT EXISTS public.homologation_restore_markers (marker text PRIMARY KEY, created_at timestamptz NOT NULL DEFAULT now()); INSERT INTO public.homologation_restore_markers(marker) VALUES ('${marker}') ON CONFLICT (marker) DO UPDATE SET created_at = now();" \
      >/dev/null 2>&1; then
    fail "Não foi possível gravar o marcador na origem de homologação."
    return 1
  fi
  validate_marker "${database}" "${marker}"
}

seed_business_fixture() {
  local database="$1"
  local run_id="$2"
  local olericultura_email="$3"
  local fruticultura_email="$4"
  local aluno_email="$5"
  local fixture_result email

  validate_context || return 1
  [[ "${database}" == "${HOMOLOGATION_DB_NAME}" ]] || { fail "O fixture só pode ser criado no banco de homologação configurado."; return 1; }
  validate_identifier "run_id" "${run_id}" '^[0-9]+$' || return 1
  for email in "${olericultura_email}" "${fruticultura_email}" "${aluno_email}"; do
    [[ "${email}" =~ ^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+$ ]] || { fail "E-mail fixture inválido."; return 1; }
  done
  assert_database_identity "${database}" || return 1
  local marker="homologation-${run_id}"
  validate_marker "${database}" "${marker}" || return 1

  if ! fixture_result="$(docker_exec -i "${DATABASE_CONTAINER}" psql -X -q -A -t \
      -v ON_ERROR_STOP=1 --single-transaction \
      -v "run_id=${run_id}" \
      -v "olericultura_email=${olericultura_email}" \
      -v "fruticultura_email=${fruticultura_email}" \
      -v "aluno_email=${aluno_email}" \
      -U "${HOMOLOGATION_DB_USER}" -d "${database}" \
      -f - <"${SCRIPT_DIR}/homologation-restore-fixture.sql" 2>/dev/null)"; then
    fail "Não foi possível criar os registros relacionais de validação do backup."
    return 1
  fi
  [[ "${fixture_result//[[:space:]]/}" == "1" ]] || {
    fail "O fixture de negócio ficou incompleto; nenhum backup será aprovado."
    return 1
  }
  printf '[homologation-db] fixture relacional de Olericultura, Fruticultura e Turmas preparado.\n'
}

compare_snapshot() {
  local database="$1"
  local expected_file="$2"
  local actual_tmp mismatched_labels
  [[ -f "${expected_file}" && -s "${expected_file}" ]] || {
    fail "O snapshot de origem está ausente ou vazio."
    return 1
  }
  actual_tmp="$(mktemp)" || { fail "Não foi possível preparar comparação temporária."; return 1; }
  if ! snapshot_database "${database}" "${actual_tmp}"; then
    rm -f -- "${actual_tmp}"
    return 1
  fi
  if ! cmp -s -- "${expected_file}" "${actual_tmp}"; then
    mismatched_labels="$(
      awk -F '\t' '
        NR == FNR { expected[$1] = $0; order[++n] = $1; next }
        { actual[$1] = $0; seen[$1] = 1 }
        END {
          for (i = 1; i <= n; i++) {
            k = order[i]
            if (!(k in actual) || actual[k] != expected[k]) {
              print k
            }
          }
          for (k in seen) {
            if (!(k in expected)) {
              print k
            }
          }
        }
      ' "${expected_file}" "${actual_tmp}" | paste -sd ',' -
    )"
    rm -f -- "${actual_tmp}"
    if [[ -n "${mismatched_labels}" ]]; then
      fail "Fingerprint/contagem/relacionamento do banco restaurado diverge do snapshot da origem (itens: ${mismatched_labels})."
    else
      fail "Fingerprint/contagem/relacionamento do banco restaurado diverge do snapshot da origem."
    fi
    return 1
  fi
  rm -f -- "${actual_tmp}"
}

main() {
  local action="${1:-}"
  shift || true
  case "${action}" in
    backup)
      [[ "$#" -eq 4 ]] || { fail "Uso: $0 backup <banco-origem> <arquivo.dump> <snapshot.tsv> <marcador>"; return 2; }
      backup_database "$@"
      ;;
    validate-archive)
      [[ "$#" -eq 1 ]] || { fail "Uso: $0 validate-archive <arquivo.dump>"; return 2; }
      validate_archive_file "$@"
      ;;
    restore-verify)
      [[ "$#" -eq 5 ]] || { fail "Uso: $0 restore-verify <banco-origem> <banco-destino-novo> <arquivo.dump> <snapshot.tsv> <marcador>"; return 2; }
      restore_and_verify "$@"
      ;;
    seed-marker)
      [[ "$#" -eq 2 ]] || { fail "Uso: $0 seed-marker <banco-origem> <marcador>"; return 2; }
      seed_marker "$@"
      ;;
    seed-fixture)
      [[ "$#" -eq 5 ]] || { fail "Uso: $0 seed-fixture <banco-origem> <run_id> <email-prof-oler> <email-prof-frut> <email-aluno>"; return 2; }
      seed_business_fixture "$@"
      ;;
    compare)
      [[ "$#" -eq 3 ]] || { fail "Uso: $0 compare <banco-de-homologacao> <snapshot.tsv> <marcador>"; return 2; }
      validate_context || return 1
      [[ "$1" == "${HOMOLOGATION_DB_NAME}" || "$1" =~ ^${HOMOLOGATION_DB_NAME}_restore_validation_[a-z0-9_-]+$ ]] \
        || { fail "O banco da comparação não é origem ou destino de validação deste projeto."; return 1; }
      (( ${#1} <= 63 )) || { fail "O nome do banco da comparação excede o limite de 63 bytes do PostgreSQL."; return 1; }
      assert_database_identity "$1" && validate_marker "$1" "$3" && compare_snapshot "$1" "$2" \
        && printf '[homologation-db] comparação concluída: banco equivalente ao snapshot de referência.\n'
      ;;
    *)
      fail "Ação inválida; use seed-marker, seed-fixture, backup, validate-archive, restore-verify ou compare."
      return 2
      ;;
  esac
}

if [[ "${BASH_SOURCE[0]}" == "$0" ]]; then
  main "$@"
fi
