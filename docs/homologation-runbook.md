# Runbook de homologacao full-stack

Este runbook descreve a homologacao descartavel da composicao de PRs sobre a
`main` atual. O ambiente usa rede, volume, banco, imagens e credenciais locais;
nao acessa recursos de producao e nao faz push ou deploy.

## Limites de seguranca

- Crie `.env.homologation` a partir de `.env.homologation.example` e nunca o
  versione.
- Use nomes exclusivos com o prefixo `gestao-uep-homologation-` para projeto,
  rede e volume; nunca reutilize os recursos do Compose de producao.
- As credenciais dos quatro perfis sao obrigatorias e descartaveis:
  `ADMIN`, professor de `Olericultura`, professor de `Fruticultura` e `ALUNO`.
- O workflow gera senhas e JWT aleatorios, mascara valores sensiveis e nao
  publica dumps SQL, cookies, tokens ou senhas como artefatos.
- `down -v` deve ser usado somente com o projeto de homologacao validado.

## Compor PRs aprovadas

Em um checkout descartavel baseado na `main`, informe PRs abertas, nao-draft,
aprovadas e na ordem de dependencia:

```bash
bash .github/scripts/prepare-homologation.sh 228,229,230,255
```

O script captura o SHA da cabeca de cada PR, faz fetch da referencia
`pull/<numero>/head`, mescla localmente em uma branch temporaria e bloqueia
pushes por configuracao. Qualquer conflito ou mudanca de SHA interrompe a
composicao.

## Executar localmente

```bash
cp .env.homologation.example .env.homologation
set -a
source .env.homologation
set +a
bash .github/scripts/validate-homologation-env.sh
docker compose --env-file .env.homologation \
  -f docker-compose.homologation.yml config --quiet
docker compose --env-file .env.homologation \
  -f docker-compose.homologation.yml up -d --build --wait
```

O backend usa `ddl-auto=validate`, Flyway e valores explicitos de banco e JWT.
O bootstrap de perfil `homologation` cria ou valida as quatro contas, mantendo
os papeis e as UEPs esperadas; senhas com mais de 72 bytes UTF-8 sao rejeitadas.

Por padrao, os testes passam pelo proxy do frontend:

```bash
export HOMOLOGATION_BACKEND_URL="http://127.0.0.1:${HOMOLOGATION_BACKEND_PORT}"
export HOMOLOGATION_FRONTEND_URL="http://127.0.0.1:${HOMOLOGATION_FRONTEND_PORT}"
export HOMOLOGATION_API_URL="${HOMOLOGATION_FRONTEND_URL}"
export HOMOLOGATION_AUTH_EMAIL="${HOMOLOGATION_OLERICULTURA_EMAIL}"
export HOMOLOGATION_AUTH_PASSWORD="${HOMOLOGATION_OLERICULTURA_PASSWORD}"
export HOMOLOGATION_RUN_AUTH_FLOW=true
export HOMOLOGATION_CHECK_GOOGLE_NEGATIVE=true
export HOMOLOGATION_AUTHENTICATED_PROBES='/api/canteiros|200;/api/modelos-cultivo|200'
bash .github/scripts/homologation-smoke.sh
```

O professor de Fruticultura deve ser validado com a matriz da propria UEP:

```bash
export HOMOLOGATION_AUTH_EMAIL="${HOMOLOGATION_FRUTICULTURA_EMAIL}"
export HOMOLOGATION_AUTH_PASSWORD="${HOMOLOGATION_FRUTICULTURA_PASSWORD}"
export HOMOLOGATION_AUTHENTICATED_PROBES='/api/fruticultura/quadras|200;/api/turmas|200'
bash .github/scripts/homologation-smoke.sh
```

O smoke verifica frontend, healthcheck, CSRF ausente, login, `/api/auth/me`,
reload, logout, revogacao do JWT e credencial Google invalida. O cookie CSRF e
persistido apenas na obtencao do token; as demais requisicoes reutilizam o jar
sem sobrescreve-lo.

## Backup e restore controlados

O workflow cria um marcador, gera um dump somente no diretorio temporario do
runner, valida o restore em banco descartavel com `ON_ERROR_STOP` e
`single-transaction`, remove o banco de validacao, recria o volume e executa o
restore final. O marcador precisa retornar com contagem `1`.

Para uma verificacao manual, mantenha o arquivo fora dos artefatos publicados e
remova-o ao terminar:

```bash
docker compose --env-file .env.homologation \
  -f docker-compose.homologation.yml exec -T database \
  pg_dump --clean --if-exists -U "${HOMOLOGATION_DB_USER}" \
  "${HOMOLOGATION_DB_NAME}" > /tmp/homologation-database.sql

docker compose --env-file .env.homologation \
  -f docker-compose.homologation.yml exec -T database \
  psql -v ON_ERROR_STOP=1 --single-transaction \
  -U "${HOMOLOGATION_DB_USER}" "${HOMOLOGATION_DB_NAME}" \
  < /tmp/homologation-database.sql

rm -f /tmp/homologation-database.sql
```

Nunca use dump de producao nesse ambiente.

## Workflow GitHub Actions

Abra `Actions -> Full-stack Homologation -> Run workflow` e informe os numeros
das PRs aprovadas na ordem de composicao. Os inputs separam probes gerais do
perfil de Olericultura e probes especificos do perfil de Fruticultura. O job:

1. faz checkout da `main` e compoe somente PRs abertas, aprovadas e nao-draft;
2. executa `mvn --batch-mode verify -Pintegration`;
3. executa `npm ci`, audit de dependencias, lint, cobertura e build;
4. valida o Compose e inicia banco, Mailpit, backend e frontend isolados;
5. roda os smoke tests dos dois professores antes e depois do restore;
6. publica somente logs sanitizados, resumo de configuracao e resumo do
   restore, com retencao curta;
7. destrui exclusivamente os recursos de homologacao.

## Checklist de promocao

- [ ] PRs dependentes foram aprovadas e compostas sem conflito.
- [ ] `docker compose config --quiet` passou sem referencias de producao.
- [ ] Banco vazio, migrations e bootstrap dos quatro perfis passaram.
- [ ] Backend: testes unitarios e de integracao verdes.
- [ ] Frontend: audit, lint, testes com cobertura e build verdes.
- [ ] Smoke de Olericultura e Fruticultura passou antes e depois do restore.
- [ ] CSRF, login, `/me`, reload, logout e revogacao passaram.
- [ ] Nenhum dump, token, cookie, senha ou segredo foi publicado.
- [ ] Evidencias foram revisadas por QA/governanca antes do merge.

## Rollback

Se qualquer gate falhar, nao faca merge nem promocao. Preserve apenas a
evidencia sanitizada, execute `down -v --remove-orphans` com o projeto de
homologacao e descarte a branch temporaria. A producao nao e tocada por este
workflow.
