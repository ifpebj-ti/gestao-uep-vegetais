#!/usr/bin/env bash

set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
VALIDATOR="${SCRIPT_DIR}/../validate-codeql-gate-counts.sh"
TEST_ROOT="$(mktemp -d)"
trap 'rm -rf "${TEST_ROOT}"' EXIT

pass=0
fail=0

prepare_case() {
  local name="$1"
  local case_dir="$2"

  case "${name}" in
    both-zero-counts-pass)
      printf '0\n' > "${case_dir}/codeql-java-kotlin-high-critical.count"
      printf '0\n' > "${case_dir}/codeql-javascript-typescript-high-critical.count"
      ;;
    high-finding-blocks)
      printf '1\n' > "${case_dir}/codeql-java-kotlin-high-critical.count"
      printf '0\n' > "${case_dir}/codeql-javascript-typescript-high-critical.count"
      ;;
    missing-language-fails)
      printf '0\n' > "${case_dir}/codeql-java-kotlin-high-critical.count"
      ;;
    no-artifacts-fails)
      ;;
    non-numeric-count-fails)
      printf 'zero\n' > "${case_dir}/codeql-java-kotlin-high-critical.count"
      printf '0\n' > "${case_dir}/codeql-javascript-typescript-high-critical.count"
      ;;
    multiple-lines-fails)
      printf '0\n1\n' > "${case_dir}/codeql-java-kotlin-high-critical.count"
      printf '0\n' > "${case_dir}/codeql-javascript-typescript-high-critical.count"
      ;;
    internal-whitespace-fails)
      printf '0 1\n' > "${case_dir}/codeql-java-kotlin-high-critical.count"
      printf '0\n' > "${case_dir}/codeql-javascript-typescript-high-critical.count"
      ;;
    duplicate-artifact-fails)
      mkdir -p "${case_dir}/duplicate"
      printf '0\n' > "${case_dir}/codeql-java-kotlin-high-critical.count"
      printf '0\n' > "${case_dir}/duplicate/codeql-java-kotlin-high-critical.count"
      printf '0\n' > "${case_dir}/codeql-javascript-typescript-high-critical.count"
      ;;
    *)
      echo "Unknown artifact test case: ${name}" >&2
      return 1
      ;;
  esac
}

run_case() {
  local name="$1"
  local expected_status="$2"
  local case_dir="${TEST_ROOT}/${name}"
  local output
  local status

  mkdir -p "${case_dir}"
  prepare_case "${name}" "${case_dir}"

  set +e
  output="$(GATE_DIR="${case_dir}" bash "${VALIDATOR}" 2>&1)"
  status=$?
  set -e

  if [[ "${status}" -ne "${expected_status}" ]]; then
    echo "FAIL ${name}: expected status ${expected_status}, got ${status}"
    echo "${output}"
    fail=$((fail + 1))
    return
  fi

  echo "PASS ${name}: status ${status}"
  pass=$((pass + 1))
}

run_case "both-zero-counts-pass" 0
run_case "high-finding-blocks" 1
run_case "missing-language-fails" 1
run_case "no-artifacts-fails" 1
run_case "non-numeric-count-fails" 1
run_case "multiple-lines-fails" 1
run_case "internal-whitespace-fails" 1
run_case "duplicate-artifact-fails" 1

echo "CodeQL gate artifact tests: ${pass} passed, ${fail} failed"
if [[ "${fail}" -ne 0 ]]; then
  exit 1
fi
