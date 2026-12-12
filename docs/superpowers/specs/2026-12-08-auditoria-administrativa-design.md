# Design: auditoria administrativa e correlação de requisições

## Intenção

Atender à issue #243, permitindo reconstruir mutações administrativas e correlacionar o evento persistido, os logs e a resposta HTTP sem gravar credenciais, tokens ou cópias desnecessárias de dados pessoais. O backend já mantém histórico da ficha de campo, mas não oferece uma trilha administrativa uniforme nem um identificador de requisição nos logs.

## Objetivos

- Persistir eventos de sucesso para criação, alteração, desativação e mudança de UEP de contas, convites e mudanças de vínculo relevantes.
- Registrar autor, papel, ação, recurso, valores mínimos anteriores e novos, timestamp, resultado e `requestId`.
- Retornar `X-Request-Id` em respostas e incluir o mesmo valor nos logs estruturados.
- Manter eventos consultáveis internamente e documentar retenção, alertas e resposta a incidentes.
- Cobrir privacidade, correlação, retenção e fluxo de auditoria com testes.

## Fora de escopo

- Criar interface ou endpoint público para consultar auditoria.
- Registrar corpos HTTP, cabeçalhos de autenticação, endereços IP ou conteúdo completo de fichas.
- Trocar a infraestrutura de logs ou implantar uma plataforma externa de SIEM/alertas.
- Substituir o histórico funcional já existente da ficha de campo.

## Abordagens consideradas

1. **Somente logs estruturados.** Menor alteração no banco, mas não oferece trilha transacional consultável e sujeita a mesma rotação dos logs operacionais.
2. **Somente tabela de auditoria.** Mantém eventos junto às mutações, mas não correlaciona por si só logs e respostas HTTP.
3. **Híbrida (proposta).** Tabela append-only para eventos administrativos, filtro HTTP para propagar `X-Request-Id` e MDC para logs key-value. É a única abordagem que atende conjuntamente persistência, correlação, investigação e minimização de dados pedidas pela issue.

## Proposta de desenho

### Evento de auditoria

Adicionar uma tabela PostgreSQL `eventos_auditoria` com UUID, instante UTC, `request_id`, identificador e papel do ator (sem chave estrangeira para preservar a trilha após remoção da conta), ação, tipo e identificador do recurso, resultado e snapshots JSONB anterior/novo. Um serviço de auditoria recebe comandos explícitos das operações de negócio e grava apenas campos de uma allowlist. O evento é inserido na mesma transação da mutação quando ambas pertencem ao banco; não haverá endpoint de escrita nem operações de atualização/remoção na aplicação.

Os snapshots não conterão senha/hash, JWT, token de convite/confirmação, segredo OAuth, cabeçalhos, corpo bruto, nome ou e-mail quando o UUID já identificar a conta. Alterações de UEP, status e relações guardam apenas os valores mínimos necessários para explicar a decisão. A ação de envio de convite registra resultado, nunca o token ou o conteúdo do e-mail. Eventos de falha sem mutação ficam nos logs; tentativas negadas não criam snapshots de dados.

### Cobertura das operações

- Administração de professores: criação, edição de nome/contato/UEP, status, convite e reenvio.
- Fluxos de conta que alterem identidade ou acesso: registro/ativação e exclusão, onde existentes.
- Vínculos de alunos com turmas, canteiros e quadras de pomar, incluindo alterações em lote.
- Mudanças de UEP e ações administrativas equivalentes identificadas nos serviços existentes.

Cada ação usa uma chave estável (por exemplo, `professor.uep.alterada` ou `canteiro.responsaveis.alterados`) e registra antes/depois com campos explícitos, nunca serializando entidades inteiras.

### Correlação HTTP e logs

Um `OncePerRequestFilter` valida o `X-Request-Id` recebido como UUID; se ausente ou inválido, gera um UUID novo. O filtro coloca o valor no MDC durante toda a requisição, inclui-o no cabeçalho de resposta e o remove em `finally`. O formato de log inclui pares key-value para request ID, método, rota sem query string, status e duração. Não se registra body, query string, token ou cabeçalho de autorização. As respostas mantêm seus formatos atuais; a correlação é exposta pelo cabeçalho.

Operações administrativas acrescentam `auditEventId`, ação e recurso aos logs quando útil. Os logs não duplicam snapshots completos do evento.

### Retenção e operação

A aplicação não deve escolher um prazo legal por conta própria. A LGPD determina término do tratamento quando a finalidade for alcançada ou os dados deixarem de ser necessários e admite conservação nas hipóteses do art. 16; a ANPD informa que a LGPD não fixa um prazo geral e que o período depende da circunstância e finalidade. Portanto, a retenção será configurável e não terá valor padrão: a tarefa de expurgo permanece desabilitada quando a configuração estiver ausente ou for zero. O ambiente de produção deve configurar o prazo e a destinação aprovados pelo controlador/encarregado antes de ativar expurgo automático.

Documentar consultas internas por período, ator, ação, recurso e `requestId`; controle de acesso ao banco/logs; decisão de expurgo; resposta a incidente; e alertas recomendados para rajadas de desativação, mudança de UEP e remoção de vínculos. O repositório não configura atualmente um SIEM; a entrega define critérios e consultas para integração posterior.

Para autor de eventos, fluxos autenticados usam o UUID e papel do principal validado. No autorregistro ainda não autenticado, o ator é `ANONYMOUS` sem UUID e a conta criada é o recurso; na confirmação de convite/e-mail, o ator é a conta após validação do token. Eventos iniciados por tarefa interna usam `SYSTEM` sem UUID de pessoa.

Como não há sistema de alertas identificado no repositório, a primeira entrega documenta regras e consultas, sem integração externa.

## Restrições e riscos

- A tabela e os eventos podem conter identificadores de pessoas; limitar acesso e retenção é parte do controle de privacidade.
- A trilha é append-only na API, mas não inviolável contra uma credencial de banco com permissão de alteração. A proteção operacional de privilégios deve constar no runbook.
- O envio de e-mail é externo à transação do banco; auditar estado persistido e resultado do envio sem afirmar atomicidade entre os dois sistemas.
- Gravar o resultado SMTP em executor separado após o commit. Isso evita pedir uma segunda conexão transacional enquanto a thread HTTP ainda retém a conexão original. A fila aguarda picos temporários do banco e é drenada no encerramento gracioso. Se o processo parar abruptamente ou o registro falhar, manter o evento de solicitação e emitir log correlacionado; a operação de e-mail já concluída não deve ser repetida automaticamente.
- A issue não informa o prazo de retenção nem o destino dos alertas. Estes pontos permanecem decisões do responsável pelo tratamento e da operação.

## Validação prevista

- Testes de serviço para mutações, pares antes/depois, ator e `requestId`.
- Testes que percorrem todos os fluxos de mutação cobertos e verificam persistência do evento.
- Testes de privacidade que serializam os eventos e provam ausência de senha, tokens, segredo OAuth, email e dados fora da allowlist.
- Teste HTTP de geração/validação e propagação do `X-Request-Id`, MDC e limpeza do contexto entre requisições.
- Testes do expurgo configurável, preservando eventos dentro do período definido.
- Teste de integração com PostgreSQL que confirma que a mutação e seu evento persistem ou falham juntos.

## Referências

- Issue: [#243 — auditoria administrativa e logs correlacionáveis](https://github.com/ifpebj-ti/gestao-uep-vegetais/issues/243).
- Lei 13.709/2018, arts. 15–16: [Planalto](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm).
- ANPD, perguntas frequentes sobre período de tratamento: [ANPD](https://www.gov.br/anpd/pt-br/acesso-a-informacao/perguntas-frequentes).
