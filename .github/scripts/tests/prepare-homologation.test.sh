#!/usr/bin/env bash
set -euo pipefail

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# shellcheck source=../prepare-homologation.sh
source "${script_dir}/prepare-homologation.sh"

current_sha='aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
previous_sha='bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb'
other_sha='cccccccccccccccccccccccccccccccccccccccc'
passed=0
failed=0

make_pr() {
  local state="${1:-open}"
  local draft="${2:-false}"
  local base="${3:-main}"
  local sha="${4:-${current_sha}}"
  jq -cn --arg state "${state}" --argjson draft "${draft}" --arg base "${base}" --arg sha "${sha}" \
    '{state:$state,draft:$draft,base:{ref:$base},head:{sha:$sha}}'
}

make_review() {
  local id="$1"
  local reviewer_id="$2"
  local state="$3"
  local commit="$4"
  local submitted_at="$5"
  local dismissed_at="${6:-null}"
  jq -cn --argjson id "${id}" --argjson reviewer_id "${reviewer_id}" \
    --arg state "${state}" --arg commit "${commit}" \
    --arg submitted_at "${submitted_at}" --arg dismissed_at "${dismissed_at}" \
    '{id:$id,user:{id:$reviewer_id},state:$state,commit_id:$commit,submitted_at:$submitted_at,dismissed_at:(if $dismissed_at == "null" then null else $dismissed_at end)}'
}

make_pages() {
  local first_page="$1"
  local second_page="${2:-[] }"
  jq -cn --argjson first "${first_page}" --argjson second "${second_page}" '[$first,$second]'
}

assert_accept() {
  local name="$1"
  local output
  shift
  if output="$("$@" 2>&1)"; then
    printf 'PASS %s\n' "${name}"
    passed=$((passed + 1))
  else
    printf 'FAIL %s (expected acceptance): %s\n' "${name}" "${output}" >&2
    failed=$((failed + 1))
  fi
}

assert_reject() {
  local name="$1"
  shift
  if "$@" >/dev/null 2>&1; then
    printf 'FAIL %s (unexpected acceptance)\n' "${name}" >&2
    failed=$((failed + 1))
  else
    printf 'PASS %s\n' "${name}"
    passed=$((passed + 1))
  fi
}

validate_fixture() {
  validate_pull_request_data 256 "${MOCK_PR_JSON}" "${MOCK_REVIEW_PAGES}" "${MOCK_EXPECTED_SHA:-}"
}

gh() {
  local arguments="$*"
  printf '%s\n' "${arguments}" >>"${MOCK_GH_CALLS_FILE:-/dev/null}"

  if [[ "${MOCK_SEQUENCE_MODE:-false}" == "true" ]]; then
    if [[ "${arguments}" == *"/reviews?per_page=100"* ]]; then
      [[ "${arguments}" == *"--paginate"* && "${arguments}" == *"--slurp"* ]] || {
        printf '%s\n' '[[]]'
        return 0
      }
      jq -cn --arg sha "${MOCK_REVIEW_SHA}" \
        '[[{id:1,user:{id:7},state:"APPROVED",commit_id:$sha,submitted_at:"2026-12-01T10:00:00Z",dismissed_at:null}]]'
      return 0
    fi

    local pr_number="${arguments##*/}" calls=0 sha first_var second_var
    local calls_file="${MOCK_METADATA_CALLS_FILE}.${pr_number}"
    [[ ! -f "${calls_file}" ]] || calls="$(cat "${calls_file}")"
    calls=$((calls + 1))
    printf '%s' "${calls}" >"${calls_file}"
    first_var="MOCK_SHA_${pr_number}_FIRST"
    second_var="MOCK_SHA_${pr_number}_SECOND"
    sha="${!first_var:-${MOCK_SHA_FIRST}}"
    (( calls == 1 )) || sha="${!second_var:-${MOCK_SHA_SECOND}}"
    jq -cn --arg sha "${sha}" '{state:"open",draft:false,base:{ref:"main"},head:{sha:$sha}}'
    return 0
  fi

  if [[ "${MOCK_API_ERROR:-}" == "metadata" && "${arguments}" == *"/pulls/256"* && "${arguments}" != *"/reviews?"* ]]; then
    return 22
  fi
  if [[ "${arguments}" == *"/reviews?per_page=100"* ]]; then
    if [[ "${arguments}" != *"--paginate"* || "${arguments}" != *"--slurp"* ]]; then
      printf '%s\n' '[]'
      return 0
    fi
    [[ "${MOCK_API_ERROR:-}" != "reviews" ]] || return 22
    printf '%s' "${MOCK_REVIEW_PAGES}"
    return 0
  fi
  [[ "${MOCK_API_ERROR:-}" != "metadata" ]] || return 22
  printf '%s' "${MOCK_PR_JSON}"
}

approved_current="$(make_review 10 7 APPROVED "${current_sha}" 2026-12-01T10:00:00Z)"
approved_previous="$(make_review 10 7 APPROVED "${previous_sha}" 2026-12-01T10:00:00Z)"
commented_current="$(make_review 11 7 COMMENTED "${current_sha}" 2026-12-02T10:00:00Z)"
changes_requested_current="$(make_review 12 7 CHANGES_REQUESTED "${current_sha}" 2026-12-02T11:00:00Z)"
approved_other="$(make_review 13 9 APPROVED "${current_sha}" 2026-12-02T12:00:00Z)"
dismissed_approval="$(make_review 14 7 APPROVED "${current_sha}" 2026-12-03T10:00:00Z 2026-12-03T11:00:00Z)"
dismissed_state="$(make_review 15 7 DISMISSED "${current_sha}" 2026-12-03T12:00:00Z)"

MOCK_PR_JSON="$(make_pr)"
MOCK_REVIEW_PAGES="$(make_pages "[${approved_current}]")"
assert_accept 'aprovação vinculada ao HEAD atual' validate_fixture

MOCK_REVIEW_PAGES="$(make_pages "[${approved_previous}]")"
assert_reject 'aprovação somente em SHA anterior' validate_fixture

MOCK_PR_JSON="$(make_pr open false main "${other_sha}")"
MOCK_REVIEW_PAGES="$(make_pages "[${approved_current}]")"
MOCK_EXPECTED_SHA="${current_sha}"
assert_reject 'HEAD mudou depois da primeira validação' validate_fixture
unset MOCK_EXPECTED_SHA

MOCK_PR_JSON="$(make_pr)"
MOCK_REVIEW_PAGES="$(make_pages "[${commented_current}]")"
assert_reject 'PR sem aprovação' validate_fixture

MOCK_REVIEW_PAGES="$(make_pages "[${dismissed_approval}]")"
assert_reject 'aprovação descartada' validate_fixture
MOCK_REVIEW_PAGES="$(make_pages "[${dismissed_state}]")"
assert_reject 'review com state DISMISSED não autoriza composição' validate_fixture

MOCK_REVIEW_PAGES="$(make_pages "[${approved_current},${changes_requested_current},${approved_other}]")"
assert_reject 'solicitação posterior de alterações bloqueia composição' validate_fixture

MOCK_REVIEW_PAGES="$(make_pages "[${approved_current},${commented_current}]")"
assert_reject 'review mais recente do mesmo revisor substitui aprovação anterior' validate_fixture

MOCK_REVIEW_PAGES="$(make_pages "[${approved_current}]")"
MOCK_PR_JSON="$(make_pr closed false main)"
assert_reject 'PR fechada' validate_fixture
MOCK_PR_JSON="$(make_pr open true main)"
assert_reject 'PR em draft' validate_fixture
MOCK_PR_JSON="$(make_pr open false develop)"
assert_reject 'base diferente de main' validate_fixture
MOCK_PR_JSON='{"state":"open","draft":false,"base":{"ref":"main"}}'
assert_reject 'resposta incompleta sem SHA' validate_fixture
MOCK_PR_JSON="$(make_pr)"
MOCK_REVIEW_PAGES='{"not":"an array of pages"}'
assert_reject 'resposta incompleta de reviews' validate_fixture

MOCK_REVIEW_PAGES='[[],[]]'
MOCK_API_ERROR='metadata'
assert_reject 'erro da GitHub API ao consultar PR' validate_pull_request 256
unset MOCK_API_ERROR
MOCK_API_ERROR='reviews'
assert_reject 'erro da GitHub API ao consultar reviews' validate_pull_request 256
unset MOCK_API_ERROR

# The approval exists only on page two; the gh mock returns only page one if
# --paginate/--slurp are omitted, so acceptance proves the production call
# requests and consumes all pages.
MOCK_REVIEW_PAGES="$(make_pages '[]' "[${approved_current}]")"
assert_accept 'aprovação encontrada além da primeira página da API' validate_pull_request 256

test_tmp_dir="$(mktemp -d)"
trap 'rm -rf "${test_tmp_dir}"' EXIT
export MOCK_SEQUENCE_MODE=true
export MOCK_GH_CALLS_FILE="${test_tmp_dir}/gh-calls.log"
export MOCK_METADATA_CALLS_FILE="${test_tmp_dir}/metadata-calls"
export MOCK_GIT_CALLS_FILE="${test_tmp_dir}/git-calls.log"

git() {
  printf '%s\n' "$*" >>"${MOCK_GIT_CALLS_FILE}"
  case "$1" in
    status) printf ''; return 0 ;;
    symbolic-ref) printf '%s\n' 'feat/test'; return 0 ;;
    switch|config|fetch|cat-file|merge) return 0 ;;
    rev-parse)
      if [[ "${2:-}" == '--verify' ]]; then printf '%s\n' "${MOCK_SHA_FIRST}"; else printf '%s\n' 'deadbee'; fi
      return 0
      ;;
    *) printf 'unexpected mocked git command: %s\n' "$*" >&2; return 90 ;;
  esac
}

run_main_mock() {
  local expected_exit="$1"
  local status
  if (main 256) >"${test_tmp_dir}/main.stdout" 2>"${test_tmp_dir}/main.stderr"; then status=0; else status=$?; fi
  [[ "${status}" == "${expected_exit}" ]]
}

export MOCK_SHA_FIRST="${current_sha}"
export MOCK_SHA_SECOND="${current_sha}"
export MOCK_REVIEW_SHA="${current_sha}"
: >"${MOCK_GH_CALLS_FILE}"
: >"${MOCK_GIT_CALLS_FILE}"
rm -f "${MOCK_METADATA_CALLS_FILE}"
if run_main_mock 0 && grep -Fq "merge --no-ff --no-edit ${current_sha}" "${MOCK_GIT_CALLS_FILE}"; then
  printf 'PASS merge utiliza o OID aprovado, não a referência mutável\n'
  passed=$((passed + 1))
else
  printf 'FAIL merge deveria usar o OID fixado\n' >&2
  failed=$((failed + 1))
fi

if [[ "$(grep -c -- '--paginate --slurp' "${MOCK_GH_CALLS_FILE}")" -eq 2 ]]; then
  printf 'PASS reviews paginadas nas duas validações\n'
  passed=$((passed + 1))
else
  printf 'FAIL a validação inicial e a final precisam consultar todas as páginas\n' >&2
  failed=$((failed + 1))
fi

export MOCK_SHA_SECOND="${other_sha}"
export MOCK_REVIEW_SHA="${current_sha}"
: >"${MOCK_GH_CALLS_FILE}"
: >"${MOCK_GIT_CALLS_FILE}"
rm -f "${MOCK_METADATA_CALLS_FILE}.256"
if run_main_mock 1 && ! grep -Fq 'merge --no-ff' "${MOCK_GIT_CALLS_FILE}"; then
  printf 'PASS mudança de SHA entre observações aborta antes do merge\n'
  passed=$((passed + 1))
else
  printf 'FAIL mudança concorrente deveria abortar antes do merge\n' >&2
  failed=$((failed + 1))
fi

# If a later PR fails its final validation, no earlier PR may have been
# integrated into the temporary branch.
export MOCK_SHA_SECOND="${current_sha}"
export MOCK_SHA_257_FIRST="${current_sha}"
export MOCK_SHA_257_SECOND="${other_sha}"
: >"${MOCK_GH_CALLS_FILE}"
: >"${MOCK_GIT_CALLS_FILE}"
rm -f "${MOCK_METADATA_CALLS_FILE}.256" "${MOCK_METADATA_CALLS_FILE}.257"
if (main 256,257) >"${test_tmp_dir}/main.stdout" 2>"${test_tmp_dir}/main.stderr"; then status=0; else status=$?; fi
if [[ "${status}" -ne 0 ]] && ! grep -Fq 'merge --no-ff' "${MOCK_GIT_CALLS_FILE}"; then
  printf 'PASS PR inválida na validação final interrompe antes de qualquer merge\n'
  passed=$((passed + 1))
else
  printf 'FAIL uma PR inválida não pode deixar composição parcial\n' >&2
  failed=$((failed + 1))
fi

printf '\nResultado: %d aprovados, %d falhas.\n' "${passed}" "${failed}"
(( failed == 0 ))
