#!/usr/bin/env bash

set -euo pipefail

: "${GATE_DIR:?GATE_DIR must point to the downloaded CodeQL gate artifacts}"

if [[ ! -d "${GATE_DIR}" ]]; then
  echo "CodeQL gate artifact directory does not exist: ${GATE_DIR}" >&2
  exit 1
fi

languages=(java-kotlin javascript-typescript)
total=0

for language in "${languages[@]}"; do
  expected_file="codeql-${language}-high-critical.count"
  mapfile -d '' matches < <(find "${GATE_DIR}" -type f -name "${expected_file}" -print0)
  if [[ "${#matches[@]}" -ne 1 ]]; then
    echo "Expected exactly one ${expected_file} artifact, found ${#matches[@]}." >&2
    exit 1
  fi

  mapfile -t lines < "${matches[0]}"
  if [[ "${#lines[@]}" -ne 1 || ! "${lines[0]}" =~ ^[0-9]+$ ]]; then
    echo "Invalid count in ${matches[0]}; expected one unsigned integer line." >&2
    exit 1
  fi

  total=$((total + 10#${lines[0]}))
done

if [[ "${total}" -ne 0 ]]; then
  echo "${total} high/critical CodeQL finding(s) detected in this workflow run." >&2
  exit 1
fi

echo 'No high/critical CodeQL findings detected in this workflow run.'
