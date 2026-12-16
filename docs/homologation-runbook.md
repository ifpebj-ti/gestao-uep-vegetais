# Runbook de homologacao full-stack

Este runbook descreve a homologacao descartavel da `main` limpa por padrao,
com composicao opcional de PRs aprovadas antes do merge. O ambiente usa rede,
volume, banco, imagens e credenciais locais; nao acessa recursos de producao e
nao faz push ou deploy.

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

## Modos de execução

O workflow testa a `main` limpa por padrão. Isso evita depender de uma PR que
já tenha sido mesclada ou fechada. No GitHub Actions, deixe `pull_requests`
vazio para esse modo.

Quando for necessário testar uma composição antes do merge, informe somente
PRs abertas, não-draft, aprovadas e na ordem de dependência:

```bash
bash .github/scripts/prepare-homologation.sh <PR_1>,<PR_2>
```

Nesse caso, informe a mesma lista no input `pull_requests` do workflow
`Full-stack Homologation`. A composição é opcional; as validações de review,
SHA e conflito continuam obrigatórias.

O script consulta o PR pela API REST e percorre todas as páginas de reviews.
Para aceitar uma PR, exige pelo menos um review `APPROVED` ativo, da review
mais recente daquele revisor, associado exatamente ao SHA HEAD atual; um
`CHANGES_REQUESTED` ativo mais recente bloqueia a composição. O script captura
esse SHA, busca a referência `pull/<numero>/head`, confere que o objeto buscado
tem o mesmo OID e, imediatamente antes de cada merge, consulta novamente o PR e
as reviews. O merge usa o OID imutável, nunca a referência móvel. Qualquer erro
da API, resposta incompleta, mudança de SHA ou conflito interrompe a composição.

Há uma janela residual inevitável: a API do GitHub não oferece uma operação
atômica que bloqueie alterações no PR/reviews e faça o merge local. Uma mudança
após a validação final não altera o OID mesclado, que continua sendo o SHA
exatamente aprovado na última observação, mas não é possível garantir que a
aprovação permaneça ativa até o instante seguinte ao merge. A execução falha
fechada sempre que a mudança é observada antes do merge.

Os cenários de aprovação/SHA e paginação podem ser executados sem chamadas reais
à API com:

```bash
bash .github/scripts/tests/prepare-homologation.test.sh
```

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

### Contas provisórias para demonstração

O mesmo bootstrap fornece quatro contas para demonstração local:

| Perfil | Variável de e-mail | UEP | Observação |
|---|---|---|---|
| Administrador | `HOMOLOGATION_ADMIN_EMAIL` | — | acesso administrativo do ambiente descartável |
| Professor de Vegetais | `HOMOLOGATION_OLERICULTURA_EMAIL` | `olericultura` | corresponde à UEP de Olericultura |
| Professor de Fruticultura | `HOMOLOGATION_FRUTICULTURA_EMAIL` | `fruticultura` | acesso restrito à UEP de Fruticultura |
| Aluno | `HOMOLOGATION_ALUNO_EMAIL` | — inicialmente | pode seguir o fluxo de entrada em turma |

Para uma demonstração manual, substitua no arquivo local `.env.homologation`
as quatro variáveis `HOMOLOGATION_*_PASSWORD` por senhas fáceis, porém com pelo
menos 16 caracteres. Não versione esse arquivo, não reutilize essas senhas em
produção e não publique credenciais em Issues, PRs, logs ou artefatos. A CI não
usa essas senhas: ela gera valores aleatórios a cada execução.

O bootstrap é idempotente e falha fechado se uma conta já existente tiver papel,
UEP ou estado incompatível. Ele só é carregado pelo perfil Spring
`homologation`; o Compose padrão e o perfil `prod` não criam essas contas.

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

O workflow grava um marcador e cria registros descartáveis relacionados nas
tabelas reais de `usuarios`, `canteiros`, `fichas_campo`,
`canteiro_responsaveis`, `quadras_pomar`, `quadra_pomar_culturas`,
`quadra_pomar_responsaveis`, `plantas_pomar`, `manejos_pomar`, `turmas` e
`turma_alunos`. O aluno fixture extra de Fruticultura fica desativado e não é
usado para autenticação. Esses dados exercitam FKs e vínculos das duas UEPs.

O [homologation-db-integrity.sh](../.github/scripts/homologation-db-integrity.sh)
centraliza o ciclo de backup, validação, restore e comparação contra o
container `database` validado do projeto de homologação. Todos os comandos
abaixo assumem `.env.homologation` carregado no shell (`set -a; source
.env.homologation; set +a`) e nomes descartáveis válidos.

### Como executar o backup

```bash
run_id="$(date +%s)"
marker="homologation-${run_id}"
dump_file="/tmp/homologation-${run_id}.dump"
snapshot_file="/tmp/homologation-${run_id}.snapshot.tsv"

bash .github/scripts/homologation-db-integrity.sh seed-marker \
  "${HOMOLOGATION_DB_NAME}" "${marker}"

bash .github/scripts/homologation-db-integrity.sh seed-fixture \
  "${HOMOLOGATION_DB_NAME}" "${run_id}" \
  "${HOMOLOGATION_OLERICULTURA_EMAIL}" \
  "${HOMOLOGATION_FRUTICULTURA_EMAIL}" \
  "${HOMOLOGATION_ALUNO_EMAIL}"

bash .github/scripts/homologation-db-integrity.sh backup \
  "${HOMOLOGATION_DB_NAME}" "${dump_file}" "${snapshot_file}" "${marker}"
```

O comando `backup` executa `pg_dump --format=custom --no-owner --no-privileges
--compress=6`, recusa sobrescrever arquivos já existentes (inclusive com
publicação atômica via `ln`), gera o snapshot determinístico antes do dump,
exige arquivo não vazio e valida o índice do archive. No CI, `dump_file` e
`snapshot_file` ficam em `runner.temp` e nunca são enviados como artefatos.

### Como validar o arquivo de backup

```bash
bash .github/scripts/homologation-db-integrity.sh validate-archive "${dump_file}"
```

Confirma que o arquivo existe, não está vazio, é um archive PostgreSQL custom
legível por `pg_restore --list` e contém entradas restauráveis no índice TOC.

### Como executar o restore

```bash
validation_db="${HOMOLOGATION_DB_NAME}_restore_validation_${run_id}"

bash .github/scripts/homologation-db-integrity.sh restore-verify \
  "${HOMOLOGATION_DB_NAME}" "${validation_db}" \
  "${dump_file}" "${snapshot_file}" "${marker}"
```

O restore cria um banco novo com nome
`<origem>_restore_validation_<sufixo>` (respeitando o limite de 63 bytes do
PostgreSQL) e **falha se o destino já existir**; não executa `DROP DATABASE`,
`--clean` nem recria o volume. O `pg_restore` roda com `--exit-on-error
--single-transaction --no-owner --no-privileges`. Após a equivalência, o
backend pode ser apontado para `HOMOLOGATION_APP_DB_NAME="${validation_db}"` e
revalidado pelos smoke tests.

### Como comparar os dados

```bash
bash .github/scripts/homologation-db-integrity.sh compare \
  "${validation_db}" "${snapshot_file}" "${marker}"
```

Recalcula o snapshot completo do banco informado, valida o marcador e compara
byte a byte com o snapshot privado gerado antes do backup.

Para provar que a comparação vai além do marcador, o workflow também restaura
uma segunda cópia isolada (`<validation_db>_tamper`), altera uma observação
fixture em `fichas_campo` e exige que `compare` falhe por divergência enquanto
o marcador continua presente.

### Verificações realizadas automaticamente

- **Contexto e isolamento**: valida prefixo `gestao-uep-homologation-`, labels
  do container `database` no Compose, nome permitido de origem/destino, limite
  de 63 bytes, papel `primary` (`pg_is_in_recovery() = false`) e
  `current_database()`.
- **Integridade do arquivo**: recusa sobrescrita de backups/snapshots, rejeita
  arquivos ausentes ou vazios e exige `pg_restore --list` válido com entradas
  restauráveis.
- **Execução segura no PostgreSQL**: consultas `psql` usam `-X -v ON_ERROR_STOP=1`
  e `pg_restore` usa `--exit-on-error --single-transaction`.
- **Equivalência determinística dos dados**: para todas as 18 tabelas de
  negócio e controle (`usuarios`, `email_verification_tokens`,
  `convites_professor`, `canteiros`, `canteiro_responsaveis`, `fichas_campo`,
  `historico_fichas_campo`, `historico_fichas_campo_alteracoes`,
  `modelos_cultivo`, `quadras_pomar`, `quadra_pomar_culturas`, `plantas_pomar`,
  `quadra_pomar_responsaveis`, `manejos_pomar`, `equipamentos_pomar`, `turmas`,
  `turma_alunos` e `homologation_restore_markers`), calcula contagem de linhas e
  fingerprint MD5 sobre `to_jsonb(t)::text` com ordenação `COLLATE "C"`
  (preservando distinção de `NULL`, ordenação estável e serialização
  consistente).
- **Estrutura, relacionamentos e UEPs**: compara `pg_sequences`, definições e
  estado `convalidated` das foreign keys (`foreign-keys:public`), exige zero
  constraints não validadas (`constraints.not_validated`), zero órfãos nos
  relacionamentos entre usuários, tokens/convites, Olericultura, Fruticultura e
  Turmas, e valida os domínios de UEP em `usuarios`, `canteiros`,
  `modelos_cultivo`, `quadras_pomar`, `equipamentos_pomar` e `turmas`.
- **Proteção contra vazamento de PII**: logs emitem apenas mensagens de estado
  e chaves estruturais divergentes (como `table:fichas_campo` ou
  `foreign-keys:public`), nunca e-mails, senhas ou conteúdo de linhas.

### Como interpretar falhas

- **Código de saída `2`**: uso inválido (quantidade de argumentos incorreta ou
  ação desconhecida).
- **Código de saída `1`** com prefixo `[homologation-db] ERRO:`:
  - *Contexto/identificador inválido ou destino já existente*: o banco alvo não
    segue o padrão descartável, excede 63 bytes, coincide com a origem ou já
    existe; o script aborta sem sobrescrever nada.
  - *Falha de conexão ou consulta PostgreSQL*: banco indisponível, container
    inativo ou queda de conexão durante snapshot/validação.
  - *`pg_dump falhou` / arquivo vazio / archive inválido*: falha ao gerar ou
    ler o archive custom; o backup não é publicado e o restore é bloqueado.
  - *`pg_restore falhou`*: erro SQL durante o restore transacional; o banco de
    validação não é aprovado.
  - *Marcador ausente ou duplicado*: a tabela de marcador não confirmou o
    `run_id` esperado na origem ou no destino.
  - *`Integridade referencial/UEP inválida em <regra>`*: há registro órfão,
    constraint não validada ou valor de UEP fora do contrato.
  - *`Fingerprint/contagem/relacionamento do banco restaurado diverge ... (itens: ...)`*:
    os dados, contagens, sequences ou FKs diferem do snapshot da origem, mesmo
    com o marcador presente; o campo `itens:` indica exatamente quais tabelas ou
    verificações divergiram sem expor valores pessoais.

### Testes automatizados de backup e restore

Testes unitários mockados (falhas de formato, conexão, SQL, marcador, contagem,
fingerprint, FKs, órfãos e destino incorreto):

```bash
bash .github/scripts/tests/homologation-db-integrity.test.sh
```

Teste de integração ponta a ponta (E2E) com container PostgreSQL 16 exclusivo,
migrations `V1..V18`, backup, validação de archive, restore em banco isolado,
comparação de dados/relacionamentos e detecção de divergência controlada:

```bash
bash .github/scripts/tests/homologation-db-integrity.e2e.test.sh
```

### Limitações conhecidas

- Nunca use dump de produção ou um destino fora do prefixo descartável validado
  para o projeto de homologação.
- A checagem compara o estado observado no snapshot imediatamente anterior ao
  `pg_dump` com o destino restaurado; ela não cria bloqueio transacional contra
  escritas concorrentes na origem durante a janela entre `snapshot_database` e
  `pg_dump` (no ambiente de homologação descartável o tráfego de escrita está
  controlado).
- A validação cobre o PostgreSQL (`schema public` e tabelas listadas) e o
  re-teste HTTP da aplicação após apontar o backend para o banco restaurado;
  ela não valida recuperação de serviços externos ao PostgreSQL nem objetos em
  outros schemas além de `public`.
- `pg_dump` e `psql` operam dentro do container `database` via socket local;
  execução direta contra servidores PostgreSQL remotos fora do Compose de
  homologação não é o escopo deste script.

## Workflow GitHub Actions

Abra `Actions -> Full-stack Homologation -> Run workflow`. Deixe o input
`pull_requests` vazio para homologar a `main` limpa (modo padrao) ou informe
opcionalmente os numeros das PRs aprovadas na ordem de composicao. Os inputs
separam probes gerais do perfil de Olericultura e probes especificos do perfil
de Fruticultura. O job:

1. faz checkout da `main` e, somente quando `pull_requests` for informado,
   compoe PRs abertas, aprovadas e nao-draft;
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
