#!/usr/bin/env sh
set -eu

MVN_BIN="${MVN_BIN:-mvn}"
MAX_ATTEMPTS="${MVN_RETRY_MAX_ATTEMPTS:-5}"
INITIAL_DELAY="${MVN_RETRY_INITIAL_DELAY_SECONDS:-15}"
MAX_DELAY="${MVN_RETRY_MAX_DELAY_SECONDS:-120}"
M2_REPO_DIR="${M2_REPO_DIR:-/root/.m2/repository}"

is_transient_error() {
  log_file="$1"
  grep -Eiq \
    'status code: 429|Too Many Requests|HTTP[ /][0-9.]* 429|status code: 50[234]|Service Unavailable|Bad Gateway|Gateway Timeout|Connection reset|Read timed out|Connect timed out|Temporary failure in name resolution|Could not transfer artifact.*(429|50[234]|timed out|Connection reset)' \
    "$log_file"
}

clear_last_updated_markers() {
  if [ -d "$M2_REPO_DIR" ]; then
    find "$M2_REPO_DIR" -name '*.lastUpdated' -type f -delete 2>/dev/null || true
  fi
}

attempt=1
delay="$INITIAL_DELAY"

while :; do
  log_file="$(mktemp)"
  status=0

  # Reduz paralelismo de downloads para minimizar rate limit (HTTP 429) no Maven Central
  "$MVN_BIN" \
    -B \
    -ntp \
    -Daether.connector.basic.threads=2 \
    -Dmaven.artifact.threads=2 \
    -Daether.connector.http.retryHandler.count=3 \
    "$@" >"$log_file" 2>&1 || status=$?

  cat "$log_file"

  if [ "$status" -eq 0 ]; then
    rm -f "$log_file"
    exit 0
  fi

  if [ "$attempt" -ge "$MAX_ATTEMPTS" ]; then
    echo "[mvn-retry] Falha apos ${attempt}/${MAX_ATTEMPTS} tentativa(s) (exit=${status})." >&2
    rm -f "$log_file"
    exit "$status"
  fi

  if ! is_transient_error "$log_file"; then
    echo "[mvn-retry] Erro nao transitorio detectado (exit=${status}); abortando sem retry." >&2
    rm -f "$log_file"
    exit "$status"
  fi

  rm -f "$log_file"
  clear_last_updated_markers
  echo "[mvn-retry] Falha transitoria/rate-limit (ex.: HTTP 429) na tentativa ${attempt}/${MAX_ATTEMPTS}. Aguardando ${delay}s antes de tentar novamente..." >&2
  sleep "$delay"

  attempt=$((attempt + 1))
  delay=$((delay * 2))
  if [ "$delay" -gt "$MAX_DELAY" ]; then
    delay="$MAX_DELAY"
  fi
done
