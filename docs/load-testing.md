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

## Baseline inicial medido (Run #2 — execucao local em Docker)

Os dados abaixo correspondem a uma **execucao local em Docker Desktop** sobre o
commit `14c69a1` da branch `codex/issue-289-k6-load-test` (nao se trata de
execucao na CI):

- **Ambiente e imagem**: stack descartavel `docker-compose.homologation.yml` em
  Docker Desktop local, imagem `grafana/k6:0.55.2` (`--cpus=1 --memory=512m`).
- **Configuracao efetiva**: `LOAD_VUS=5`, `LOAD_DURATION=1m`,
  `K6_AUTHENTICATED=true`, `K6_WRITE_ENABLED=true` (`5` VUs em `public_health`
  e `authenticated_read`, `3` VUs em `authorized_write`, `2` VUs / `8`
  iteracoes em `institutional_auth`).
- **Volume e integridade**:
  - `86.423` requisicoes HTTP totais (`1.423,93 req/s`);
  - `49.449` iteracoes completas e `0` iteracoes interrompidas;
  - `0` erros HTTP (`0%`);
  - `136.510` checks aprovados e `0` reprovados (`100%`);
  - `24/24` thresholds globais e por cenario aprovados (`exit code 0`);
  - `312` respostas `POST /api/canteiros` com HTTP `201` e `312` respostas
    `DELETE /api/canteiros/{id}` com HTTP `204` (`0` respostas `DELETE` `403`);
  - `0` registros `K6-*` ativos no PostgreSQL antes do teardown (`312`
    desativados logicamente);
  - `0` containers, redes e volumes residuais apos `docker compose down -v` e
    remocao de `.env.homologation`.

### Resultados por cenario

| Cenario | Requisicoes | req/s | p95 | p99 | Erros |
|---|---:|---:|---:|---:|---:|
| Global | 86.423 | 1.423,93 | 34,18 ms | 58,77 ms | 0% |
| `public_health` | 72.040 | 1.186,95 | 11,40 ms | 49,82 ms | 0% |
| `institutional_auth` | 24 | 0,40 | 197,38 ms | 198,45 ms | 0% |
| `authenticated_read` | 13.109 | 215,99 | 57,55 ms | 76,39 ms | 0% |
| `authorized_write` | 1.248 | 20,56 | 56,95 ms | 69,27 ms | 0% |

### Origem da diferenca de duas requisicoes (`86.421` vs. `86.423`)

A soma das requisicoes atribuidas aos quatro cenarios nomeados e `86.421`
(`72.040 + 24 + 13.109 + 1.248`), enquanto o total global reportado pelo k6 e
`86.423`. As **duas requisicoes adicionais** sao executadas na funcao de ciclo
de vida `setup()` antes do inicio dos cenarios:

1. `GET /api/auth/csrf` (obtencao do token/cookie CSRF inicial);
2. `POST /api/auth/login` (obtencao do JWT reutilizado em `authenticated_read`
   e `authorized_write`).

Essas duas chamadas entram na metrica global `http_reqs`, mas nao pertencem a
nenhum dos quatro cenarios nomeados.

## Analise de desempenho e gargalos

### Observacoes comprovadas

- **Latencias medidas**: todos os cenarios permaneceram dentro dos thresholds
  iniciais, com `p95` global de `34,18 ms` e `p99` global de `58,77 ms`.
  `institutional_auth` apresentou a maior latencia unitaria (`p95 197,38 ms`,
  `p99 198,45 ms`; nos logs do backend, `POST /api/auth/login` variou de
  `99 ms` a `396 ms`).
- **Throughput e erros**: o ensaio sustentou `1.423,93 req/s` globais com `0%`
  de erros HTTP e `100%` dos checks aprovados (`136.510/136.510`).
- **Escrita e exclusao logica**: `312/312` criacoes (`POST 201`) e `312/312`
  desativacoes (`DELETE 204`) concluiram com renovacao de CSRF e sem colisoes
  de codigo `K6-*`.
- **Diferenca entre backend e k6**: em `GET /api/canteiros`, o `p95` registrado
  nos logs do backend foi `22 ms` (`max 267 ms`), enquanto a medicao ponta a
  ponta no k6 foi `57,55 ms` (`p99 76,39 ms`); a diferenca foi observada e sua
  origem ainda precisa ser isolada.

### Hipoteses nao comprovadas

Os pontos abaixo **nao** foram comprovados como gargalos nesta carga leve e
demandam medicao dedicada antes de qualquer conclusao ou mudanca de codigo:

- custo de CPU do `BCryptPasswordEncoder` na autenticacao sob maior
  concorrencia;
- possivel contencao no pool de conexoes HikariCP em cargas mais altas;
- locks e custo de consultas SQL (`canteiros`, `fichas`, `responsaveis`) com
  massa de dados proxima a producao;
- contencao de CPU e memoria entre backend, PostgreSQL, Nginx e k6 no mesmo
  host;
- efeitos de warm-up e compilacao JIT nos primeiros segundos apos subida do
  container;
- overhead de proxy reverso, rede Docker e enfileiramento sob alto volume de
  requisicoes de `public_health`.

## Limitacoes do experimento

- Duracao curta de apenas `1` minuto.
- Carga leve: `5` VUs principais (`public_health` e `authenticated_read`), `3`
  VUs de escrita (`authorized_write`) e `2` VUs de autenticacao.
- Amostra estatisticamente reduzida no cenario `institutional_auth` (`24`
  requisicoes / `8` logins), limitada intencionalmente pelo rate limit real.
- Banco PostgreSQL recem-criado com volume minimo de dados sinteticos (apenas
  seed inicial + registros transitorios `K6-*`).
- Execucao em ambiente local unico (Docker Desktop), com recursos compartilhados
  entre gerador de carga e aplicacao.
- Ausencia de teste de saturacao ou descoberta de ponto de ruptura.
- Os resultados **nao** representam capacidade maxima nem comprovam desempenho
  de producao.

## Plano de acao

| Observacao | Evidencia | Hipotese | Investigacao necessaria | Prioridade | Criterio de conclusao |
|---|---|---|---|---|---|
| `institutional_auth` apresenta a maior latencia unitaria (`p95 197,38 ms`, `p99 198,45 ms`; amostra de 24 reqs) | `summary.json` e logs do backend (`POST /api/auth/login`: `99–396 ms`) | Custo esperado de BCrypt + escrita de bucket de rate limit sob CPU compartilhada | Avaliar latencia de login com pool ampliado de contas descartaveis (respeitando rate limit) e telemetria de CPU | Media | Relatorio comparando o novo ensaio com o baseline, causa da latencia evidenciada e eventuais novos limites aprovados explicitamente na Issue |
| Diferenca observada entre `p95` no backend (`22 ms`) e no k6 (`57,55 ms`) em `GET /api/canteiros` | Comparacao entre `homologation-logs.txt` e `summary.json` sob `1.423,93 req/s` | Possivel contribuicao de proxy reverso, rede Docker, enfileiramento ou gerador de carga (`--cpus=1`), ainda nao isolada | Isolar a origem da diferenca comparando metricas por camada (backend, proxy e cliente k6) em ensaio controlado | Media | Origem da diferenca identificada com evidencias objetivas, registrada na Issue e aderente aos thresholds vigentes da suite |
| Banco descartavel contem volume minimo de dados durante o ensaio | `docker-compose.homologation.yml` sobe volume PostgreSQL vazio + seed inicial | Consultas SQL e locks em `GET`/`POST /api/canteiros` podem degradar com maior cardinalidade | Executar ensaio controlado com massa sintetica maior de canteiros e fichas e inspecionar planos de consulta | Media | Comparacao documentada contra o baseline, evidencias de planos/indices avaliados e conformidade com os thresholds vigentes (ou aprovacao explicita de ajuste) |
| Ensaio baseline durou apenas `1` minuto com `5` VUs | Configuracao da Run #2 (`LOAD_VUS=5`, `LOAD_DURATION=1m`) | Efeitos de warm-up/JIT, GC ou vazamento de recursos podem surgir apenas em regime prolongado | Executar ensaio controlado mais longo (ex.: `5m`–`10m`) dentro dos limites do workflow | Media | Evolucao temporal de latencia e erros comparada ao baseline, sem degradacao progressiva nao explicada e dentro dos thresholds vigentes |
| Ausencia de telemetria de CPU e memoria dos containers durante a carga | Run #2 coletou metricas HTTP e logs, sem serie temporal de `docker stats` | Contencao de CPU/RAM entre Tomcat, PostgreSQL, Nginx e k6 pode mascarar gargalos reais | Coletar uso de CPU, memoria e pool HikariCP durante execucao controlada | Media | Recurso limitante identificado com evidencias de telemetria e correlacionado as metricas do baseline |
| Linha de base curta, sem telemetria de recursos e com massa pequena | Execução k6 CI #49207451842, artefatos `summary.md` e `summary.json` | A execução de 1 minuto não identifica capacidade máxima nem gargalos de CPU/memória | Fazer ensaios mais longos e coletar CPU/memória e pool HikariCP, com ambiente descartável e limites aprovados | Média | Resultados comparáveis por cenário, telemetria correlacionada e nenhuma degradação progressiva sem explicação |

## Situacao atual da CI

O workflow `.github/workflows/load-test.yml` já foi executado com sucesso no
GitHub Actions: [execução #49207451842](https://github.com/ifpebj-ti/gestao-uep-vegetais/actions/runs/49207451842),
em runner Linux e Compose descartável. Configuração: duração de 1 minuto, 5 VUs
principais, 3 VUs de escrita e autenticação limitada pelo rate limit real.

| Cenário | Requisições | req/s | p95 | p99 | Erros |
|---|---:|---:|---:|---:|---:|
| Global | 127.042 | 2.097,24 | 18,07 ms | 30,78 ms | 0% |
| `public_health` | 108.060 | 1.783,88 | 8,28 ms | 14,88 ms | 0% |
| `institutional_auth` | 24 | 0,40 | 310,66 ms | 332,72 ms | 0% |
| `authenticated_read` | 17.684 | 291,93 | 32,22 ms | 53,85 ms | 0% |
| `authorized_write` | 1.272 | 21,00 | 42,04 ms | 74,10 ms | 0% |

Todos os 24 thresholds passaram; a taxa de checks foi 100%. Os artefatos
`summary.md` e `summary.json` foram publicados pela execução. A autenticação
tem amostra pequena (8 logins) por desenho, respeitando o rate limit. Esta
medição não é teste de saturação, não representa capacidade de produção e não
prova que os mesmos valores se repetirão em outros hosts ou versões.

## Registro de futuras investigacoes

A cada nova execucao ou regressao relevante, registrar na Issue #289:

1. commit, runner/host e configuracao (`LOAD_VUS`, `LOAD_DURATION`, cenarios);
2. throughput (`req/s`), `p95`, `p99`, taxa de erro e checks por cenario;
3. servico ou endpoint associado a maior latencia ou erro;
4. causa raiz evidenciada por logs e metricas;
5. plano de acao objetivo (prioridade, investigacao/correcao e criterio de
   conclusao).
