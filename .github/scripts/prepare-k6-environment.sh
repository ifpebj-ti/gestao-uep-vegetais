#!/usr/bin/env bash
set -euo pipefail

umask 077

if [[ -n "${GITHUB_RUN_ID:-}" ]]; then
  run_id="${GITHUB_RUN_ID}-${GITHUB_RUN_ATTEMPT:-1}"
else
  run_id="local-$(date +%s)-$$"
fi
safe_run_id="$(printf '%s' "${run_id}" | tr -cd '[:alnum:]-' | cut -c1-24)"
safe_run_id="${safe_run_id:-local}"
project_name="gestao-uep-homologation-load-${safe_run_id}"
frontend_port="${K6_FRONTEND_PORT:-18080}"
backend_port="${K6_BACKEND_PORT:-18081}"
mailpit_port="${K6_MAILPIT_PORT:-18082}"

random_hex() {
  openssl rand -hex 32
}

db_password="$(random_hex)"
jwt_secret="$(random_hex)"
mfa_encryption_key="$(random_hex)"
admin_password="$(random_hex)"
professor_password="$(random_hex)"
fruticultura_password="$(random_hex)"
aluno_password="$(random_hex)"

for secret in \
  "${db_password}" \
  "${jwt_secret}" \
  "${mfa_encryption_key}" \
  "${admin_password}" \
  "${professor_password}" \
  "${fruticultura_password}" \
  "${aluno_password}"; do
  echo "::add-mask::${secret}"
done

install -m 600 /dev/null .env.homologation
cat > .env.homologation <<EOF
COMPOSE_PROJECT_NAME=${project_name}
HOMOLOGATION_NETWORK=${project_name}-network
HOMOLOGATION_DB_VOLUME=${project_name}-pgdata
HOMOLOGATION_DB_NAME=gestao_uep_homologation
HOMOLOGATION_DB_USER=postgres
HOMOLOGATION_DB_PASSWORD=${db_password}
HOMOLOGATION_JWT_SECRET=${jwt_secret}
HOMOLOGATION_MFA_ENCRYPTION_KEY=${mfa_encryption_key}
HOMOLOGATION_FRONTEND_PORT=${frontend_port}
HOMOLOGATION_BACKEND_PORT=${backend_port}
HOMOLOGATION_MAILPIT_PORT=${mailpit_port}
HOMOLOGATION_FRONTEND_URL=http://127.0.0.1:${frontend_port}
HOMOLOGATION_CORS_ALLOWED_ORIGINS=http://127.0.0.1:${frontend_port}
HOMOLOGATION_GOOGLE_CLIENT_ID=
HOMOLOGATION_BACKEND_IMAGE=local/gestao-uep-backend:k6-${safe_run_id}
HOMOLOGATION_FRONTEND_IMAGE=local/gestao-uep-frontend:k6-${safe_run_id}
HOMOLOGATION_ADMIN_NAME=Admin-Homologacao-k6
HOMOLOGATION_ADMIN_EMAIL=admin.k6@belojardim.ifpe.edu.br
HOMOLOGATION_ADMIN_PASSWORD=${admin_password}
HOMOLOGATION_OLERICULTURA_NAME=Professor-Olericultura-k6
HOMOLOGATION_OLERICULTURA_EMAIL=professor.k6@belojardim.ifpe.edu.br
HOMOLOGATION_OLERICULTURA_PASSWORD=${professor_password}
HOMOLOGATION_FRUTICULTURA_NAME=Professor-Fruticultura-k6
HOMOLOGATION_FRUTICULTURA_EMAIL=fruticultura.k6@belojardim.ifpe.edu.br
HOMOLOGATION_FRUTICULTURA_PASSWORD=${fruticultura_password}
HOMOLOGATION_ALUNO_NAME=Aluno-Homologacao-k6
HOMOLOGATION_ALUNO_EMAIL=aluno.k6@discente.ifpe.edu.br
HOMOLOGATION_ALUNO_PASSWORD=${aluno_password}
EOF

if [[ -n "${GITHUB_ENV:-}" ]]; then
  cat >> "${GITHUB_ENV}" <<EOF
K6_PROJECT_NAME=${project_name}
K6_BASE_URL=http://frontend
K6_BACKEND_URL=http://backend:8080
K6_USER_EMAIL=professor.k6@belojardim.ifpe.edu.br
K6_USER_PASSWORD=${professor_password}
K6_AUTH_POOL_EMAIL_1=fruticultura.k6@belojardim.ifpe.edu.br
K6_AUTH_POOL_PASSWORD_1=${fruticultura_password}
K6_AUTH_POOL_EMAIL_2=aluno.k6@discente.ifpe.edu.br
K6_AUTH_POOL_PASSWORD_2=${aluno_password}
K6_AUTHENTICATED=true
K6_WRITE_ENABLED=true
EOF
fi

echo "[k6-env] Ambiente descartavel preparado: ${project_name}"
echo "[k6-env] Portas locais: frontend=${frontend_port}, backend=${backend_port}, mailpit=${mailpit_port}"
