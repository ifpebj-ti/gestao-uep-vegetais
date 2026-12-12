# Plano: auditoria administrativa

Design adotado para implementar os critérios da issue: [design da auditoria administrativa](../superpowers/specs/2026-12-08-auditoria-administrativa-design.md).

## Resultado

Eventos de auditoria persistidos para mudanças administrativas, correlacionados com respostas e logs por `X-Request-Id`. As operações cobertas não gravam segredos nem serializam entidades completas. A retenção não tem prazo padrão: o expurgo só roda se `app.audit.retention-days` for configurado com valor positivo.

## Restrições globais

- A migração deve ser aditiva e não pode reescrever os dados de produção.
- Eventos são escritos na mesma transação da mutação sempre que ambas usam o banco.
- `eventos_auditoria` não terá endpoint público nem métodos de edição; o ator não terá FK para que a trilha sobreviva à remoção da conta.
- Snapshots são mapas explícitos de allowlist. Nunca registrar senha/hash, JWT, token, segredo OAuth, corpo de requisição, query string, cabeçalho de autenticação, nome, e-mail ou IP.
- `X-Request-Id` recebido só será propagado se for UUID válido; caso contrário o servidor gera UUID. O MDC deve ser limpo ao final de cada requisição.
- O fluxo de autorregistro usa ator `ANONYMOUS` sem UUID; confirmação de convite usa o ator validado; tarefa interna usa `SYSTEM` sem UUID.
- Logs incluem pares key-value sem duplicar snapshots completos. Não logar query string.
- Retenção ausente ou zero desabilita o expurgo automático. Alertas são documentados para integração posterior, sem adicionar SIEM externo.
- Manter compatibilidade com os contratos HTTP existentes, salvo o novo cabeçalho de resposta.

## Tarefas

1. **Infraestrutura comum**
   - Criar entidade/repositório e migração V24 para eventos JSONB e índices por data, request ID, ator, ação e recurso.
   - Implementar contexto de request ID, filtro servlet, cabeçalho de resposta, MDC e log de conclusão com método/rota/status/duração.
   - Implementar serviço transacional de auditoria que capture ator e request ID, registre evento por allowlist e emita log correlacionável.
   - Implementar expurgo configurável/desabilitado por padrão e testes do serviço.
2. **Contas e convites**
   - Instrumentar administração de professor (criar, editar, mudar UEP/status, emitir e reenviar convite), autorregistro, confirmação de e-mail, convite aceito e logout/revogação de sessão quando aplicável.
   - Registrar antes/depois mínimos e resultados do envio sem gravar email ou token.
   - Testar cobertura, resultado, request ID e ausência de dados sensíveis.
3. **Turmas, canteiros, modelos e pomar**
   - Instrumentar criação de turma e entrada/alteração de UEP decorrente; alterações de responsáveis de canteiro e quadra; operações administrativas de modelo de cultivo e quadras/plantas/manejos/equipamentos.
   - Usar snapshots explícitos com IDs, status, UEP e campos mínimos adequados a cada ação.
   - Testar before/after e persistência transacional para cada tipo de vínculo e recurso.
4. **Operação e validação de ponta a ponta**
   - Documentar consultas, controle de acesso, configuração de retenção, alertas recomendados e resposta a incidentes.
   - Testar propagação HTTP/CORS do request ID, falhas, limpeza do MDC, execução do expurgo e migração/atomicidade em PostgreSQL.
   - Rodar a suíte backend e validação de tipos/build frontend se disponível.

## Sequência e dependências

Executar uma tarefa por vez, com revisão de escopo e qualidade após cada uma. A tarefa 1 define a API de auditoria que as tarefas 2 e 3 usam; a tarefa 4 consolida e valida a entrega completa. Abrir uma PR individual para a issue #243 baseada na branch `codex/issue-242-concurrency`.

## Critério de conclusão

Cada mutação listada persiste evento mínimo e correlacionável, sem dados proibidos; request ID aparece na resposta/log/evento; expurgo só roda com retenção configurada; documentação operacional e testes passam. A PR é draft e referencia `Closes #243`.
