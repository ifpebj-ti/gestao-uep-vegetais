# Checklist Operacional de Deploy — PR #276 / Migração V23

Este documento define o procedimento operacional para implantação segura da **PR #276** (`[SEC/BACKEND] Corrigir concorrência e consistência de vínculos`), que introduz a migração Flyway `V23__consistencia_concorrente_modelos_e_responsaveis.sql`.

> **Atenção:** Os comandos abaixo são **modelos operacionais** para execução pela equipe de infraestrutura no ambiente alvo. Substitua todos os placeholders `<...>` pelos valores reais do ambiente e **não avance para o deploy caso qualquer verificação prévia falhe**.

---

## 1. Contexto do Ambiente no Projeto

Conforme `docker-compose.yml` e `docs/deploy-oracle.md`:

- **Serviço de banco:** `database` (container `gestao-uep-database`, imagem `postgres:16-alpine`, volume persistente `gestao-uep-pgdata`).
- **Serviço de backend:** `backend` (container `gestao-uep-backend`, healthcheck interno em `http://localhost:8080/actuator/health`).
- **Variáveis de conexão no `.env` da VM:** `DB_NAME`, `DB_USER`, `DB_PASS` (não versionadas no repositório).
- **Migração incluída:** `V23__consistencia_concorrente_modelos_e_responsaveis.sql`:
  - Corrige a variedade dos 2 registros seed legados da V8 (`...0501` e `...0502`), preservando UUIDs e vínculos;
  - Aborta com `RAISE EXCEPTION` caso exista qualquer outra duplicidade em `(uep, cultura, variedade)` (inclusive registros com `ativo = FALSE`);
  - Cria o índice único `uk_modelos_cultivo_identidade`;
  - Adiciona `modelos_cultivo.versao` e `canteiros.responsaveis_versao` (`BIGINT NOT NULL DEFAULT 0`).

---

## 2. Procedimento de Backup Lógico Pré-Deploy (`pg_dump`)

### 2.1 Quando realizar
Obrigatoriamente **antes** de executar `git pull` / `docker compose up -d --build` ou disparar o merge na `main` que aciona o workflow de deploy automático.

### 2.2 Identificar corretamente o ambiente e o banco
No host alvo (VM), confirme o diretório do projeto, o container ativo e as variáveis do `.env` sem imprimir senhas em logs:

```bash
cd ~/gestao-uep-vegetais
docker compose ps database backend
git rev-parse --short HEAD
```

Defina variáveis de sessão para registro e nomenclatura do backup:

```bash
export AMBIENTE="<homologacao|producao>"
export VERSAO_ATUAL="$(git rev-parse --short HEAD)"
export TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
export BACKUP_DIR="<CAMINHO_SEGURO_FORA_DO_REPO>/backups-postgres"
export BACKUP_FILE="${BACKUP_DIR}/gestao-uep_${AMBIENTE}_${VERSAO_ATUAL}_${TIMESTAMP}.dump"
mkdir -p "${BACKUP_DIR}"
chmod 700 "${BACKUP_DIR}"
```

### 2.3 Gerar o backup lógico (formato custom compactado)
Carregue `DB_USER` e `DB_NAME` do `.env` (ou informe explicitamente via placeholders) e gere o dump sem gravar dados no repositório Git:

```bash
docker compose exec -T database pg_dump \
  -U "<DB_USER>" \
  -d "<DB_NAME>" \
  -Fc \
  --no-owner \
  --no-privileges \
  > "${BACKUP_FILE}"
```

### 2.4 Verificar criação e validar integridade do arquivo
Confirme existência, tamanho não nulo, checksum SHA-256 e leitura do catálogo interno do dump (`pg_restore --list`, somente leitura):

```bash
ls -lh "${BACKUP_FILE}"
test -s "${BACKUP_FILE}" || { echo "ERRO: backup vazio ou inexistente"; exit 1; }
sha256sum "${BACKUP_FILE}" > "${BACKUP_FILE}.sha256"

docker compose exec -T database pg_restore --list < "${BACKUP_FILE}" > /dev/null \
  || { echo "ERRO: arquivo de backup corrompido ou ilegivel"; exit 1; }
```

### 2.5 Armazenamento seguro e registro de metadados
1. Mantenha `${BACKUP_FILE}` e `${BACKUP_FILE}.sha256` em diretório restrito (`chmod 600`), **fora** de `~/gestao-uep-vegetais` e preferencialmente replicado em armazenamento externo/object storage.
2. Registre no controle de mudança (ticket/log operacional):
   - Data e hora UTC (`${TIMESTAMP}`);
   - Ambiente (`${AMBIENTE}`);
   - Commit/versão anterior da aplicação (`${VERSAO_ATUAL}`);
   - Nome do arquivo e hash SHA-256 gerado;
   - Responsável pela execução.

### 2.6 Gate obrigatório de parada
**NÃO inicie o deploy** se qualquer uma das condições abaixo falhar:
- `test -s "${BACKUP_FILE}"` falhou;
- `pg_restore --list` retornou código de erro diferente de `0`;
- O hash SHA-256 não foi gerado e registrado;
- A consulta de duplicidades (`docs/sql/verificar-duplicidades-v23.sql`) retornou 1 ou mais linhas na **Consulta 1**.

---

## 3. Checklist de Implantação

### 3.1 Antes do deploy
- [ ] Confirmar a branch/commit exato que será implantado (PR #276 integrada com `V23`).
- [ ] Verificar saúde atual dos containers (`docker compose ps`) e espaço em disco disponível para o backup (`df -h`).
- [ ] Conferir a última migração Flyway aplicada antes do deploy (somente leitura):
  ```bash
  docker compose exec -T database psql -U "<DB_USER>" -d "<DB_NAME>" -v ON_ERROR_STOP=1 \
    -c "SELECT installed_rank, version, description, success, installed_on FROM flyway_schema_history ORDER BY installed_rank DESC LIMIT 5;"
  ```
- [ ] Executar `docs/sql/verificar-duplicidades-v23.sql` em modo **somente leitura**:
  ```bash
  docker compose exec -T database psql -U "<DB_USER>" -d "<DB_NAME>" -v ON_ERROR_STOP=1 \
    -c "SET default_transaction_read_only = on;" \
    -f - < docs/sql/verificar-duplicidades-v23.sql
  ```
- [ ] Confirmar que a **Consulta 1** retornou **0 linhas**.
  - Se retornar 1 ou mais linhas: **INTERROMPER** o deploy, analisar a **Consulta 2** (incluindo `qtd_fichas_vinculadas` e `ativo`), alinhar com a área funcional e consolidar manualmente antes de reagendar.
- [ ] Gerar e validar o backup lógico conforme a **Seção 2**.
- [ ] Confirmar que a equipe tem acesso ao arquivo de backup e ao procedimento de recuperação da **Seção 4**.

### 3.2 Durante o deploy
- [ ] Registrar a versão/commit atual antes da atualização (`git rev-parse --short HEAD`).
- [ ] Implantar a nova versão contendo a V23 (via workflow de deploy após merge aprovado na `main` ou procedimento controlado equivalente).
- [ ] Acompanhar em tempo real os logs do backend durante a execução do Flyway:
  ```bash
  docker compose logs -f --tail=100 backend
  ```
- [ ] Confirmar nos logs a mensagem de aplicação bem-sucedida da migração `23 - consistencia concorrente modelos e responsaveis`.
- [ ] **Interromper imediatamente** a validação e acionar a **Seção 4 (Cenário A)** caso ocorra qualquer erro de Flyway, `RAISE EXCEPTION` ou reinicialização repetida do container `backend`.

### 3.3 Depois do deploy
- [ ] Verificar o healthcheck do backend:
  ```bash
  docker compose exec -T backend wget -qO- http://localhost:8080/actuator/health
  ```
  *(Esperado: `{"status":"UP"}`.)*
- [ ] Confirmar todos os serviços ativos e saudáveis (`docker compose ps`).
- [ ] Verificar o estado da migração V23 no `flyway_schema_history` (somente leitura):
  ```bash
  docker compose exec -T database psql -U "<DB_USER>" -d "<DB_NAME>" -v ON_ERROR_STOP=1 \
    -c "SELECT version, description, success, installed_on FROM flyway_schema_history WHERE version = '23';"
  ```
- [ ] Executar verificações somente leitura de integridade pós-V23:
  ```bash
  docker compose exec -T database psql -U "<DB_USER>" -d "<DB_NAME>" -v ON_ERROR_STOP=1 \
    -c "SELECT indexname FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'uk_modelos_cultivo_identidade';" \
    -c "SELECT id, cultura, variedade, versao FROM modelos_cultivo WHERE id IN ('00000000-0000-0000-0000-000000000501', '00000000-0000-0000-0000-000000000502') ORDER BY id;" \
    -c "SELECT COUNT(*) AS canteiros_sem_versao FROM canteiros WHERE responsaveis_versao IS NULL;"
  ```
- [ ] Validar funcionalmente na interface/API (com usuário de teste/homologação):
  - Listagem e edição de modelos de cultivo (confirmando incremento de `versao`);
  - Consulta e atualização de responsáveis de canteiro (confirmando incremento de `responsaveisVersao`).

---

## 4. Procedimento de Recuperação em Caso de Falha

### Cenário A — A migração V23 falha durante a execução

**Comportamento técnico:**
- Todas as instruções da V23 (`UPDATE`, bloco `DO $$`, `CREATE UNIQUE INDEX`, `ALTER TABLE ... ADD COLUMN`) executam dentro de **uma única transação PostgreSQL** gerenciada pelo Flyway.
- Em caso de falha (por exemplo, `RAISE EXCEPTION` por duplicidade não tratada), o PostgreSQL realiza **rollback automático completo** — inclusive do `UPDATE` dos dois registros seed — e o backend encerra a inicialização com erro.

**Ações de recuperação:**
1. Interrompa o deploy e colete o erro exato em `docker compose logs --tail=200 backend`.
2. Verifique o estado do `flyway_schema_history` (somente leitura) para confirmar se a V23 não foi aplicada ou se ficou marcada com `success = false`.
3. Se a causa for duplicidade em `modelos_cultivo`, execute `docs/sql/verificar-duplicidades-v23.sql` em modo somente leitura para identificar os registros conflitantes.
4. Enquanto a causa raiz é resolvida, **não tente forçar a migração**. Se necessário restabelecer o serviço imediatamente, retorne o código/container para o commit anterior (`${VERSAO_ATUAL}`) após confirmar que o banco permanece na versão anterior (`V20`) sem registro pendente da V23.
5. Somente tente nova implantação após sanar a causa raiz e gerar novo backup validado.

---

### Cenário B — A migração V23 foi aplicada com sucesso, mas a nova versão da aplicação apresenta problemas

**Por que apenas voltar a imagem antiga da aplicação pode falhar:**
- Uma vez concluída a V23, o banco registra a versão `23` em `flyway_schema_history`, além de possuir o índice único `uk_modelos_cultivo_identidade` e as colunas `versao` e `responsaveis_versao`.
- A imagem anterior da aplicação (pré-PR #276) **não contém** o arquivo `V23__...sql` no classpath; na inicialização, a validação do Flyway detectará divergência com o histórico aplicado e impedirá a subida do backend.
- **NÃO exclua manualmente linhas de `flyway_schema_history`** como procedimento rotineiro — isso pode corromper o controle de versão do schema e mascarar incompatibilidades reais.

**Opções de recuperação controlada (avaliar conforme janela de escrita ocorrida após o deploy):**
1. **Correção rápida para frente (roll-forward — preferencial quando o problema é pontual na aplicação):**
   - Publicar hotfix sobre a versão já compatível com a V23, evitando perda de dados gravados após o deploy.
2. **Restauração completa do backup pré-deploy (quando é obrigatório retornar à versão `${VERSAO_ATUAL}`):**
   - Comunicar parada controlada (qualquer gravação feita após o backup será perdida).
   - Parar o serviço `backend` (`docker compose stop backend`) antes de qualquer restauração.
   - Validar novamente o checksum do backup (`sha256sum -c "${BACKUP_FILE}.sha256"`).
   - Restaurar o backup `${BACKUP_FILE}` em banco limpo/controlado conforme política da infraestrutura (executado manualmente após aprovação formal, **nunca** como passo automático).
   - Subir o container `backend` na versão `${VERSAO_ATUAL}` e validar `/actuator/health` e `flyway_schema_history`.
3. **Reversão estrutural planejada (somente se houver necessidade de preservar dados gravados pós-deploy e voltar o código):**
   - Exige plano formal revisado por DBA/arquitetura antes da execução, nunca improvisado durante incidente.
