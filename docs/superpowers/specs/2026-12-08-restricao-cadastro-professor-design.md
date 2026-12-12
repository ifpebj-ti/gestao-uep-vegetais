# Design: criação de PROFESSOR apenas por convite

## Intenção

Corrigir a elevação de privilégio em `/api/auth/registrar` e `/api/auth/login/google`: o domínio do e-mail não deve criar ou promover automaticamente uma conta PROFESSOR. Professores novos devem surgir por criação administrativa e ativação por convite. A autenticação de alunos continua apoiada em identidade Google institucional verificada e vínculo `subject` persistido.

## Abordagens

1. **Exigir pré-cadastro de todos os alunos.** O Google só autentica um registro já criado por operador. É mais restritivo, mas o repositório não apresenta importação ou fluxo de convite de alunos; os alunos entram em turmas depois de obter uma conta.
2. **Provisionar ALUNO apenas por SSO institucional verificado (escolhida).** Google valida assinatura, e-mail verificado e domínio hospedado exato; um primeiro acesso no domínio discente cria somente ALUNO e grava o `subject`. Convites administrativos seguem como o único caminho para PROFESSOR. Mantém a entrada discente existente via código de turma.
3. **Manter cadastro manual de ALUNO e limitar o papel PROFESSOR.** Evita mudanças no endpoint, mas diverge do fluxo oficial Google adotado em #177 e não atende a exigência de validar ALUNO por SSO.

## Decisões e limites

- A criação pública por senha fica desativada com resposta HTTP 202 genérica e idêntica para emails novos ou existentes. O endpoint não grava usuário nem envia confirmação; evita enumeração e mantém uma resposta compatível com o fluxo assíncrono de cadastro.
- Google pode provisionar apenas ALUNO em `discente.ifpe.edu.br`, após validação do token, `email_verified` e igualdade entre `hd` e domínio do e-mail.
- A decisão de permitir primeiro provisionamento discente por Google institucional verificado foi confirmada pelo usuário.
- Para `belojardim.ifpe.edu.br`, Google só autentica uma conta já persistida e ativa; não cria usuário. O papel salvo é preservado para compatibilidade de contas legadas. Uma conta PROFESSOR criada por convite mantém o papel, aguarda aceite, e então pode vincular o Google `subject`.
- A exceção `ifl1@discente.ifpe.edu.br` sai da classificação e da validação de email docente para novos convites ou alterações de endereço. Contas legadas já persistidas continuam com papel atual e podem ser editadas sem trocar o email; a autenticação busca primeiro pelo `subject` e, em seguida, pelo email validado e não altera o papel.
- Respostas de login Google que não completam autenticação usam status e corpo genéricos para conta ausente/inativa/convite pendente/conflito de `subject`, reduzindo enumeração. Tokens inválidos continuam distinguidos por erro de credencial externa.
- Não haverá migração que apague ou reescreva contas. Os papéis existentes e os vínculos persistidos são preservados.

## Critérios de sucesso

- Nenhum cadastro público cria PROFESSOR ou ALUNO.
- Primeiro Google SSO discente cria ALUNO somente após prova institucional verificada e persiste `subject`.
- Google não cria PROFESSOR; professor criado por convite entra somente após aceite e autentica com a conta existente.
- A exceção hardcoded deixa o código; uma conta legada existente continua autenticável sem promoção/demotion.
- Repostas genéricas para caminhos de autenticação sem conta elegível.
- Testes cobrem domínios de docente/discente, a exceção removida, convite, SSO e compatibilidade de contas existentes.

## Arquivos esperados

`EmailInstitucionalService`, `AuthController`, testes de autenticação/identidade e contrato HTTP de autenticação.
