#!/usr/bin/env bash
set -euo pipefail

pull_requests="${1:-}"

if [[ -z "${pull_requests}" ]]; then
  echo "Nenhuma PR foi informada; a homologação usará o checkout atual." >&2
  exit 0
fi

pull_requests="${pull_requests//[[:space:]]/}"
if [[ ! "${pull_requests}" =~ ^[0-9]+(,[0-9]+)*$ ]]; then
  echo "Lista de PRs inválida: use números separados por vírgula, por exemplo 228,229,255." >&2
  exit 2
fi

git config user.name "homologation-integrator"
git config user.email "homologation-integrator@users.noreply.github.com"

IFS=',' read -r -a numbers <<< "${pull_requests}"
for number in "${numbers[@]}"; do
  ref="refs/remotes/origin/homologation-pr-${number}"
  echo "Buscando PR #${number}..."
  if ! git fetch --no-tags origin "pull/${number}/head:${ref}"; then
    echo "Não foi possível buscar a referência da PR #${number}." >&2
    exit 1
  fi

  echo "Mesclando PR #${number} somente no checkout temporário..."
  git merge --no-ff --no-edit "${ref}"
done

echo "Integração temporária preparada em $(git rev-parse --short HEAD). Nenhum push foi executado."
