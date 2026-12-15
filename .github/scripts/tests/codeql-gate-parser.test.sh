#!/usr/bin/env bash

set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
COUNTER="${SCRIPT_DIR}/../codeql-count-high-critical.sh"
TEST_ROOT="$(mktemp -d)"
trap 'rm -rf "${TEST_ROOT}"' EXIT

pass=0
fail=0

assert_count() {
  local name="$1"
  local expected="$2"
  local sarif="$3"
  local case_dir="${TEST_ROOT}/${name}"
  local output_file="${case_dir}/count"
  local actual_output
  local actual_count="missing"

  mkdir -p "${case_dir}/sarif"
  printf '%s\n' "${sarif}" > "${case_dir}/sarif/report.sarif"

  if ! actual_output="$(SARIF_DIR="${case_dir}/sarif" OUTPUT_FILE="${output_file}" bash "${COUNTER}" 2>&1)"; then
    echo "FAIL ${name}: expected count ${expected}, but parser failed"
    echo "${actual_output}"
    fail=$((fail + 1))
    return
  fi

  if [[ -f "${output_file}" ]]; then
    actual_count="$(<"${output_file}")"
  fi

  if [[ "${actual_count}" != "${expected}" ]]; then
    echo "FAIL ${name}: expected count ${expected}, got ${actual_count}"
    echo "${actual_output}"
    fail=$((fail + 1))
    return
  fi

  echo "PASS ${name}: ${expected}"
  pass=$((pass + 1))
}

assert_failure() {
  local name="$1"
  local sarif="${2-}"
  local sarif_dir="${TEST_ROOT}/${name}/sarif"
  local output_file="${TEST_ROOT}/${name}/count"
  local actual_output
  local status=0

  mkdir -p "${sarif_dir}"
  if [[ "${sarif}" != "__NO_SARIF__" ]]; then
    printf '%s\n' "${sarif}" > "${sarif_dir}/report.sarif"
  fi

  set +e
  actual_output="$(SARIF_DIR="${sarif_dir}" OUTPUT_FILE="${output_file}" bash "${COUNTER}" 2>&1)"
  status=$?
  set -e

  if [[ "${status}" -eq 0 ]]; then
    echo "FAIL ${name}: parser unexpectedly succeeded"
    echo "${actual_output}"
    fail=$((fail + 1))
    return
  fi

  echo "PASS ${name}: failed closed"
  pass=$((pass + 1))
}

assert_count "driver-and-extension-rules" "2" '{
  "version": "2.1.0",
  "runs": [{
    "tool": {
      "driver": {"name": "CodeQL", "rules": [
        {"id": "java/high", "properties": {"security-severity": "8"}},
        {"id": "java/medium", "properties": {"security-severity": "6.9"}}
      ]},
      "extensions": [{"name": "javascript-queries", "rules": [
        {"id": "js/critical", "properties": {"security-severity": "9"}}
      ]}]
    },
    "results": [
      {"ruleId": "java/high"},
      {"ruleId": "java/medium"},
      {"ruleId": "js/critical"}
    ]
  }]
}'

assert_count "quality-rule-is-not-security-finding" "0" '{
  "version": "2.1.0",
  "runs": [{
    "tool": {"driver": {"name": "CodeQL", "rules": [
      {"id": "quality/style", "shortDescription": {"text": "Style"}}
    ]}},
    "results": [{"ruleId": "quality/style"}]
  }]
}'

assert_count "accepted-suppression-is-ignored" "0" '{
  "version": "2.1.0",
  "runs": [{
    "tool": {"driver": {"name": "CodeQL", "rules": [
      {"id": "java/high", "properties": {"security-severity": "9"}}
    ]}},
    "results": [{"ruleId": "java/high", "suppressions": [
      {"kind": "external", "status": "accepted"}
    ]}]
  }]
}'

assert_count "unaccepted-suppression-still-blocks" "2" '{
  "version": "2.1.0",
  "runs": [{
    "tool": {"driver": {"name": "CodeQL", "rules": [
      {"id": "java/high", "properties": {"security-severity": "9"}}
    ]}},
    "results": [
      {"ruleId": "java/high", "suppressions": [{"kind": "external", "status": "underReview"}]},
      {"ruleId": "java/high", "suppressions": [{"kind": "external", "status": "rejected"}]}
    ]
  }]
}'

assert_count "rule-object-fallback" "1" '{
  "version": "2.1.0",
  "runs": [{
    "tool": {"driver": {"name": "CodeQL", "rules": [
      {"id": "java/high", "properties": {"security-severity": "7"}}
    ]}},
    "results": [{"rule": {"id": "java/high"}}]
  }]
}'

assert_location_output() {
  local name="reports-finding-location"
  local case_dir="${TEST_ROOT}/${name}"
  local output_file="${case_dir}/count"
  local actual_output

  mkdir -p "${case_dir}/sarif"
  cat > "${case_dir}/sarif/report.sarif" <<'EOF'
{
  "version": "2.1.0",
  "runs": [{
    "tool": {"driver": {"name": "CodeQL", "rules": [
      {"id": "java/uncontrolled-arithmetic", "properties": {"security-severity": "8.6"}}
    ]}},
    "results": [{
      "ruleId": "java/uncontrolled-arithmetic",
      "message": {"text": "Arithmetic with uncontrolled data"},
      "locations": [{
        "physicalLocation": {
          "artifactLocation": {"uri": "backend/src/main/java/Example.java"},
          "region": {"startLine": 42}
        }
      }]
    }]
  }]
}
EOF

  actual_output="$(SARIF_DIR="${case_dir}/sarif" OUTPUT_FILE="${output_file}" bash "${COUNTER}" 2>&1)"
  if [[ "${actual_output}" != *"location=backend/src/main/java/Example.java:42"* ]]; then
    echo "FAIL ${name}: expected location in output"
    echo "${actual_output}"
    fail=$((fail + 1))
    return
  fi

  echo "PASS ${name}: location reported"
  pass=$((pass + 1))
}

assert_location_output

assert_failure "missing-rule-metadata" '{
  "version": "2.1.0",
  "runs": [{
    "tool": {"driver": {"name": "CodeQL", "rules": []}},
    "results": [{"ruleId": "java/unknown"}]
  }]
}'

assert_failure "invalid-severity" '{
  "version": "2.1.0",
  "runs": [{
    "tool": {"driver": {"name": "CodeQL", "rules": [
      {"id": "java/high", "properties": {"security-severity": "critical"}}
    ]}},
    "results": [{"ruleId": "java/high"}]
  }]
}'

assert_failure "invalid-sarif-envelope" '{
  "version": "2.1.0",
  "runs": []
}'

assert_failure "no-sarif-report" __NO_SARIF__

echo "CodeQL gate parser tests: ${pass} passed, ${fail} failed"
if [[ "${fail}" -ne 0 ]]; then
  exit 1
fi
