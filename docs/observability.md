# Observabilidade operacional

## Objetivo e limites

Este stack fornece sinais operacionais para diagnosticar disponibilidade,
latencia, erros HTTP, saude do PostgreSQL e correlacao de requisicoes. Ele nao
substitui a auditoria administrativa (Issue #243) e nao deve receber senha,
token, cookie, corpo de requisicao, query string ou dados pessoais
desnecessarios.

O overlay e estritamente opcional (`ENABLE_OBSERVABILITY=true`). Com o compose
base (`ENABLE_OBSERVABILITY=false` ou ausente) e `OTEL_SDK_ENABLED=false`, a
aplicacao continua funcionando sem dependencia de Prometheus, Grafana ou Tempo.

## Arquitetura, redes e portas

### Componentes e fluxos

- **Backend (Spring Boot Actuator + Micrometer + OpenTelemetry)**:
  - exporta `/actuator/health`, `/actuator/metrics` e `/actuator/prometheus`
    (com histogramas `http_server_requests_seconds_bucket` habilitados);
  - envia traces via OTLP HTTP para `http://tempo:4318/v1/traces` quando
    `OTEL_SDK_ENABLED=true` (amostragem inicial `OTEL_TRACES_SAMPLER_ARG=0.1`,
    10%);
  - falhas de comunicacao com o Tempo nao interrompem requisicoes HTTP.
- **Prometheus (`prom/prometheus:v3.5.0`)**:
  - coleta `backend:8080/actuator/prometheus`, `postgres-exporter:9187` e
    probes Blackbox (`http://caddy:8088/healthz`, `http://frontend/`,
    `http://backend:8080/actuator/health`);
  - avalia `observability/prometheus/alerts.yml` e envia alertas ao
    Alertmanager.
- **Blackbox Exporter (`prom/blackbox-exporter:v0.27.0`)**:
  - executa probes HTTP `200` somente em rotas de saude/homepage, sem acessar
    rotas administrativas;
  - sonda o Caddy pela porta interna `8088` (`/healthz`), nao publicada no host.
- **PostgreSQL Exporter (`quay.io/prometheuscommunity/postgres-exporter:v0.17.1`)**:
  - conecta-se ao PostgreSQL 16 usando usuario exclusivo de observabilidade
    (`obs_exporter` por padrao), com role `pg_monitor` e **sem** permissao de
    superusuario, leitura ou escrita nas tabelas de negocio.
- **Tempo (`grafana/tempo:2.8.2`)**: recebe traces OTLP HTTP na porta interna
  `4318` e serve consultas ao Grafana na porta interna `3200`.
- **Alertmanager (`prom/alertmanager:v0.28.1`)**: agrupa alertas por
  `alertname` e `severity`, expande `ALERTMANAGER_WEBHOOK_URL` em tempo de
  execucao e envia estados novos e resolvidos (`send_resolved: true`).
- **Grafana (`grafana/grafana:12.0.1`)**: autenticacao obrigatoria
  (`GF_AUTH_ANONYMOUS_ENABLED=false`, `GF_USERS_ALLOW_SIGN_UP=false`),
  datasources `Prometheus` e `Tempo` e dashboard `Terrarium - Visao operacional`
  provisionados automaticamente em `/etc/grafana/dashboards` (read-only).

### Isolamento de redes e portas

| Rede Docker | Tipo | Servicos conectados |
|---|---|---|
| `app-network` (`gestao-uep-network`) | `bridge` | `caddy`, `frontend`, `backend`, `database`, `mailpit` |
| `observability-network` (`gestao-uep-observability`) | `bridge` | `prometheus`, `alertmanager`, `blackbox-exporter`, `postgres-exporter`, `tempo`, `grafana`, `backend`, `frontend`, `caddy` |
| `observability-db-network` (`gestao-uep-observability-db`) | `bridge` (`internal: true`) | **Apenas `database` e `postgres-exporter`** |

- O `database` **nao** participa da `observability-network`: Grafana, Tempo,
  Alertmanager, Prometheus e Blackbox nao alcancam a porta `5432`.
- Nenhuma porta de exporter, Tempo, Alertmanager ou porta `8088` do Caddy e
  publicada no host.
- Apenas Grafana (`127.0.0.1:${GRAFANA_PORT:-3000}:3000`) e Prometheus
  (`127.0.0.1:${PROMETHEUS_PORT:-9090}:9090`) escutam em loopback local.
- Nenhum container monta `/var/run/docker.sock`.
- O Caddy preserva o prefixo `/api` ao encaminhar para `backend:8080`: por isso
  `/api/actuator/*` continua bloqueado com HTTP `403`, e `/actuator/*` cai no
  frontend Nginx (SPA), nunca alcancando o Actuator do backend.

## Variaveis obrigatorias e provisionamento do PostgreSQL Exporter

Quando o overlay esta habilitado, as seguintes variaveis sao obrigatorias no
`.env` (sem fallback inseguro; o Compose falha se estiverem ausentes):

```dotenv
ENABLE_OBSERVABILITY=true
GRAFANA_ADMIN_PASSWORD=uma-senha-forte-e-unica
ALERTMANAGER_WEBHOOK_URL=https://seu-canal-interno.example/alertas
POSTGRES_EXPORTER_USER=obs_exporter
POSTGRES_EXPORTER_PASS=uma-senha-forte-exclusiva-para-o-exporter
PROMETHEUS_PORT=9090
GRAFANA_PORT=3000
```

Gere senhas exclusivas com `openssl rand -hex 24`. **Nunca** reutilize
`DB_USER`/`DB_PASS` no `postgres-exporter`.

### Provisionar ou rotacionar o usuario `obs_exporter`

Com o servico `database` em execucao e as variaveis acima definidas no `.env`:

```bash
set -a
source .env
set +a
bash observability/postgres/provision-exporter-user.sh
```

O script e idempotente: cria (ou atualiza a senha de) `obs_exporter` com
`LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE INHERIT`, concede apenas
`pg_monitor` e `CONNECT` no banco configurado e revoga privilegios em
tabelas/sequencias do schema `public`. Para rotacionar a senha, atualize
`POSTGRES_EXPORTER_PASS` no `.env`, execute o script novamente e recrie o
container `postgres-exporter`:

```bash
docker compose --env-file .env \
  -f docker-compose.yml \
  -f docker-compose.observability.yml \
  up -d --force-recreate postgres-exporter
```

## Ativacao, acesso e desativacao (rollback)

### Ativar localmente ou na VM

```bash
docker compose --env-file .env \
  -f docker-compose.yml \
  -f docker-compose.observability.yml config --quiet

docker compose --env-file .env \
  -f docker-compose.yml \
  -f docker-compose.observability.yml up -d
```

Na VM Oracle, `.github/workflows/deploy-oracle.yml` valida `ENABLE_OBSERVABILITY`
explicitamente (`true`, `false` ou vazio; qualquer outro valor interrompe o
deploy) e inclui `docker-compose.observability.yml` apenas quando igual a
`true`.

Acesse Grafana e Prometheus na VM exclusivamente via tunel SSH:

```bash
ssh -N -L 3000:127.0.0.1:3000 -L 9090:127.0.0.1:9090 usuario@host
```

### Desativar / Rollback sem afetar banco nem aplicacao

1. Defina `ENABLE_OBSERVABILITY=false` no `.env`.
2. Reaplique apenas o compose base com `--remove-orphans`:

```bash
docker compose --env-file .env -f docker-compose.yml up -d --remove-orphans
```

Isso remove somente os containers de observabilidade e preserva intactos os
volumes nomeados (`pgdata`, `prometheus_data`, `tempo_data`, `grafana_data`,
`alertmanager_data`).

## Correlacao de logs e traces

- `RequestIdFilter` (`@Order(Ordered.HIGHEST_PRECEDENCE + 2)`) executa dentro
  do escopo de `ServerHttpObservationFilter` (`HIGHEST_PRECEDENCE + 1`).
- `RequestId.validarOuGerar` aceita apenas UUID valido no header `X-Request-Id`
  (bloqueando injecao de log/CRLF) e gera um novo UUID quando ausente ou
  invalido.
- O padrao de log registra `requestId`, `traceId`, `spanId`, metodo, padrao de
  rota, status e duracao, sem tokens, senhas, cookies, corpos ou query strings.

## Dashboard, alertas e interpretacao

O dashboard `Terrarium - Visao operacional` (`uid: terrarium-overview`) exibe:
- scrape do backend (`up{job="backend"}`), health probe do backend
  (`probe_success{instance="http://backend:8080/actuator/health"}`), probe do
  frontend (`probe_success{instance="http://frontend/"}`) e probe interno do
  Caddy (`probe_success{instance="http://caddy:8088/healthz"}`);
- taxa de requisicoes/s (`http_server_requests_seconds_count`), taxa de 5xx/s,
  latencia p95 (`histogram_quantile(0.95, sum by (le) (rate(http_server_requests_seconds_bucket[5m])))`)
  e saude do banco (`pg_up`).

Regras em `observability/prometheus/alerts.yml`:
- `BackendMetricsUnavailable` (`up{job="backend"} == 0` por `2m`, critical);
- `BackendHealthUnavailable` (`probe_success{instance="http://backend:8080/actuator/health"} == 0` por `2m`, critical);
- `FrontendUnavailable` (`probe_success{instance="http://frontend/"} == 0` por `2m`, critical);
- `PublicProxyUnavailable` (`probe_success{instance="http://caddy:8088/healthz"} == 0` por `2m`, critical);
- `DatabaseExporterUnavailable` (`pg_up == 0 or up{job="postgres"} == 0` por `2m`, critical);
- `BackendHigh5xxRate` (taxa 5xx > 5% com pelo menos 3 respostas 5xx em 5m, por `5m`, warning);
- `BackendHighP95Latency` (p95 > 1s com trafego ativo em 5m, por `5m`, warning).

**Procedimento inicial ao receber alerta**: confirmar o alerta no Grafana/Prometheus,
identificar o `requestId` e `traceId` na janela UTC, consultar `docker compose ps`
e logs sanitizados e checar o ultimo deploy. Nao reiniciar o banco nem remover
volumes antes de preservar evidencias.

## Validacao automatizada

- **Validacao estatica e de seguranca (CI)**:
  ```bash
  bash .github/scripts/tests/observability-stack.test.sh
  ```
- **Validacao de integracao em Docker descartavel (local/runner com Docker)**:
  ```bash
  bash .github/scripts/tests/observability-runtime-smoke.sh
  ```

## Retencao, rotacao, backup e limitacoes conhecidas

- **Rotacao de logs Docker**: `json-file` com `max-size: 10m` e `max-file: 5`
  em todos os servicos (aplicacao e observabilidade).
- **Retencao**: Prometheus `15d` (`prometheus_data`); Tempo `168h` / 7 dias
  (`tempo_data`); Grafana e Alertmanager persistidos em `grafana_data` e
  `alertmanager_data`.
- **Rotacao de credenciais**: rotacione `GRAFANA_ADMIN_PASSWORD`,
  `ALERTMANAGER_WEBHOOK_URL` e `POSTGRES_EXPORTER_PASS` periodicamente ou em
  incidentes (para o exporter, execute `provision-exporter-user.sh` e recrie o
  container).
- **Backup**: inclua `grafana_data` e `prometheus_data` na rotina operacional
  de backup da VM quando o overlay estiver ativo.
- **Limitacoes conhecidas**:
  - Os traces e metricas nao sao enviados para servicos SaaS externos; tudo
    permanece local na VM/Docker.
  - A entrega real de notificacoes no `ALERTMANAGER_WEBHOOK_URL` de producao
    depende de um endpoint receptor configurado pela equipe na VM (os testes
    automatizados validam a configuracao via `amtool` sem disparar webhooks
    externos).
