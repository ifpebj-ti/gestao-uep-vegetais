# Teste de carga com k6

Esta suite mede o comportamento dos fluxos criticos do Terrarium em um ambiente
Docker de homologacao descartavel. Ela nao deve ser executada contra producao.

## O que e medido

- carregamento do shell frontend;
- healthcheck direto do backend;
- obtencao de CSRF e login institucional por senha sintetica;
- consulta autenticada de canteiros pelo proxy frontend/backend;
- criacao autorizada de um canteiro sintetico e sua exclusao imediata.

As escritas usam identificadores com prefixo `k6-` e sao removidas na mesma
iteracao. A conta utilizada e provisionada somente pelo profile `homologation`
do Compose descartavel.

## Thresholds

O teste falha quando qualquer um destes limites e ultrapassado:

- menos de 99% dos checks passam;
- taxa de requisicoes HTTP com falha igual ou superior a 1%;
- percentil 95 de duracao acima de 800 ms;
- percentil 99 de duracao acima de 1500 ms.

Os valores sao um baseline inicial para a U2, nao uma promessa de capacidade de
producao. Uma mudanca de limite precisa ser justificada na Issue correspondente
com duracao, carga, ambiente e gargalo observado.

## Execucao local

Pre-requisitos: Docker Compose e uma arvore limpa do repositorio.

```bash
bash .github/scripts/prepare-k6-environment.sh
source .env.homologation
bash .github/scripts/validate-homologation-env.sh
docker compose --env-file .env.homologation \
  -f docker-compose.homologation.yml up -d --build --wait

mkdir -p load-test-artifacts
docker run --rm --network "${HOMOLOGATION_NETWORK}" \
  -e K6_BASE_URL=http://frontend \
  -e K6_BACKEND_URL=http://backend \
  -e K6_USER_EMAIL="${HOMOLOGATION_OLERICULTURA_EMAIL}" \
  -e K6_USER_PASSWORD="${HOMOLOGATION_OLERICULTURA_PASSWORD}" \
  -e K6_AUTHENTICATED=true \
  -e K6_WRITE_ENABLED=true \
  -e K6_RESULT_DIR=/results \
  -v "${PWD}/tests/load:/scripts:ro" \
  -v "${PWD}/load-test-artifacts:/results" \
  grafana/k6:0.55.2 run /scripts/terrarium-load.js

docker compose --env-file .env.homologation \
  -f docker-compose.homologation.yml down -v --remove-orphans
rm -f .env.homologation
```

Para um ensaio sem escrita, use `K6_WRITE_ENABLED=false`. Para testar apenas o
shell e o healthcheck, use `K6_AUTHENTICATED=false`; o modo autenticado e o modo
de escrita sao os usados pelo workflow oficial.

## CI e evidencias

`.github/workflows/load-test.yml` roda manualmente e semanalmente. O workflow
cria credenciais aleatorias, usa portas localhost, bloqueia o uso de dominio de
producao via validacao do ambiente, executa o preflight de homologacao e publica
`summary.json`, `summary.md`, o smoke e logs sanitizados como artefato. Ele nao e
um check de PR comum para evitar transformar carga em bloqueio acidental do
ciclo de desenvolvimento.

O resumo nao contem corpos de requisicao, cabecalhos, cookies, tokens ou
credenciais. O ambiente, banco, volume e rede sao removidos mesmo quando o job
falha.

O script tambem recusa URLs fora de `localhost`, `127.0.0.1`, `frontend` e
`backend` por padrao. `K6_ALLOW_NON_LOCAL=true` existe apenas para um ambiente
controlado previamente aprovado; nunca deve ser usado para apontar a carga para
producao.

## Analise de gargalos

Ao investigar uma falha, registrar na Issue:

1. commit e ambiente testados;
2. VUs, duracao e taxa de escrita;
3. p95, p99, taxa de erro e checks;
4. servico ou endpoint associado ao maior tempo;
5. hipotese, evidencia e acao corretiva ou decisao de nao corrigir.
