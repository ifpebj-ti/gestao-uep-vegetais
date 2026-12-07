#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../../.." && pwd)"
RETRY_SCRIPT="${REPO_ROOT}/backend/.mvn/mvn-retry.sh"

tmp_dir="$(mktemp -d)"
trap 'rm -rf "${tmp_dir}"' EXIT

fail() {
  echo "[mvn-retry.test] FAIL: $*" >&2
  exit 1
}

assert_eq() {
  local expected="$1"
  local actual="$2"
  local msg="$3"
  if [[ "${expected}" != "${actual}" ]]; then
    fail "${msg} (expected='${expected}', actual='${actual}')"
  fi
}

# 1) Sucesso na primeira tentativa (1 invocacao, repassa flags de throttling)
calls_file="${tmp_dir}/calls_1"
args_file="${tmp_dir}/args_1"
mock_mvn="${tmp_dir}/mock-mvn-1.sh"
cat > "${mock_mvn}" <<EOF
#!/usr/bin/env sh
echo call >> "${calls_file}"
printf '%s\n' "\$*" > "${args_file}"
echo "[INFO] BUILD SUCCESS"
exit 0
EOF
chmod +x "${mock_mvn}"

MVN_BIN="${mock_mvn}" MVN_RETRY_INITIAL_DELAY_SECONDS=0 \
  sh "${RETRY_SCRIPT}" dependency:go-offline -nsu >/dev/null 2>&1

assert_eq "1" "$(wc -l < "${calls_file}" | tr -d ' ')" "Sucesso imediato deve executar apenas 1 vez"
grep -q -- "-Daether.connector.basic.threads=2" "${args_file}" || fail "Deve aplicar throttling de threads"
grep -q -- "dependency:go-offline -nsu" "${args_file}" || fail "Deve repassar argumentos do Maven"

# 2) HTTP 429 nas 2 primeiras tentativas, sucesso na 3a + limpeza de *.lastUpdated
calls_file="${tmp_dir}/calls_2"
m2_dir="${tmp_dir}/m2_2"
mkdir -p "${m2_dir}/org/springframework/boot/spring-boot-starter-parent/4.1.2"
touch "${m2_dir}/org/springframework/boot/spring-boot-starter-parent/4.1.2/spring-boot-starter-parent-4.1.2.pom.lastUpdated"
touch "${m2_dir}/org/springframework/boot/spring-boot-starter-parent/4.1.2/valid.jar"

mock_mvn="${tmp_dir}/mock-mvn-2.sh"
cat > "${mock_mvn}" <<EOF
#!/usr/bin/env sh
count=0
if [ -f "${calls_file}" ]; then
  count=\$(wc -l < "${calls_file}" | tr -d ' ')
fi
count=\$((count + 1))
echo "\$count" >> "${calls_file}"
if [ "\$count" -lt 3 ]; then
  echo "[ERROR] Could not transfer artifact org.springframework.boot:spring-boot-starter-parent:pom:4.1.2 from/to central: status code: 429, reason phrase: Too Many Requests (429)"
  exit 1
fi
echo "[INFO] BUILD SUCCESS"
exit 0
EOF
chmod +x "${mock_mvn}"

MVN_BIN="${mock_mvn}" MVN_RETRY_MAX_ATTEMPTS=5 MVN_RETRY_INITIAL_DELAY_SECONDS=0 M2_REPO_DIR="${m2_dir}" \
  sh "${RETRY_SCRIPT}" package -DskipTests >/dev/null 2>&1

assert_eq "3" "$(wc -l < "${calls_file}" | tr -d ' ')" "Deve tentar 3 vezes ate recuperar de HTTP 429"
if [[ -e "${m2_dir}/org/springframework/boot/spring-boot-starter-parent/4.1.2/spring-boot-starter-parent-4.1.2.pom.lastUpdated" ]]; then
  fail "Deve remover marcadores .lastUpdated antes do retry"
fi
if [[ ! -f "${m2_dir}/org/springframework/boot/spring-boot-starter-parent/4.1.2/valid.jar" ]]; then
  fail "Nao deve remover artefatos validos do cache Maven"
fi

# 3) Erro NAO transitorio (ex.: erro de compilacao) falha imediatamente sem retry
calls_file="${tmp_dir}/calls_3"
mock_mvn="${tmp_dir}/mock-mvn-3.sh"
cat > "${mock_mvn}" <<EOF
#!/usr/bin/env sh
echo call >> "${calls_file}"
echo "[ERROR] COMPILATION ERROR : cannot find symbol"
exit 1
EOF
chmod +x "${mock_mvn}"

set +e
MVN_BIN="${mock_mvn}" MVN_RETRY_MAX_ATTEMPTS=5 MVN_RETRY_INITIAL_DELAY_SECONDS=0 \
  sh "${RETRY_SCRIPT}" package -DskipTests >/dev/null 2>&1
rc=$?
set -e

assert_eq "1" "${rc}" "Erro nao transitorio deve preservar exit code != 0"
assert_eq "1" "$(wc -l < "${calls_file}" | tr -d ' ')" "Erro nao transitorio NAO deve fazer retry"

# 4) HTTP 429 persistente esgotando tentativas deve falhar (nao mascarar erro)
calls_file="${tmp_dir}/calls_4"
mock_mvn="${tmp_dir}/mock-mvn-4.sh"
cat > "${mock_mvn}" <<EOF
#!/usr/bin/env sh
echo call >> "${calls_file}"
echo "[ERROR] status code: 429, reason phrase: Too Many Requests (429)"
exit 1
EOF
chmod +x "${mock_mvn}"

set +e
MVN_BIN="${mock_mvn}" MVN_RETRY_MAX_ATTEMPTS=3 MVN_RETRY_INITIAL_DELAY_SECONDS=0 \
  sh "${RETRY_SCRIPT}" dependency:go-offline >/dev/null 2>&1
rc=$?
set -e

assert_eq "1" "${rc}" "HTTP 429 persistente deve falhar ao esgotar tentativas"
assert_eq "3" "$(wc -l < "${calls_file}" | tr -d ' ')" "Deve executar exatamente MAX_ATTEMPTS tentativas"

echo "[mvn-retry.test] OK: todos os 4 cenarios passaram."
