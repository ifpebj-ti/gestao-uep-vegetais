#!/usr/bin/env bash

set -euo pipefail

: "${SARIF_DIR:?SARIF_DIR must point to the CodeQL SARIF output directory}"
: "${OUTPUT_FILE:?OUTPUT_FILE must contain the output count path}"

if [[ ! -d "${SARIF_DIR}" ]]; then
  echo "CodeQL SARIF directory does not exist: ${SARIF_DIR}" >&2
  exit 1
fi

mapfile -d '' reports < <(find "${SARIF_DIR}" -type f -name '*.sarif' -print0)
if [[ "${#reports[@]}" -eq 0 ]]; then
  echo "No CodeQL SARIF report was produced in ${SARIF_DIR}." >&2
  exit 1
fi

high_critical=0
for report in "${reports[@]}"; do
  findings="$(jq -e '
    def security_severity:
      (.properties? // {}) as $properties
      | ($properties["security-severity"] // $properties["security_severity"] // null);

    def rules_for($run):
      [$run.tool.driver, $run.tool.extensions[]?]
      | map(select(type == "object"))
      | map(.rules[]?
          | select(type == "object" and ((.id // .name) != null))
          | {key: (.id // .name), value: {severity: security_severity}})
      | from_entries;

    def effective_suppression:
      (.suppressions? // []) as $suppressions
      | ($suppressions | length > 0)
        and all($suppressions[];
          ((.kind == "inSource" or .kind == "external")
            and ((.status // "accepted") == "accepted")));

    def result_severity($result; $rules):
      ($result.properties? // {}) as $properties
      | ($properties["security-severity"]
          // $properties["security_severity"]
          // null) as $direct
      | ($result.ruleId // (($result.rule // {}).id // null)) as $rule_id
      | if $direct != null then
          {rule_id: ($rule_id // "<direct-result-severity>"), value: $direct}
        elif $rule_id == null then
          error("result has no ruleId or rule.id")
        elif ($rules | has($rule_id)) then
          {rule_id: $rule_id, value: $rules[$rule_id].severity}
        else
          error("no rule metadata for " + ($rule_id | tostring))
        end;

    if (.version != "2.1.0"
      or (.runs | type) != "array"
      or (.runs | length) == 0
      or any(.runs[]; ((.tool.driver // null) | type) != "object")) then
      error("invalid CodeQL SARIF envelope")
    else
      [
        .runs[] as $run
        | (rules_for($run)) as $rules
        | $run.results[]?
        | select(effective_suppression | not)
        | . as $result
        | (result_severity($result; $rules)) as $severity
        | (
            ($result.locations?[0]?.physicalLocation? // {}) as $loc
            | ($loc.artifactLocation?.uri? // "<unknown>") as $uri
            | ($loc.region?.startLine? // null) as $line
            | if $line != null then "\($uri):\($line)" else $uri end
          ) as $location
        | ($result.message?.text? // "") as $message
        | if $severity.value == null then
            0
          elif ($severity.value | type) == "number" then
            $severity.value
          elif (($severity.value | type) == "string"
            and ($severity.value | test("^[0-9]+(\\.[0-9]+)?$"))) then
            ($severity.value | tonumber)
          else
            error("invalid security severity for " + $severity.rule_id)
          end
        | select(. >= 7)
        | {rule_id: $severity.rule_id, severity: ., location: $location, message: $message}
      ]
    end
  ' "${report}")"

  count="$(jq -e 'length' <<< "${findings}")"
  if [[ "${count}" -gt 0 ]]; then
    echo "High/critical findings in ${report}:"
    jq -r '.[] | "  \(.rule_id) severity=\(.severity) location=\(.location)" + (if .message != "" then " message=\(.message)" else "" end)' <<< "${findings}"
  fi

  high_critical=$((high_critical + count))
done

printf '%s\n' "${high_critical}" > "${OUTPUT_FILE}"
echo "CodeQL high/critical findings: ${high_critical}"
