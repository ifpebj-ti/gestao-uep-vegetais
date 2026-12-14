# Gestão segura da stack na VM

## Arquitetura e decisão tecnológica

A plataforma escolhida para a operação opcional da stack na VM Linux é o **Dockge `1.5.0`** (`louislam/dockge:1.5.0`), habilitado exclusivamente via overlay dedicado (`docker-compose.management.yml`).

- O projeto é orientado a arquivos Docker Compose versionados em GitOps (`docker-compose.yml`, `docker-compose.observability.yml` e `docker-compose.management.yml`).
- O overlay é **opcional** e vem desabilitado por padrão (`ENABLE_STACK_MANAGER=false`).
- O Dockge é suportado na VM Linux (Oracle Linux) e não faz parte do deploy padrão nem do ambiente de desenvolvimento Windows.
- Referências oficiais:
  - [Documentação oficial do Dockge](https://github.com/louislam/dockge)
  - [Compose oficial do Dockge](https://raw.githubusercontent.com/louislam/dockge/master/compose.yaml)

## Modelo de ameaça, privilégio do socket Docker e controles

O acesso a `/var/run/docker.sock` equivale a **privilégio administrativo completo no host da VM**: um invasor que comprometa a interface ou o container do Dockge pode criar containers privilegiados, montar o sistema de arquivos do host e inspecionar variáveis de ambiente de outros containers.

Além disso, a inspeção direta da imagem `louislam/dockge:1.5.0` confirmou que o processo do container executa como **`root` (UID 0)** e não consome variáveis `PUID`/`PGID` (por isso essas variáveis não são declaradas no overlay).

Os controles compensatórios obrigatórios aplicados no overlay são:

- **Desabilitado por padrão:** `ENABLE_STACK_MANAGER=false`.
- **Exposição estritamente local:** porta `5001` publicada apenas em `127.0.0.1:${DOCKGE_PORT:-5001}:5001` (nunca `0.0.0.0`, nunca aberta no firewall, nunca roteada pelo Caddy).
- **Acesso remoto exclusivo via túnel SSH:** somente operadores autorizados com acesso SSH à VM podem alcançar a interface.
- **Autenticação obrigatória da interface:** no primeiro acesso é obrigatória a criação de conta administrativa forte e única; nunca desabilite a autenticação.
- **Console embutido desativado:** `DOCKGE_ENABLE_CONSOLE="false"`.
- **Rede dedicada e isolada:** `terrarium-management-network` (`driver: bridge`), desconectada de `app-network`, `observability-network` e `observability-db-network`. O Dockge não possui conectividade de rede com PostgreSQL, backend, frontend ou serviços de observabilidade.
  - *Nota técnica:* `internal: true` não é utilizado nessa rede porque o Docker Engine não publica mapeamentos de porta `127.0.0.1:<porta>:5001` no host para redes marcadas como `internal: true` (comprovado em teste de runtime).
- **Hardening do container:** `security_opt: [no-new-privileges:true]`, `cap_drop: [ALL]`, limite de memória (`mem_limit: 256m`), rotação de logs (`json-file`, `max-size: 10m`, `max-file: 5`) e `healthcheck` explícito (`extra/healthcheck`).
- **Escopo mínimo de arquivos e proteção GitOps:**
  - O repositório é montado em modo **somente leitura (`:ro`)** como subdiretório de `DOCKGE_STACKS_DIR`: `./:${DOCKGE_STACKS_DIR:-/home/opc}/${DOCKGE_STACK_NAME:-gestao-uep-vegetais}:ro`.
  - O Dockge `1.5.0` descobre stacks varrendo subdiretórios diretos de `DOCKGE_STACKS_DIR` (`<stacksDir>/<stackName>/docker-compose.yml`). Montar apenas a pasta do projeto como filha de `/home/opc` permite a descoberta correta da stack sem expor o restante de `/home/opc` (como `.ssh`) e mantendo o mesmo caminho absoluto dentro e fora do container.
  - A montagem `:ro` impede alterações diretas em `docker-compose.yml` ou `.env` pela interface web, preservando o repositório Git como fonte de verdade.
  - O diretório `.git` é mascarado por um `tmpfs` vazio somente leitura (`size=1m`) dentro do container.
  - *Transparência operacional:* o arquivo `.env` permanece legível dentro do diretório montado (necessário para interpolação caso o Compose seja invocado), e o socket Docker já permitiria leitura de variáveis de containers em execução; portanto, o acesso ao Dockge deve ser restrito apenas a administradores da VM.
- **Socket exclusivo:** `/var/run/docker.sock` nunca é exposto via TCP e não é montado em nenhum outro serviço (aplicação ou observabilidade).

## Habilitação reproduzível e compatibilidade com Observabilidade

Na VM Linux, adicione ao `.env` existente:

```dotenv
ENABLE_STACK_MANAGER=true
DOCKGE_PORT=5001
DOCKGE_STACKS_DIR=/home/opc
DOCKGE_STACK_NAME=gestao-uep-vegetais
```

Valide e suba somente o serviço de gestão (preservando os demais serviços e overlays ativos):

```bash
cd /home/opc/gestao-uep-vegetais
docker compose --env-file .env \
  -f docker-compose.yml \
  -f docker-compose.management.yml config --quiet
docker compose --env-file .env \
  -f docker-compose.yml \
  -f docker-compose.management.yml up -d dockge
```

### Coexistência com o overlay de observabilidade (PR #298)

O workflow `.github/workflows/deploy-oracle.yml` avalia `ENABLE_OBSERVABILITY` e `ENABLE_STACK_MANAGER` de forma independente usando parser estrito (`true`, `false` ou ausente; qualquer outro valor aborta o deploy com erro explícito):

| `ENABLE_OBSERVABILITY` | `ENABLE_STACK_MANAGER` | Overlays aplicados no deploy |
|---|---|---|
| `false` / ausente | `false` / ausente | Apenas `docker-compose.yml` |
| `true` | `false` / ausente | `docker-compose.yml` + `docker-compose.observability.yml` |
| `false` / ausente | `true` | `docker-compose.yml` + `docker-compose.management.yml` |
| `true` | `true` | `docker-compose.yml` + `docker-compose.observability.yml` + `docker-compose.management.yml` |

Quando ambos os overlays estão habilitados simultaneamente, não há conflito de nomes, redes, volumes ou portas, e o `--remove-orphans` do deploy não remove serviços de nenhum overlay ativo. Ao desabilitar `ENABLE_STACK_MANAGER=false` no `.env`, o próximo deploy remove apenas o container `terrarium-dockge`, preservando o volume `terrarium-dockge-data`.

### Acesso remoto por túnel SSH

Abra a interface exclusivamente via túnel SSH, nunca por IP público:

```bash
ssh -N -L 5001:127.0.0.1:5001 usuario@host
```

Acesse `http://localhost:5001`, crie a conta administrativa no primeiro acesso e confirme que a stack `gestao-uep-vegetais` aparece listada.

## Operação, backup e restore

### Pré-verificação operacional

```bash
cd /home/opc/gestao-uep-vegetais
test "$(git status --porcelain)" = "" || {
  echo "Existem alterações locais; faça backup/revisão antes de continuar." >&2
  exit 1
}
docker compose --env-file .env \
  -f docker-compose.yml \
  -f docker-compose.management.yml config --quiet
docker compose --env-file .env \
  -f docker-compose.yml \
  -f docker-compose.management.yml ps
```

### Backup endurecido (estado do Dockge e artefatos operacionais)

O overlay tambem aplica limites de recursos (`mem_limit: 256m`, `cpus: 0.50` e `pids_limit: 256`) para reduzir o impacto de consumo abusivo pelo painel.

Execute sempre com `umask 077`, diretório `700`, arquivo de backup `600`, imagem Alpine fixada (`alpine:3.21`) e validação em passada única com `tar tvzf` (rejeitando caminhos absolutos, `..`, symlinks, hardlinks e tipos especiais):

```bash
(
  umask 077
  backup_dir="/home/opc/gestao-uep-vegetais-deploy-backups/$(date -u +%Y%m%dT%H%M%SZ)"
  mkdir -p "${backup_dir}"
  chmod 700 "${backup_dir}"

  archive_listing="$(mktemp "${backup_dir}/tar-list.XXXXXX")"
  trap 'rm -f "${archive_listing}"' EXIT

  git bundle create "${backup_dir}/repository.bundle" --all
  cp --preserve=mode,timestamps .env "${backup_dir}/.env"
  chmod 600 "${backup_dir}/.env"

  docker run --rm \
    -v terrarium-dockge-data:/data:ro \
    -v "${backup_dir}:/backup" \
    alpine:3.21 tar czf /backup/dockge-data.tar.gz -C /data .
  chmod 600 "${backup_dir}/dockge-data.tar.gz"

  # Validação em passada única: integridade, tipo (apenas arquivo regular/diretório), sem links e sem traversal
  docker run --rm \
    -v "${backup_dir}:/backup:ro" \
    alpine:3.21 tar tvzf /backup/dockge-data.tar.gz > "${archive_listing}"
  while IFS= read -r line; do
    [[ -z "${line}" ]] && continue
    case "${line}" in
      -*|d*) ;;
      *) echo "Tipo de arquivo não permitido no backup: ${line}" >&2; exit 1 ;;
    esac
    case "${line}" in
      *" -> "*|*" link to "*) echo "Symlink ou hardlink não permitido no backup: ${line}" >&2; exit 1 ;;
    esac
    path="$(awk '{ sub(/^([^[:space:]]+[[:space:]]+){5}/, ""); print }' <<< "${line}")"
    while [[ "${path}" == ./* ]]; do path="${path#./}"; done
    case "${path}" in
      ""|.) continue ;;
      /*|..|../*|*/../*|*/..|*\\*) echo "Caminho inseguro no backup: ${path}" >&2; exit 1 ;;
    esac
  done < "${archive_listing}"
  echo "Backup validado em: ${backup_dir}"
)
```

### Restore seguro em janela de manutenção

Valide integridade, tipos e caminhos do backup **antes** de parar o serviço ou apagar qualquer arquivo do volume. Nunca remova o conteúdo de `/data` se a validação falhar:

```bash
cd /home/opc/gestao-uep-vegetais
backup_dir="/home/opc/gestao-uep-vegetais-deploy-backups/<TIMESTAMP>"

# 1. Validar integridade, tipos (sem symlinks/hardlinks/especiais) e caminhos antes de limpar o volume
(
  umask 077
  archive_listing="$(mktemp)"
  trap 'rm -f "${archive_listing}"' EXIT

  docker run --rm \
    -v "${backup_dir}:/backup:ro" \
    alpine:3.21 tar tvzf /backup/dockge-data.tar.gz > "${archive_listing}"
  while IFS= read -r line; do
    [[ -z "${line}" ]] && continue
    case "${line}" in
      -*|d*) ;;
      *) echo "Tipo de arquivo não permitido no backup: ${line}" >&2; exit 1 ;;
    esac
    case "${line}" in
      *" -> "*|*" link to "*) echo "Symlink ou hardlink não permitido no backup: ${line}" >&2; exit 1 ;;
    esac
    path="$(awk '{ sub(/^([^[:space:]]+[[:space:]]+){5}/, ""); print }' <<< "${line}")"
    while [[ "${path}" == ./* ]]; do path="${path#./}"; done
    case "${path}" in
      ""|.) continue ;;
      /*|..|../*|*/../*|*/..|*\\*) echo "Caminho inseguro no backup: ${path}" >&2; exit 1 ;;
    esac
  done < "${archive_listing}"
)

# 2. Parar somente o serviço Dockge
docker compose --env-file .env \
  -f docker-compose.yml \
  -f docker-compose.management.yml stop dockge

# 3. Restaurar exclusivamente no volume nomeado terrarium-dockge-data
docker run --rm \
  -v terrarium-dockge-data:/data \
  -v "${backup_dir}:/backup:ro" \
  alpine:3.21 sh -c 'find /data -mindepth 1 -delete && tar xzf /backup/dockge-data.tar.gz -C /data'

# 4. Religar o Dockge e validar saúde
docker compose --env-file .env \
  -f docker-compose.yml \
  -f docker-compose.management.yml up -d dockge
docker compose --env-file .env \
  -f docker-compose.yml \
  -f docker-compose.management.yml ps dockge
```

Confirme status `healthy`, login na interface via túnel SSH e listagem da stack antes de retomar operações.

## Atualização e rollback

Atualizações do Dockge são sempre manuais, versionadas em PR com tag fixa (nunca `:latest`) e precedidas por backup validado:

```bash
cd /home/opc/gestao-uep-vegetais
docker compose --env-file .env \
  -f docker-compose.yml \
  -f docker-compose.management.yml config --quiet
docker compose --env-file .env \
  -f docker-compose.yml \
  -f docker-compose.management.yml pull dockge
docker compose --env-file .env \
  -f docker-compose.yml \
  -f docker-compose.management.yml up -d dockge
docker compose --env-file .env \
  -f docker-compose.yml \
  -f docker-compose.management.yml ps dockge
```

Para **rollback**:

1. Reverta a tag da imagem em `docker-compose.management.yml` para a versão anterior aprovada (ex.: `louislam/dockge:1.5.0`).
2. Execute `config --quiet`, `pull dockge` e `up -d dockge`.
3. Se houver incompatibilidade de esquema no SQLite (`dockge.db`) entre versões, execute o procedimento de **Restore seguro** usando o backup gerado imediatamente antes da atualização.
4. Confirme container `healthy`, login e descoberta da stack.

## Contenção de emergência

Em caso de comportamento suspeito ou suspeita de comprometimento:

1. Encerre imediatamente quaisquer túneis SSH ativos para a porta `5001`.
2. Preserve os logs do Dockge com permissão restrita e interrompa **somente** o container do Dockge (não use `docker compose down` para não afetar outros serviços e não remova o volume `terrarium-dockge-data` para preservar evidências forenses):

```bash
cd /home/opc/gestao-uep-vegetais
(
  umask 077
  log_file="/home/opc/gestao-uep-vegetais-deploy-backups/dockge-$(date -u +%Y%m%dT%H%M%SZ).log"
  mkdir -p "$(dirname "${log_file}")"
  chmod 700 "$(dirname "${log_file}")"
  docker compose --env-file .env \
    -f docker-compose.yml \
    -f docker-compose.management.yml logs --no-color dockge > "${log_file}"
  chmod 600 "${log_file}"
)
docker compose --env-file .env \
  -f docker-compose.yml \
  -f docker-compose.management.yml stop dockge
docker compose --env-file .env \
  -f docker-compose.yml \
  -f docker-compose.management.yml rm -f dockge
```

3. Defina `ENABLE_STACK_MANAGER=false` no `.env` da VM para impedir reativação no próximo deploy.
4. O deploy principal da aplicação permanece totalmente operacional via workflow SSH e `docker-compose.yml`.

## Validações automatizadas e limitações conhecidas

### O que foi validado em ambiente local descartável

- **Validação estática, coexistência e parser de deploy** (`.github/scripts/tests/stack-management.test.sh`):
  - Validação `docker compose config` para todas as 4 combinações de `ENABLE_OBSERVABILITY` × `ENABLE_STACK_MANAGER`.
  - Verificação estrutural JSON de imagem fixada, bind `127.0.0.1`, `DOCKGE_ENABLE_CONSOLE=false`, montagem `:ro`, máscara de `.git`, isolamento em `management-network`, `no-new-privileges:true`, `cap_drop: ALL`, `mem_limit: 256m`, `cpus: 0.50`, `pids_limit: 256`, rotação de logs, `healthcheck` e ausência de colisão de portas.
  - Testes unitários do parser `parse_env_flag` do `deploy-oracle.yml` (incluindo aspas, espaços, CRLF, duplicidade e rejeição de valores inválidos).
- **Teste de runtime em Docker descartável** (`.github/scripts/tests/stack-management-runtime-smoke.sh`):
  - Inicialização e `healthcheck` (`healthy`) com `no-new-privileges:true`, `cap_drop: ALL`, `mem_limit: 256m`, `cpus: 0.50` e `pids_limit: 256`.
  - Acesso HTTP `200` via loopback `127.0.0.1` e confirmação do bind exclusivo.
  - Inicialização de `dockge.db` (autenticação inicial exigida) e `DOCKGE_ENABLE_CONSOLE=false`.
  - Descoberta da stack `gestao-uep-vegetais` sob `DOCKGE_STACKS_DIR=/home/opc`, bloqueio de escrita na montagem `:ro` e confirmação da máscara de `.git`.
  - Isolamento de rede (ausência de `app-network`/`observability-db-network` e falha na resolução DNS de `database`).
  - Backup endurecido (`umask 077`, `chmod 700/600`, inspeção binária USTAR/PAX + `tar tvzf`), testes negativos de TAR malicioso (caminho absoluto, `../`, traversal aninhado, symlink externo, hardlink, FIFO, arquivo corrompido e TAR válido), restore em volume descartável limpo, restore in-place, recriação controlada preservando estado e desativação limpa preservando o volume.

### Verificações somente leitura obrigatórias na VM Oracle (antes/durante habilitação)

Na janela operacional da VM Oracle (sem alterar serviços), confirme:

```bash
# 1. Confirmar que a porta 5001 escuta apenas em 127.0.0.1 (nunca 0.0.0.0 ou ::)
ss -tulpn | grep 5001 || true

# 2. Conferir regras de firewall do sistema operacional (Oracle Linux)
sudo firewall-cmd --list-all
sudo iptables -S INPUT | grep 5001 || true

# 3. Confirmar permissões restritas do .env (esperado: 600)
stat -c '%a %U:%G %n' /home/opc/gestao-uep-vegetais/.env
```

No console da Oracle Cloud (OCI), confirme também na **Security List** e/ou **Network Security Group (NSG)** da subnet/VNIC da VM que **não existe regra de ingresso liberando TCP `5001`**.

### Pendências que dependem de janela operacional na VM Oracle

- Habilitação real de `ENABLE_STACK_MANAGER=true` no `.env` da VM Oracle e execução do workflow `deploy-oracle.yml` em janela controlada.
- Criação manual da conta administrativa inicial do Dockge via túnel SSH (`ssh -N -L 5001:127.0.0.1:5001`).
- Confirmação na VM real das regras de firewall (`iptables`/`firewalld`/Security List OCI) bloqueando a porta `5001` em interfaces externas.
- Ensaio operacional de atualização entre duas versões reais distintas do Dockge quando houver release posterior à `1.5.0` aprovada.
