# Segurança, privacidade e LGPD

Este guia resume controles operacionais e de privacidade do sistema. Ele não é
parecer jurídico e não substitui a política institucional do IFPE, o canal do
encarregado ou as decisões formais de tratamento de dados.

## Dados e finalidade

O sistema pode tratar dados de conta e operação necessários para autenticação,
vínculo institucional, gestão de UEP/turma, registros de cultivo e suporte. A
coleta deve ser limitada à finalidade do fluxo; não inclua dados pessoais em
logs, métricas, traces, fixtures públicos, documentação ou bundles frontend.

O identificador `X-Request-Id` é um correlacionador técnico, não um substituto
de nome, e-mail ou matrícula. Use-o para suporte sem copiar payloads.

## Controles técnicos

- Google Identity Services é validado no backend; o frontend não promove papel
  pelo domínio do e-mail.
- Sessões usam JWT stateless com validação autoritativa de status, versão e
  confirmação no servidor.
- CORS aceita origens explícitas; CSRF permanece ativo para métodos mutáveis.
- O servidor aplica autorização por papel e UEP; estado de `localStorage` não é
  fronteira de segurança.
- Cabeçalhos de segurança, CSP, HSTS, `nosniff`, `DENY` e política de referrer
  são aplicados conforme `docs/security-hardening.md`.
- Scans Semgrep, CodeQL, ZAP e Trivy são gates da CI; falhas não devem ser
  contornadas por desabilitar o job.

## Retenção e acesso

Credenciais, `.env`, dumps e artefatos de homologação ficam fora do Git e devem
ter acesso nominal mínimo. A retenção operacional deve ser definida pelo
responsável do ambiente e executada nos volumes/logs correspondentes; este
repositório não autoriza guardar dados reais para facilitar testes.

Auditoria administrativa, quando aplicável, deve seguir
[`auditoria-administrativa-runbook.md`](auditoria-administrativa-runbook.md),
com acesso restrito e preservação de evidências.

## Solicitações e incidentes

1. Não apague evidências nem responda a um incidente colando dados pessoais em
   Issues públicas.
2. Registre apenas ambiente, horário UTC, versão/commit, impacto e
   `X-Request-Id`.
3. Encaminhe pedidos de acesso, correção, eliminação ou informação ao canal
   institucional do controlador/encarregado, conforme a política do IFPE.
4. Para suspeita de credencial exposta, revogue/rotacione no ambiente seguro e
   abra um registro privado de incidente; nunca faça commit do segredo.

## Checklist de uma alteração

- [ ] A finalidade e os dados tratados estão claros.
- [ ] A mudança evita payload, token, senha, e-mail real e identificadores
  desnecessários em logs/testes/documentação.
- [ ] Autorização server-side foi coberta por teste quando há rota protegida.
- [ ] Retenção, backup, acesso e rollback foram avaliados.
- [ ] A CI de segurança e a revisão adequada foram executadas.
