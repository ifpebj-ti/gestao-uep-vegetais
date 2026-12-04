#!/usr/bin/env bash
set -euo pipefail

pull_requests="${1:-}"

if [[ -z "${pull_requests}" ]]; then
  echo "Nenhuma PR foi informada; a homologacao nao pode continuar." >&2
  exit 2
fi

pull_requests="${pull_requests//[[:space:]]/}"
if [[ ! "${pull_requests}" =~ ^[0-9]+(,[0-9]+)*$ ]]; then
  echo "Lista de PRs invalida: use numeros separados por virgula, por exemplo 228,229,255." >&2
  exit 2
fi

command -v gh >/dev/null 2>&1 || {
  echo "GitHub CLI (gh) e obrigatorio para validar PRs antes da composicao." >&2
  exit 2
}
command -v jq >/dev/null 2>&1 || {
  echo "jq e obrigatorio para interpretar os metadados das PRs." >&2
  exit 2
}

[[ -z "$(git status --porcelain)" ]] || {
  echo "O checkout precisa estar limpo antes da composicao." >&2
  exit 2
}

original_ref="$(git symbolic-ref --quiet --short HEAD || git rev-parse HEAD)"
run_suffix="${GITHUB_RUN_ID:-local-$(date +%s)}"
temporary_branch="homologation/${run_suffix}"
git switch --create "${temporary_branch}" "${original_ref}"
git config user.name "homologation-integrator"
git config user.email "homologation-integrator@users.noreply.github.com"

restore_original_checkout() {
  git merge --abort >/dev/null 2>&1 || true
  git switch --detach "${original_ref}" >/dev/null 2>&1 || true
}
trap restore_original_checkout ERR

# A later command must not be able to push the composed checkout, even if a
# script or build invoked during homologation attempts to run git push.
git config --local --unset-all remote.origin.pushurl >/dev/null 2>&1 || true
git config --local remote.origin.pushurl "no_push://homologation.invalid"

declare -A seen_numbers=()
IFS=',' read -r -a numbers <<< "${pull_requests}"
for number in "${numbers[@]}"; do
  [[ -z "${seen_numbers[${number}]:-}" ]] || {
    echo "A PR #${number} foi informada mais de uma vez." >&2
    exit 2
  }
  seen_numbers["${number}"]=1

  metadata="$(gh pr view "${number}" --json state,isDraft,reviewDecision,baseRefName,headRefOid)"
  state="$(jq -r '.state // empty' <<<"${metadata}")"
  is_draft="$(jq -r '.isDraft // true' <<<"${metadata}")"
  review_decision="$(jq -r '.reviewDecision // empty' <<<"${metadata}")"
  base_ref="$(jq -r '.baseRefName // empty' <<<"${metadata}")"
  expected_sha="$(jq -r '.headRefOid // empty' <<<"${metadata}")"

  [[ "${state}" == "OPEN" ]] || { echo "PR #${number} nao esta aberta." >&2; exit 1; }
  [[ "${is_draft}" == "false" ]] || { echo "PR #${number} ainda e draft." >&2; exit 1; }
  [[ "${review_decision}" == "APPROVED" ]] || {
    echo "PR #${number} nao possui aprovacao valida: ${review_decision:-ausente}." >&2
    exit 1
  }
  [[ "${base_ref}" == "main" ]] || { echo "PR #${number} nao tem main como base." >&2; exit 1; }
  [[ "${expected_sha}" =~ ^[0-9a-f]{40}$ ]] || { echo "SHA invalido para a PR #${number}." >&2; exit 1; }

  ref="refs/remotes/origin/homologation-pr-${number}"
  echo "Buscando PR #${number} no SHA ${expected_sha}..."
  git fetch --no-tags origin "pull/${number}/head:${ref}"
  fetched_sha="$(git rev-parse "${ref}")"
  [[ "${fetched_sha}" == "${expected_sha}" ]] || {
    echo "A PR #${number} mudou durante a composicao; esperado ${expected_sha}, recebido ${fetched_sha}." >&2
    exit 1
  }

  echo "Mesclando PR #${number} somente na branch ${temporary_branch}..."
  if ! git merge --no-ff --no-edit "${ref}"; then
    git merge --abort || true
    echo "Conflito ao mesclar a PR #${number}; nenhuma composicao foi aprovada." >&2
    exit 1
  fi
done

trap - ERR
echo "Integracao temporaria preparada em $(git rev-parse --short HEAD). Nenhum push foi habilitado."
