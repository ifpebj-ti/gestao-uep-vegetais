#!/usr/bin/env bash
set -euo pipefail

fail() {
  echo "[homologation-compose] ERRO: $*" >&2
  return 1
}

validate_reviews_for_sha() {
  local number="$1"
  local expected_sha="$2"
  local reviews_json="$3"

  # gh api --paginate --slurp returns one JSON array per response page. Reject
  # malformed or incomplete data rather than treating it as missing approval.
  if ! jq -e --arg sha "${expected_sha}" '
    def valid_review:
      type == "object"
      and (.id | type == "number")
      and (.user | type == "object")
      and (.user.id | type == "number")
      and (.state | type == "string")
      and (.state == "APPROVED" or .state == "CHANGES_REQUESTED" or .state == "COMMENTED" or .state == "DISMISSED")
      and (.commit_id | type == "string" and test("^[0-9a-f]{40}$"))
      and (.submitted_at | type == "string" and length > 0)
      and (.dismissed_at == null or (.dismissed_at | type == "string"));

    if type != "array" or length == 0 or any(.[]; type != "array") then false
    else
      [ .[][] ] as $reviews
      | if ($reviews | length) == 0 or any($reviews[]; (valid_review | not)) then false
        else
          ($reviews
            | group_by(.user.id)
            | map(sort_by([.submitted_at, .id]) | last)) as $latest
          | (any($latest[]; .state == "CHANGES_REQUESTED" and .dismissed_at == null) | not)
            and any($latest[];
              .state == "APPROVED"
              and .commit_id == $sha
              and .dismissed_at == null)
        end
    end
  ' <<<"${reviews_json}" >/dev/null; then
    fail "PR #${number} não possui aprovação ativa vinculada ao SHA ${expected_sha}, há solicitação de alterações pendente, ou a resposta de reviews está incompleta/inválida."
    return 1
  fi
}

validate_pull_request_data() {
  local number="$1"
  local metadata_json="$2"
  local reviews_json="$3"
  local expected_sha="${4:-}"
  local state is_draft base_ref current_sha

  if ! jq -e 'type == "object"' <<<"${metadata_json}" >/dev/null; then
    fail "A API retornou metadados incompletos para PR #${number}."
    return 1
  fi

  state="$(jq -r '.state // empty' <<<"${metadata_json}")"
  is_draft="$(jq -r 'if (.draft | type) == "boolean" then (.draft | tostring) else "invalid" end' <<<"${metadata_json}")"
  base_ref="$(jq -r '.base.ref // empty' <<<"${metadata_json}")"
  current_sha="$(jq -r '.head.sha // empty' <<<"${metadata_json}")"

  [[ "${state}" == "open" ]] || { fail "PR #${number} não está aberta (estado: ${state:-ausente})."; return 1; }
  [[ "${is_draft}" == "false" ]] || { fail "PR #${number} está em draft ou o estado draft não foi informado."; return 1; }
  [[ "${base_ref}" == "main" ]] || { fail "PR #${number} não tem main como branch base (base: ${base_ref:-ausente})."; return 1; }
  [[ "${current_sha}" =~ ^[0-9a-f]{40}$ ]] || { fail "A API não retornou um SHA HEAD válido para PR #${number}."; return 1; }

  if [[ -n "${expected_sha}" && "${current_sha}" != "${expected_sha}" ]]; then
    fail "O SHA da PR #${number} mudou durante a validação: esperado ${expected_sha}, atual ${current_sha}."
    return 1
  fi

  validate_reviews_for_sha "${number}" "${current_sha}" "${reviews_json}" || return 1
  printf '%s\n' "${current_sha}"
}

validate_pull_request() {
  local number="$1"
  local expected_sha="${2:-}"
  local metadata_json reviews_json

  if ! metadata_json="$(gh api "repos/{owner}/{repo}/pulls/${number}")"; then
    fail "Falha ao consultar os metadados atuais da PR #${number}; abortando por segurança."
    return 1
  fi
  if ! reviews_json="$(gh api --paginate --slurp "repos/{owner}/{repo}/pulls/${number}/reviews?per_page=100")"; then
    fail "Falha ao consultar todas as páginas de reviews da PR #${number}; abortando por segurança."
    return 1
  fi

  validate_pull_request_data "${number}" "${metadata_json}" "${reviews_json}" "${expected_sha}"
}

restore_original_checkout() {
  local status="$?"
  if (( status != 0 )) && [[ -n "${ORIGINAL_REF:-}" ]]; then
    git merge --abort >/dev/null 2>&1 || true
    git switch --detach "${ORIGINAL_REF}" >/dev/null 2>&1 || true
  fi
}

main() {
  local pull_requests="${1:-}"

  if [[ -z "${pull_requests}" ]]; then
    fail "Nenhuma PR foi informada; a homologação não pode continuar."
    return 2
  fi

  pull_requests="${pull_requests//[[:space:]]/}"
  if [[ ! "${pull_requests}" =~ ^[0-9]+(,[0-9]+)*$ ]]; then
    fail "Lista de PRs inválida: use números separados por vírgula, por exemplo 228,229,255."
    return 2
  fi

  command -v gh >/dev/null 2>&1 || { fail "GitHub CLI (gh) é obrigatório."; return 2; }
  command -v jq >/dev/null 2>&1 || { fail "jq é obrigatório para validar metadados e reviews."; return 2; }
  [[ -z "$(git status --porcelain)" ]] || { fail "O checkout precisa estar limpo antes da composição."; return 2; }

  local run_suffix temporary_branch number expected_sha fetched_sha validated_sha ref
  local -a numbers
  local -A seen_numbers=() expected_shas=()

  ORIGINAL_REF="$(git symbolic-ref --quiet --short HEAD || git rev-parse HEAD)"
  run_suffix="${GITHUB_RUN_ID:-local-$(date +%s)}"
  temporary_branch="homologation/${run_suffix}"
  IFS=',' read -r -a numbers <<< "${pull_requests}"

  for number in "${numbers[@]}"; do
    [[ -z "${seen_numbers[${number}]:-}" ]] || { fail "A PR #${number} foi informada mais de uma vez."; return 2; }
    seen_numbers["${number}"]=1
  done

  git switch --create "${temporary_branch}" "${ORIGINAL_REF}"
  git config user.name "homologation-integrator"
  git config user.email "homologation-integrator@users.noreply.github.com"
  trap restore_original_checkout EXIT

  # Prevent a later command from pushing the composed checkout by accident.
  git config --local --unset-all remote.origin.pushurl >/dev/null 2>&1 || true
  git config --local remote.origin.pushurl "no_push://homologation.invalid"

  # First observation: capture the reviewed HEAD SHA and require an active
  # approval for that exact commit before fetching any PR code.
  for number in "${numbers[@]}"; do
    expected_sha="$(validate_pull_request "${number}")" || return 1
    ref="refs/homologation/${run_suffix}/pr-${number}"
    echo "Buscando PR #${number} fixada no SHA ${expected_sha}..."
    git fetch --no-tags origin "pull/${number}/head:${ref}" || {
      fail "Falha ao buscar a PR #${number} na referência temporária."
      return 1
    }
    fetched_sha="$(git rev-parse --verify "${ref}^{commit}")" || {
      fail "Não foi possível resolver o commit buscado para PR #${number}."
      return 1
    }
    [[ "${fetched_sha}" == "${expected_sha}" ]] || {
      fail "A PR #${number} mudou durante o fetch: aprovado ${expected_sha}, buscado ${fetched_sha}."
      return 1
    }
    expected_shas["${number}"]="${expected_sha}"
  done

  # Second observation of every PR immediately before the composition phase.
  # The merge operand is the immutable commit OID, never the moving ref.
  for number in "${numbers[@]}"; do
    expected_sha="${expected_shas[${number}]}"
    validated_sha="$(validate_pull_request "${number}" "${expected_sha}")" || return 1
    [[ "${validated_sha}" == "${expected_sha}" ]] || {
      fail "A validação final da PR #${number} não confirmou o SHA fixado."
      return 1
    }
  done

  # Do not begin integration until every PR passed its final state/review/SHA
  # check. This avoids leaving a partial composition if a later PR is invalid.
  for number in "${numbers[@]}"; do
    expected_sha="${expected_shas[${number}]}"
    git cat-file -e "${expected_sha}^{commit}" || {
      fail "O commit fixado ${expected_sha} da PR #${number} não está disponível localmente."
      return 1
    }

    echo "Mesclando PR #${number} no SHA validado ${expected_sha}, somente na branch ${temporary_branch}..."
    if ! git merge --no-ff --no-edit "${expected_sha}"; then
      git merge --abort >/dev/null 2>&1 || true
      fail "Conflito ao mesclar PR #${number}; a composição foi interrompida."
      return 1
    fi
  done

  trap - EXIT
  echo "Integração temporária preparada em $(git rev-parse --short HEAD). Nenhum push foi habilitado."
}

if [[ "${BASH_SOURCE[0]}" == "$0" ]]; then
  main "$@"
fi
