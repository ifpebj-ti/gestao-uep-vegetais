# Runbook de homologação full-stack

Este runbook descreve a validação da integração da Fruticultura antes de merge ou publicação. O processo é descartável: não usa o Caddy, o domínio, o volume PostgreSQL, os secrets ou as imagens da produção.

## Limites de segurança

- Use somente `.env.homologation`, criado a partir de `.env.homologation.example`.
- Nunca aponte `HOMOLOGATION_DB_VOLUME`, `HOMOLOGATION_NETWORK` ou `COMPOSE_PROJECT_NAME` para os nomes do Compose de produção.
- Não use o `.env` da VM Oracle.
- O workflow de homologação não possui login no GHCR, `docker push`, SSH ou etapa de deploy.
- Senhas, tokens Google e JWTs são temporários; não devem aparecer em commits, logs ou artefatos.
- A remoção `down -v` é permitida somente quando o projeto informado é o projeto de homologação.

## Preparar a integração temporária

Em um checkout descartável baseado na `main`, busque as PRs aprovadas na ordem de dependência:

```bash
bash .github/scripts/prepare-homologation.sh 228,229,230,255
```

O script faz fetch das referências `pull/<n>/head`, executa merges locais e não faz push. Um conflito encerra a preparação; resolva-o em uma nova composição depois da revisão das PRs.

## Executar localmente

```bash
cp .env.homologation.example .env.homologation
```

Defina um `HOMOLOGATION_JWT_SECRET` longo, uma senha de banco local e as credenciais descartáveis. Para a autenticação por senha, use um e-mail institucional de teste; o bootstrap local marca a conta como confirmada. Valide o arquivo e suba os serviços:

```bash
set -a
source .env.homologation
set +a
bash .github/scripts/validate-homologation-env.sh

docker compose --env-file .env.homologation \
  -f docker-compose.homologation.yml config --quiet

docker compose --env-file .env.homologation \
  -f docker-compose.homologation.yml up -d --build --wait

export HOMOLOGATION_BACKEND_URL="http://127.0.0.1:${HOMOLOGATION_BACKEND_PORT}"
export HOMOLOGATION_FRONTEND_URL="http://127.0.0.1:${HOMOLOGATION_FRONTEND_PORT}"
export HOMOLOGATION_AUTH_EMAIL="${HOMOLOGATION_TEST_EMAIL}"
export HOMOLOGATION_AUTH_PASSWORD="${HOMOLOGATION_TEST_PASSWORD}"
export HOMOLOGATION_RUN_AUTH_FLOW=true
bash .github/scripts/homologation-smoke.sh
```

Para adicionar contratos de Pomar e turmas, use a sintaxe `caminho|status[,status]` separada por ponto e vírgula:

```bash
export HOMOLOGATION_CONTRACT_PROBES='/api/auth/me|401,403;/api/canteiros|401,403;/api/modelos-cultivo|401,403'
export HOMOLOGATION_AUTHENTICATED_PROBES='/api/auth/me|200;/api/fruticultura/quadras|200;/api/turmas|200'
```

Os caminhos de Fruticultura e turmas precisam ser substituídos pelos contratos efetivamente definidos nas PRs #230 e #156. Não marque a homologação como aprovada enquanto esses probes não existirem.

## Banco vazio, backup e restore

O perfil `homologation` usa Flyway e `ddl-auto=validate`. Para criar uma evidência de backup e testar a restauração:

```bash
mkdir -p homologation-artifacts
docker compose --env-file .env.homologation \
  -f docker-compose.homologation.yml exec -T database \
  pg_dump --clean --if-exists \
    -U "${HOMOLOGATION_DB_USER}" "${HOMOLOGATION_DB_NAME}" \
  > homologation-artifacts/homologation-database.sql

docker compose --env-file .env.homologation \
  -f docker-compose.homologation.yml down -v --remove-orphans

docker compose --env-file .env.homologation \
  -f docker-compose.homologation.yml up -d database mailpit --wait

docker compose --env-file .env.homologation \
  -f docker-compose.homologation.yml exec -T database \
  psql -U "${HOMOLOGATION_DB_USER}" "${HOMOLOGATION_DB_NAME}" \
  < homologation-artifacts/homologation-database.sql

docker compose --env-file .env.homologation \
  -f docker-compose.homologation.yml up -d backend frontend --wait
bash .github/scripts/homologation-smoke.sh
```

O dump deve conter somente dados criados na homologação. Não restaure nele um dump da produção.

## Workflow GitHub Actions

Abra **Actions → Full-stack Homologation → Run workflow** e informe:

1. os números das PRs aprovadas, na ordem em que devem ser mescladas;
2. os probes anônimos e autenticados atualizados pelas PRs dependentes;
3. se o fluxo de sessão deve ser executado;
4. se a rejeição de uma credencial Google inválida deve ser verificada.

O workflow executa os testes Maven de integração, prepara o Compose isolado, cria imagens locais identificadas pelo SHA da execução, aguarda os healthchecks, executa os probes, faz dump/restore e repete a validação. Os logs, configuração sanitizada, resumo dos probes e dump controlado são publicados como artefatos. Nenhuma imagem é enviada ao GHCR.

## Checklist de promoção

- [ ] PRs dependentes #228, #229, #230 e evolução da #156 estão aprovadas e foram compostas sem conflito.
- [ ] `docker compose config --quiet` passou sem referências de produção.
- [ ] Migrations passaram em banco vazio.
- [ ] Backup/restore do banco de homologação passou.
- [ ] `/api/auth/me` e logout passaram com token válido e token revogado foi recusado.
- [ ] Contratos de UEP passaram para professor, aluno e ADMIN, incluindo recusas cross-UEP.
- [ ] Contratos de Pomar e turmas passaram conforme a matriz atualizada.
- [ ] Login por senha, reload, logout e expiração/revogação passaram.
- [ ] Login Google positivo foi executado com Client ID e conta institucional de homologação, sem armazenar o ID token.
- [ ] Frontend, backend, testes, build e scans de segurança estão verdes.
- [ ] Evidências foram revisadas por QA/governança e o rollback está disponível.

## Rollback

Se qualquer gate falhar, não faça merge nem promoção. Preserve o artefato da execução, execute `down -v --remove-orphans` usando exatamente o projeto de homologação e descarte a branch temporária. A produção não precisa de rollback porque este workflow não acessa seus recursos. Para repetir uma tentativa, crie uma nova execução com PRs/probes corrigidos.
