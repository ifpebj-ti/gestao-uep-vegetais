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

### Inventário técnico observado no código

Este inventário descreve categorias e campos persistidos identificados nas
entidades atuais; não define base legal, necessidade institucional ou prazo de
retenção. A finalidade e a minimização de cada campo devem ser confirmadas pelo
controlador e pelo encarregado de dados.

| Categoria | Exemplos de dados/campos | Onde aparece | Observação de segurança/privacidade |
| --- | --- | --- | --- |
| Conta e vínculo institucional | nome, e-mail, papel, UEP, estado ativo/verificado, data de criação e versão de sessão | `Usuario` | A senha persistida deve ser hash de senha; nunca documentar ou registrar seu valor. `googleSubject` é identificador do provedor e também dado pessoal. |
| Autenticação reforçada e confirmação | segredo MFA cifrado, hash de códigos de recuperação/desafios, tentativas e validade; hash de token de confirmação de e-mail | `MfaLoginChallenge`, `MfaRecoveryCode`, `EmailVerificationToken` | Tokens e códigos em claro não devem ir para logs, Issues, métricas ou documentação. |
| Convites docentes | usuário associado, hash do token, criação, expiração, uso e invalidação | `ConviteProfessor` | Token em claro é credencial temporária; tratar como segredo. |
| Turma e equipe | nome/código da turma, professor, alunos, UEP e ano/semestre | `Turma` e vínculo `turma_alunos` | Relações acadêmicas identificam participação de estudantes. |
| Registros agrícolas | cultura, canteiro, ciclo, dados de manejo e alterações de ficha; autor e papel quando registrados | entidades de canteiro e histórico | Podem ser associados a estudante/professor por autoria e contexto da equipe. |
| Auditoria administrativa | ator/papel, ação, tipo e identificador do recurso, resultado, horário, request ID e valores antes/depois conforme o evento | `EventoAuditoria` | Não incluir credenciais, tokens ou payloads desnecessários; retenção depende de configuração explícita. |
| Dados mantidos no navegador | registros de colheita, tarefas e histórico de alunos | `localStorage` (ver `docs/user-manual.md`) | Não sincronizam entre dispositivos e são removidos no logout implementado. |

O inventário é técnico e parcial: deve ser revalidado quando entidades,
integrações ou finalidades mudarem. Não foi localizado neste repositório um
prazo formal aprovado para cada categoria.

## Controles implementados no código e nos workflows

Os itens abaixo possuem evidência direta na implementação atual do repositório:

- **Autenticação:** Google Identity Services é validado no backend; o frontend
  não promove papel pelo domínio do e-mail.
- **Sessão e tokens:** sessões usam JWT stateless com validação autoritativa de
  status, versão e confirmação no servidor (`SecurityConfigurations.java`).
- **Proteção HTTP:** CORS aceita apenas origens explícitas (rejeita `*`); CSRF
  permanece ativo para métodos mutáveis (`CookieCsrfTokenRepository` e
  `XorCsrfTokenRequestAttributeHandler`).
- **Autorização server-side:** o servidor aplica autorização por papel (`ADMIN`,
  `PROFESSOR`, `ALUNO`) e vínculo de UEP (`CanteiroAuthorizationService`,
  `FruticulturaService`, `TurmaService`); estado de `localStorage` não é
  fronteira de segurança.
- **Cabeçalhos de segurança:** CSP, HSTS, `nosniff`, `DENY` e política de
  referrer são aplicados conforme `docs/security-hardening.md`.
- **Expurgo agendado de auditoria:** o backend possui `AuditoriaExpurgoService`,
  que remove eventos de auditoria antigos diariamente às 03:00 UTC **somente
  quando** a propriedade `app.audit.retention-days` for configurada com valor
  maior que `0` (o padrão atual é `0`, ou seja, inativo até configuração
  explícita do ambiente).
- **Limpeza local no logout:** ao encerrar a sessão, `authService.ts` remove do
  `localStorage` do navegador chaves de sessão e dados operacionais locais
  (incluindo registros de colheita de Olericultura, tarefas e histórico de
  alunos).
- **Gates de segurança na CI:** Semgrep (SAST), CodeQL, OWASP ZAP (DAST) e
  Trivy são executados como gates de PR; falhas não devem ser contornadas
  desabilitando o job.

## Obrigações e lacunas pendentes (LGPD)

Este repositório **não declara conformidade integral com a LGPD**. As lacunas e
obrigações abaixo permanecem pendentes de implementação ou definição
institucional:

- **Exclusão definitiva de conta e dados do titular:** ainda não existe fluxo
  automatizado self-service de exclusão/anonimização definitiva de conta ou
  portabilidade na aplicação. Essa demanda funcional é acompanhada pela
  [Issue #38 (`[US-32] Exclusao Definitiva de Conta e Dados (Compliance LGPD)`)](https://github.com/ifpebj-ti/gestao-uep-vegetais/issues/38),
  que este documento complementa sem duplicar nem encerrar.
- **Definição de prazos formais de retenção:** a retenção de eventos de
  auditoria (`app.audit.retention-days`), logs operacionais e backups de banco
  precisa ser formalmente definida e configurada pelo controlador do ambiente.
- **Persistência local residual em fluxos específicos:** registros de colheita
  de Olericultura, tarefas e histórico de alunos ainda utilizam `localStorage`
  do navegador (ver `docs/user-manual.md`) e não passam por trilha de auditoria
  no servidor.
- **Validação jurídica e governança institucional:** bases legais, termo de
  ciência/aviso de privacidade e atendimento formal aos direitos do titular
  dependem do encarregado de dados (DPO) e da política institucional do IFPE.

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
