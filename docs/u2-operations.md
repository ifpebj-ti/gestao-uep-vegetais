# Operação da U2

Este runbook reúne os caminhos verificados para executar, testar, publicar e
recuperar o Terrarium. Os arquivos especializados continuam sendo a fonte de
detalhes: [estratégia de testes](testing-strategy.md), [deploy Oracle](deploy-oracle.md),
[homologação](homologation-runbook.md), [hardening](security-hardening.md) e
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

Os thresholds atuais de cobertura são 70% de linhas para backend e frontend.
90% é a meta evolutiva da U2 acompanhada pela [Issue #293](https://github.com/ifpebj-ti/gestao-uep-vegetais/issues/293),
não um resultado que possa ser declarado antes da CI produzir o relatório.

## Homologação

Use o ambiente isolado descrito em
[`homologation-runbook.md`](homologation-runbook.md). Ele executa integração
com PostgreSQL, smoke tests full-stack, restore/verificação de banco e coleta
de evidências sanitizadas. Nunca aponte os arquivos de homologação para
produção nem reutilize volumes do ambiente principal.

## Deploy Oracle

O deploy oficial ocorre pelo workflow `Deploy to Oracle VM` após push na `main`.
Ele usa `OCI_HOST`, `OCI_USER` e `OCI_SSH_PRIVATE_KEY`, realiza backup de
alterações locais, `git pull --ff-only`, `docker compose config --quiet` e
recria a stack sem remover volumes nomeados. A configuração `.env` permanece
somente na VM.

Antes de uma janela de produção, confirme secrets, `.env`, backup, migrations,
health check e rollback. Consulte [`deploy-oracle.md`](deploy-oracle.md) e o
checklist de migration específico quando houver alteração de banco.

## Saúde, observabilidade e carga

O health check interno do backend é `/actuator/health`; o endpoint deve ser
usado apenas conforme a proteção configurada no Compose/Caddy. Logs devem ser
correlacionados por `X-Request-Id` sem guardar tokens ou payloads.

O diagnóstico de latência e disponibilidade deve usar os artefatos e dashboard
da [Issue #290](https://github.com/ifpebj-ti/gestao-uep-vegetais/issues/290) e
da PR vinculada quando estiverem na `main`. O teste de carga k6 e seus limites
estão rastreados na [Issue #289](https://github.com/ifpebj-ti/gestao-uep-vegetais/issues/289)
e na [PR #297](https://github.com/ifpebj-ti/gestao-uep-vegetais/pull/297).
Não execute carga contra produção sem janela, limite de VUs e autorização.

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
