# Operação da U2

Este runbook reúne os caminhos verificados para executar, testar, publicar e
recuperar o Terrarium. Os arquivos especializados continuam sendo a fonte de
detalhes: [estratégia de testes](testing-strategy.md), [deploy Oracle](deploy-oracle.md),
[homologação](homologation-runbook.md), [observabilidade](observability.md),
[teste de carga k6](load-testing.md), [hardening](security-hardening.md) e
[scans](security-scanning.md).

## Execução local

```bash
cp .env.example .env
# preencha DB_PASS, JWT_SECRET, MFA_ENCRYPTION_KEY e demais valores locais
docker compose config --quiet
docker compose up -d --build --wait
```

O banco e o Mailpit são serviços locais do Compose. Não publique PostgreSQL ou
Mailpit em uma interface externa. Ao terminar um ambiente descartável, use
`docker compose down` e, somente para integração/homologação descartável,
`down -v` conforme o runbook correspondente.

## Gating antes de merge

Uma PR deve conter Issue vinculada e especificação SDD quando aplicável. A CI
executa o gate de política de autorização, testes backend com
`mvn --batch-mode verify -Pintegration`, auditoria de dependências frontend,
lint/type-check, testes com cobertura e build. Os workflows separados executam
SDD Governance, Issue vinculada, builds/Trivy, Semgrep, ZAP e CodeQL.

Os gates atuais são 80% de linhas para backend e 78% para frontend. Na execução
CI `49433823758` (15/12/2026), os relatórios mediram 93,56% e 90,13%,
respectivamente, alcançando a meta de 90% naquela execução; isso não altera os
gates configurados nem garante os mesmos valores em execuções futuras. Consulte
o artefato `coverage-summary` da CI para os relatórios daquela execução.

## Homologação

Use o ambiente isolado descrito em
[`homologation-runbook.md`](homologation-runbook.md). Ele executa integração
com PostgreSQL, smoke tests full-stack, restore/verificação de banco e coleta
de evidências sanitizadas. Nunca aponte os arquivos de homologação para
produção nem reutilize volumes do ambiente principal.

## Deploy Oracle

O deploy oficial ocorre pelo workflow `Deploy to Oracle VM` (`.github/workflows/deploy-oracle.yml`)
após push na `main`. Ele usa `OCI_HOST`, `OCI_USER` e `OCI_SSH_PRIVATE_KEY`,
realiza backup de alterações locais, executa `git pull --ff-only origin main`,
valida a flag opcional `ENABLE_OBSERVABILITY` (aceitando estritamente `true`,
`false` ou ausente; valores inválidos abortam o deploy), executa
`docker compose config --quiet` e recria a stack com `--remove-orphans` sem
remover volumes nomeados. A configuração `.env` permanece somente na VM.

> **Nota sobre gestão opcional da stack (Dockge):** o overlay
> `docker-compose.management.yml` já está integrado. O serviço é opt-in via
> `ENABLE_STACK_MANAGER=true`, permanece desabilitado por padrão e a porta
> `5001` deve ficar acessível somente por túnel SSH. O socket Docker equivale a
> privilégio administrativo no host; siga os controles de
> [`stack-management.md`](stack-management.md). Sua presença no repositório não
> prova que esteja habilitado na VM de produção.

Antes de uma janela de produção, confirme secrets, `.env`, backup, migrations,
health check e rollback. Consulte [`deploy-oracle.md`](deploy-oracle.md) e o
checklist de migration específico quando houver alteração de banco.

## Saúde, observabilidade e carga

O health check interno do backend é `/actuator/health`; o endpoint deve ser
usado apenas conforme a proteção configurada no Compose/Caddy. Logs devem ser
correlacionados por `X-Request-Id` (e `traceId`/`spanId` quando a
observabilidade estiver habilitada) sem guardar tokens ou payloads.

- **Observabilidade (PR #298 integrada à `main`):** consulte
  [`observability.md`](observability.md) para arquitetura opcional
  (`ENABLE_OBSERVABILITY=true`), dashboards, alertas, provisionamento do usuário
  `obs_exporter` e validações.
- **Teste de carga k6 (PR #297 integrada à `main`):** consulte
  [`load-testing.md`](load-testing.md) para cenários, thresholds, baseline
  obtido em ambiente descartável e limitações. Não execute carga contra produção
  sem janela, limite de VUs e autorização.

## Níveis de validação vs. infraestrutura real

Para evitar confundir evidências distintas:

- **Procedimento documentado:** passos operacionais descritos neste runbook e em
  `deploy-oracle.md`.
- **Teste local:** validações unitárias, Compose e testes em Docker descartável
  (como k6 e smoke tests de observabilidade).
- **Teste na CI:** execução automatizada em GitHub Actions (`ci.yml`,
  `codeql.yml`, `security-scans.yml`, `sdd-governance.yml`).
- **Homologação:** validação em ambiente isolado definido em
  `docker-compose.homologation.yml`.
- **Validação na infraestrutura real (VM Oracle):** o procedimento de rollback
  na VM Oracle e a ativação em produção de overlays opcionais **ainda não
  possuem evidência de execução validada na VM real** e exigem janela
  operacional controlada.

## Rollback e incidente

1. Interrompa a promoção e preserve o SHA, logs sanitizados e `X-Request-Id`.
2. Verifique `docker compose ps`, health check, migration aplicada e último
   backup.
3. Prefira reverter por uma PR/hotfix compatível; não faça `git reset --hard`
   em uma VM com mudanças locais sem backup.
4. Se houver alteração de banco, siga o checklist da migration e confirme
   compatibilidade antes de voltar o código.
5. Após recuperação, execute smoke/integration/homologação e registre causa,
   impacto e ação corretiva na Issue correspondente.
