# Gestão segura da stack na VM

## Decisão

A plataforma escolhida para a operação opcional é o Dockge `1.5.0`, porque o
projeto é orientado a arquivos Compose e a operação existente já usa
`docker compose` no diretório versionado. O Dockge mantém os arquivos no disco
e oferece iniciar, parar, atualizar e acompanhar uma stack Compose. A versão e
o compose de referência estão fixados no overlay deste repositório.

O Dockge é suportado na VM Linux. Ele não deve ser instalado como parte do
ambiente local Windows nem do deploy padrão. A documentação oficial informa que
o serviço usa a API Docker e requer o socket; por isso a solução foi desenhada
com acesso somente local, autenticação da própria interface e túnel SSH:

- [Documentação oficial do Dockge](https://github.com/louislam/dockge)
- [Compose oficial do Dockge](https://raw.githubusercontent.com/louislam/dockge/master/compose.yaml)

## Modelo de ameaça e controles

O socket Docker equivale a uma capacidade administrativa da VM. Um invasor que
controle o Dockge pode criar containers com privilégios elevados. Portanto:

- `ENABLE_STACK_MANAGER` é `false` por padrão;
- a porta 5001 escuta somente em `127.0.0.1` da VM;
- o acesso remoto ocorre apenas por túnel SSH com a conta operacional;
- o serviço não é anexado à rede da aplicação e a rede de gestão é `internal`;
- a funcionalidade de console do Dockge fica desabilitada;
- a porta 5001 não deve ser aberta no firewall ou publicada pelo Caddy;
- o socket não é exposto como TCP e não é compartilhado com o frontend,
  backend ou observabilidade;
- o primeiro acesso deve criar uma conta administrativa forte e única. Nunca
  desabilite a autenticação da interface.

O controle reduz a exposição de rede, mas não elimina o risco de uma conta
Dockge comprometida. Por isso a habilitação deve ser restrita a operadores que
já teriam autorização para administrar a VM por SSH.

## Habilitação reproduzível

Na VM Linux, adicione ao `.env` existente:

```dotenv
ENABLE_STACK_MANAGER=true
DOCKGE_PORT=5001
DOCKGE_STACKS_DIR=/home/opc/gestao-uep-vegetais
DOCKGE_PUID=1000
DOCKGE_PGID=1000
```

Valide e suba somente o overlay de gestão:

```bash
cd /home/opc/gestao-uep-vegetais
docker compose --env-file .env \
  -f docker-compose.yml \
  -f docker-compose.management.yml config --quiet
docker compose --env-file .env \
  -f docker-compose.yml \
  -f docker-compose.management.yml up -d dockge
```

O workflow `deploy-oracle.yml` inclui o overlay automaticamente somente quando
`ENABLE_STACK_MANAGER=true`; com a flag ausente ou `false`, o comportamento do
deploy permanece o Compose atual.

Abra a interface por túnel, não por IP público:

```bash
ssh -N -L 5001:127.0.0.1:5001 usuario@host
```

Em seguida, acesse `http://localhost:5001`, crie a conta administrativa no
primeiro acesso e use o recurso de varredura para localizar o compose da
aplicação. O diretório montado mantém o mesmo caminho absoluto dentro e fora do
container para que `./backend`, `./frontend`, `Caddyfile` e `.env` resolvam como
no deploy via SSH.

## Operação, backup e restore

Antes de alterar uma stack no Dockge:

```bash
cd /home/opc/gestao-uep-vegetais
test "$(git status --porcelain)" = "" || {
  echo "Existem alterações locais; faça backup/revisão antes de continuar." >&2
  exit 1
}
docker compose config --quiet
docker compose ps
```

O arquivo de Compose permanece no repositório; alterações feitas pela
interface devem ser revisadas com `git diff` e submetidas pelo fluxo normal de
PR. O `.env` nunca deve ser versionado.

Faça backup do estado do Dockge e dos arquivos operacionais antes de atualizar:

```bash
backup_dir="/home/opc/gestao-uep-vegetais-deploy-backups/$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p "${backup_dir}"
git bundle create "${backup_dir}/repository.bundle" --all
cp --preserve=mode,timestamps .env "${backup_dir}/.env"
docker run --rm \
  -v terrarium-dockge-data:/data:ro \
  -v "${backup_dir}:/backup" \
  alpine:3.22 tar czf /backup/dockge-data.tar.gz -C /data .
```

Para restaurar o volume em uma janela de manutenção, pare o Dockge, valide o
arquivo de backup e restaure somente no volume nomeado correto:

```bash
docker compose -f docker-compose.management.yml stop dockge
docker run --rm \
  -v terrarium-dockge-data:/data \
  -v "${backup_dir}:/backup" \
  alpine:3.22 sh -c 'find /data -mindepth 1 -delete && tar xzf /backup/dockge-data.tar.gz -C /data'
docker compose -f docker-compose.management.yml up -d dockge
```

O restore deve ser validado com `docker compose ps`, login e leitura da lista
de stacks antes de reativar qualquer operação.

## Atualização e rollback

Atualizações do Dockge são deliberadamente manuais e versionadas:

```bash
docker compose -f docker-compose.management.yml pull dockge
docker compose -f docker-compose.management.yml up -d dockge
docker compose -f docker-compose.management.yml ps
```

Para rollback, altere a tag no overlay para a versão anterior aprovada, execute
`config --quiet`, `pull dockge` e `up -d dockge`, e confirme o login e a lista
de stacks. Nunca use `latest`, nem aplique a atualização sem backup do volume e
do `.env`.

## Emergência

Se a interface apresentar comportamento suspeito, remova imediatamente o acesso
de rede ao túnel, interrompa somente o serviço Dockge e preserve os logs:

```bash
docker compose -f docker-compose.management.yml logs --no-color > \
  "/home/opc/gestao-uep-vegetais-deploy-backups/dockge-$(date -u +%Y%m%dT%H%M%SZ).log"
docker compose -f docker-compose.management.yml down
```

O deploy principal continua operável pelo workflow SSH e pelo
`docker-compose.yml` base. Não remova o volume de dados durante a contenção;
isso destruiria evidências e dificultaria o restore.
