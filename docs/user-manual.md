# Manual de uso

## Escopo e limitações

O Terrarium é uma aplicação web para gestão de UEPs de Vegetais. Este manual
complementa a [Issue #45 (`[US-10] Manual do Usuário`)](https://github.com/ifpebj-ti/gestao-uep-vegetais/issues/45),
sem substituí-la nem encerrá-la automaticamente. O acesso e as
ações disponíveis dependem do perfil retornado pelo servidor e da UEP vinculada
à conta. O frontend não é uma fonte de autorização: alterar estado no navegador
não concede acesso a outra UEP ou perfil.

O login institucional com Google é o caminho recomendado. O projeto também
mantém telas e endpoints de credenciais, confirmação de e-mail e MFA para os
fluxos suportados pelo ambiente; eles não devem ser tratados como atalho para
alterar papel ou UEP.

## Primeiro acesso

1. Abra a URL fornecida pela equipe responsável pelo ambiente.
2. Na tela de login, escolha `Continuar com Google` e conclua o login com a
   conta institucional autorizada.
3. Aguarde a validação do perfil pelo backend. O papel e a UEP exibidos devem
   corresponder ao cadastro no servidor.
4. Se a aplicação pedir troca de senha inicial, conclua o fluxo antes de
   utilizar os módulos protegidos.
5. Se o perfil de aluno ainda não possuir UEP/turma, use
   `/aluno/entrar-turma` quando essa opção aparecer e siga o convite/código
   fornecido pelo professor.

Não compartilhe credenciais, tokens, códigos MFA ou capturas com dados pessoais.
Em caso de erro de rede, anote o horário e o `X-Request-Id` exibido na resposta
ou informado pelo suporte, sem copiar o conteúdo da requisição.

## Perfis e jornadas

| Perfil | Acesso principal | Observações |
| --- | --- | --- |
| ALUNO | Onboarding e módulos da UEP vinculada | Deve entrar em uma turma quando ainda não houver vínculo; não administra usuários. |
| PROFESSOR — Olericultura | Mapa, canteiros, cronograma, colheita, irrigação, turmas e configurações | As ações são limitadas à UEP Olericultura atribuída. |
| PROFESSOR — Fruticultura | Pomar, áreas, turmas, colheita, modelos de culturas, irrigação, equipamentos e configurações | As ações são limitadas à UEP Fruticultura atribuída. |
| ADMIN | Painel administrativo `/admin` | O perfil administrativo não deve ser usado para presumir acesso transversal às áreas pedagógicas. |

As rotas podem evoluir. Use a navegação da aplicação e os contratos publicados
em `docs/` como referência; links diretos antigos podem ser removidos.

## Conta e segurança

- Use somente o botão oficial de login Google ou o fluxo de credenciais exibido
  pela aplicação.
- Mantenha a MFA ativa quando configurada em `/account/security`.
- Faça logout ao terminar uma sessão compartilhada.
- Não reutilize senha, não envie token por chat e não desative controles do
  navegador para contornar uma mensagem de erro.
- O servidor é responsável por validar sessão, papel, UEP e status ativo.

## Problemas comuns

### "Não foi possível conectar ao servidor"

Confirme a conexão e a disponibilidade do ambiente. Se persistir, registre
horário, navegador, tela afetada e `X-Request-Id`; não inclua senha, token ou
dados de alunos no chamado.

### Login concluído, mas acesso negado

O login prova a identidade, mas o backend ainda precisa reconhecer o papel,
status, confirmação e UEP. Não tente editar armazenamento local. Solicite ao
responsável pelo cadastro a conferência do perfil e da vinculação.

### Página 403

A rota não pertence ao perfil/UEP autorizado. Confirme se entrou com a conta
correta e encaminhe o `X-Request-Id` ao suporte. A tela 403 não deve ser
contornada alterando a URL ou o storage do navegador.

### Confirmação ou convite expirado

Solicite o reenvio pelo fluxo apropriado. Não reutilize links antigos nem cole o
token em um chamado; o backend aplica expiração e validação do convite.

## Limitações conhecidas

- **Persistência no servidor (API REST) vs. armazenamento local (`localStorage`):**
  - **Persistidos no backend (PostgreSQL via API REST):** autenticação e sessão,
    gestão administrativa de professores, criação/listagem/entrada em turmas
    (`/api/turmas`), canteiros, layout do terreno e fichas de Olericultura
    (`/api/canteiros`, `/api/olericultura/terreno`), módulos de Fruticultura
    (`/api/fruticultura/*`) e modelos de cultivo (`/api/modelos-cultivo`).
  - **Armazenados apenas localmente no navegador (`localStorage`), sem persistência
    no backend:** registros de colheita de Olericultura
    (`terrarium_uep_registros_colheita_v2`), tarefas de alunos
    (`terrarium_tarefas_alunos`) e histórico de alunos
    (`terrarium_historico_alunos`).
  - Por ficarem apenas no navegador atual, esses três tipos de registro **não
    sincronizam entre dispositivos ou navegadores** e **são apagados quando o
    usuário faz logout** (`authService.ts`). Não utilize esses campos como
    repositório definitivo sem registro externo.
- O login Google depende da configuração de client ID, origens autorizadas,
  domínio hospedado e disponibilidade do provedor.
- A suíte atual cobre backend, frontend, integração e homologação, mas não
  substitui uma jornada E2E automatizada em navegador.
- Recursos de Olericultura e Fruticultura aparecem conforme o perfil e a UEP
  efetivamente retornados pela API.
