# Teste de carga com k6

Esta suite mede o comportamento dos fluxos criticos do Terrarium em um ambiente
Docker de homologacao descartavel. Ela **nao** deve ser executada contra
producao ou ambientes compartilhados.

## Cenarios medidos

O script `tests/load/terrarium-load.js` separa a carga em quatro cenarios
identificaveis:

1. `public_health`: carregamento do shell frontend (`GET /`) e healthcheck
   direto do backend (`GET http://backend:8080/actuator/health`).
2. `institutional_auth`: obtencao de CSRF (`GET /api/auth/csrf`), login
   institucional (`POST /api/auth/login`) e validacao de sessao
   (`GET /api/auth/me`) usando um pool de contas sinteticas descartaveis
   (`fruticultura.k6` e `aluno.k6`) com iteracoes limitadas para respeitar o
   rate limit real da aplicacao (`10 req / 15 min` por e-mail e
   `30 req / 15 min` por IP), sem enfraquecer controles de seguranca.
3. `authenticated_read`: consulta autenticada de canteiros (`GET /api/canteiros`)
   reutilizando o JWT obtido uma unica vez no `setup()` pela conta docente de
   Olericultura (`professor.k6`), permitindo escalar VUs sem acionar bloqueios
   artificiais de rate limit no login.
4. `authorized_write`: obtencao de CSRF antes de cada operacao mutavel
   (`GET /api/auth/csrf`, preservando o cookie `XSRF-TOKEN` no jar da iteracao e
   enviando o cabecalho `X-XSRF-TOKEN`), criacao de canteiro sintetico
   (`POST /api/canteiros`) com codigo exclusivo prefixado por `k6-`, renovacao
   do CSRF e desativacao imediata (`DELETE /api/canteiros/{id}?versao=...`).

As contas sao provisionadas exclusivamente pelo profile `homologation` do
Compose descartavel. `DELETE /api/canteiros/{id}` executa desativacao logica
(soft-delete); a remocao fisica completa e garantida pela destruicao do volume
PostgreSQL descartavel (`docker compose down -v`).

## Thresholds

O teste falha automaticamente quando qualquer limite global ou por cenario e
ultrapassado:

- **Globais**:
  - `checks`: `rate > 0.99`
  - `http_req_failed`: `rate < 0.01`
  - `http_req_duration`: `p(95) < 800 ms` e `p(99) < 1500 ms`
- **`public_health`**: `checks > 99%`, `http_req_failed < 1%`, `p(95) < 500 ms`,
  `p(99) < 1000 ms`, throughput `http_reqs > 1 req/s`.
- **`institutional_auth`**: `checks > 99%`, `http_req_failed < 1%`,
  `p(95) < 1000 ms`, `p(99) < 2000 ms`, throughput `http_reqs > 0.02 req/s`
  (limitado intencionalmente pelo rate limit real de login).
- **`authenticated_read`**: `checks > 99%`, `http_req_failed < 1%`,
  `p(95) < 800 ms`, `p(99) < 1500 ms`, throughput `http_reqs > 1 req/s`.
- **`authorized_write`**: `checks > 99%`, `http_req_failed < 1%`,
  `p(95) < 1000 ms`, `p(99) < 2000 ms`, throughput `http_reqs > 0.5 req/s`.

Esses valores sao um baseline inicial para ambiente descartavel, **nao** uma
comprovacao de capacidade de producao. Qualquer ajuste de limite exige
justificativa na Issue com duracao, carga, ambiente e gargalo observado.

## Execucao local

Pre-requisitos: Docker com Docker Compose ativo e arvore limpa do repositorio.

```bash
bash .github/scripts/prepare-k6-environment.sh
set -a
source .env.homologation
set +a
bash .github/scripts/validate-homologation-env.sh
docker compose --env-file .env.homologation \
  -f docker-compose.homologation.yml up -d --build --wait

mkdir -p load-test-artifacts
export K6_USER_EMAIL="${HOMOLOGATION_OLERICULTURA_EMAIL}"
export K6_USER_PASSWORD="${HOMOLOGATION_OLERICULTURA_PASSWORD}"
export K6_AUTH_POOL_EMAIL_1="${HOMOLOGATION_FRUTICULTURA_EMAIL}"
export K6_AUTH_POOL_PASSWORD_1="${HOMOLOGATION_FRUTICULTURA_PASSWORD}"
export K6_AUTH_POOL_EMAIL_2="${HOMOLOGATION_ALUNO_EMAIL}"
export K6_AUTH_POOL_PASSWORD_2="${HOMOLOGATION_ALUNO_PASSWORD}"

export LOAD_VUS=5
export LOAD_DURATION=1m

docker run --rm --network "${HOMOLOGATION_NETWORK}" \
  --user "$(id -u):$(id -g)" \
  --cpus=1 \
  --memory=512m \
  -e K6_BASE_URL=http://frontend \
  -e K6_BACKEND_URL=http://backend:8080 \
  -e K6_USER_EMAIL \
  -e K6_USER_PASSWORD \
  -e K6_AUTH_POOL_EMAIL_1 \
  -e K6_AUTH_POOL_PASSWORD_1 \
  -e K6_AUTH_POOL_EMAIL_2 \
  -e K6_AUTH_POOL_PASSWORD_2 \
  -e K6_AUTHENTICATED=true \
  -e K6_WRITE_ENABLED=true \
  -e LOAD_VUS \
  -e LOAD_DURATION \
  -e K6_RESULT_DIR=/results \
  -v "${PWD}/tests/load:/scripts:ro" \
  -v "${PWD}/load-test-artifacts:/results" \
  grafana/k6:0.55.2 run /scripts/terrarium-load.js

docker compose --env-file .env.homologation \
  -f docker-compose.homologation.yml down -v --remove-orphans
rm -f .env.homologation
```

Observacoes de seguranca do comando local:

- As senhas sao herdadas do ambiente (`-e K6_USER_PASSWORD`), nunca passadas
  como argumento literal na linha de comando do `docker run`.
- `--user "$(id -u):$(id -g)"` garante permissao de escrita em
  `load-test-artifacts/` para o container nao-root `grafana/k6:0.55.2`.
- Para um ensaio sem escrita, use `K6_WRITE_ENABLED=false`. Para testar apenas
  `public_health`, use `K6_AUTHENTICATED=false`.

## CI e evidencias

`.github/workflows/load-test.yml` executa via `workflow_dispatch` e agendamento
semanal (`schedule`), nunca como check bloqueante de PR comum. O workflow:

- valida VUs (`1..50`) e duracao (`<= 10m`);
- gera segredos criptograficos separados (incluindo `HOMOLOGATION_JWT_SECRET` e
  `HOMOLOGATION_MFA_ENCRYPTION_KEY` independentes) em `.env.homologation` com
  permissao `0600`;
- valida o ambiente descartavel (bloqueando dominio de producao), sobe o stack
  isolado e executa o preflight smoke;
- executa o k6 contra `http://frontend` e `http://backend:8080`;
- captura e sanitiza os logs dos servicos (incluindo campos JSON, `senha`,
  `Set-Cookie`, `Authorization` e JWTs) **antes** do upload do artefato;
- publica `summary.json`, `summary.md`, `preflight-smoke.txt` e
  `homologation-logs.txt` com retencao de 14 dias (nunca `.env.homologation`);
- destroi rede, volume e containers descartaveis mesmo em falha (`if: always()`).

O script recusa URLs fora de `localhost`, `127.0.0.1`, `frontend` e `backend`
por padrao. `K6_ALLOW_NON_LOCAL=true` existe apenas para ambientes controlados
previamente aprovados e nunca deve apontar para producao.

## Limitacoes e analise de gargalos

- Os resultados refletem um ambiente Docker isolado em host unico ou runner da
  CI e **nao** comprovam capacidade de producao.
- **Status atual da execucao**: a execucao real da imagem `grafana/k6:0.55.2`
  ainda precisa ser concluida em um host com Docker ativo e acesso ao Docker
  Hub (ou via disparo manual de `k6 Load Test` na CI) para gerar o baseline
  medido. Nenhum gargalo ou metrica foi estimado artificialmente.

Apos a primeira execucao controlada (e a cada regressao), registrar na Issue
#289:

1. commit, runner/host e configuracao (VUs, duracao, cenarios ativos);
2. throughput (`req/s`), `p95`, `p99`, taxa de erro e checks por cenario;
3. servico ou endpoint responsavel pela maior latencia ou erro;
4. causa raiz evidenciada pelos logs/metricas;
5. plano de acao objetivo (responsavel, correcao proposta e criterio de reteste).
