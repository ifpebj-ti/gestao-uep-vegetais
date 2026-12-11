# Contrato de Autenticação e Sessão Autoritativa (Issue #228)

Este documento especifica o contrato HTTP do backend do Terrarium para a validação autoritativa de sessão (`GET /api/auth/me`) e revogação ativa (`POST /api/auth/logout`), projetado para integração com a PR #227 (`feat/professor-fruticultura`).

---

## 1. `GET /api/auth/me`

Consulta os dados autoritativos do usuário atualmente autenticado a partir do token JWT.

- **Método HTTP:** `GET`
- **Caminho:** `/api/auth/me`
- **Cabeçalho obrigatório:** `Authorization: Bearer <token>`
- **Autenticação:** Obrigatória. O token é validado criptograficamente (HMAC-SHA256) e sua versão (`versaoSessao`) deve coincidir com a versão atual no banco. O usuário deve estar ativo (`ativo == true`) e com e-mail confirmado (`email_verificado == true`).

### Respostas

#### 200 OK
Retorna os dados consolidados da entidade do usuário persistida no PostgreSQL:

```json
{
  "id": "c0a80101-0000-0000-0000-000000000001",
  "nome": "Isabela Santos",
  "email": "isabela@ifpe.edu.br",
  "role": "PROFESSOR",
  "uep": "fruticultura"
}
```

- `id` (UUID): Identificador único do usuário.
- `nome` (string): Nome completo cadastrado.
- `email` (string): E-mail institucional do usuário.
- `role` (string): `"ADMIN"` | `"PROFESSOR"` | `"ALUNO"` | `"USUARIO"`.
- `uep` (string \| null): `"olericultura"` | `"fruticultura"` | `null` (para administradores e discentes sem UEP direta).

#### 401 Unauthorized
Retornado quando:
- Cabeçalho `Authorization` ausente ou mal formatado.
- Token com assinatura inválida ou adulterada.
- Token expirado.
- Token revogado (versão de sessão desatualizada após logout).
- Usuário desativado ou não encontrado no banco.

Cabeçalho de resposta:
```http
WWW-Authenticate: Bearer
```

Corpo:
```json
{
  "erro": "Usuario nao autenticado"
}
```

---

## 2. `POST /api/auth/logout`

Revoga ativamente a sessão atual do usuário, invalidando o token JWT para quaisquer requisições subsequentes.

- **Método HTTP:** `POST`
- **Caminho:** `/api/auth/logout`
- **Cabeçalhos:**
  - `Authorization: Bearer <token>`
  - `X-XSRF-TOKEN: <token-csrf>` (proteção CSRF)
- **Autenticação:** Obrigatória.

### Mecanismo de Revogação

O backend utiliza o controle de versão de sessão (`versao_sessao` no banco de dados):
1. A cada login, o token JWT gerado recebe a claim assinada `versaoSessao: N`.
2. No logout, o endpoint incrementa atomicamente `usuario.versaoSessao` para `N + 1` e persiste no banco.
3. O `SecurityFilter` compara a claim do token com o valor do banco. Tokens anteriores à versão atual são rejeitados imediatamente com HTTP 401.

### Respostas

#### 200 OK
```json
{
  "message": "Sessao encerrada com sucesso"
}
```

#### 401 Unauthorized
Retornado se o token já for inválido, ausente ou já tiver sido revogado.

---

## 3. Claim `uep` no JWT

O `TokenService.gerarToken(usuario)` inclui a claim `"uep"` quando preenchida na entidade:

```json
{
  "iss": "gestao-uep-api",
  "sub": "<uuid-do-usuario>",
  "versaoSessao": 0,
  "nome": "Carlos Silva",
  "role": "PROFESSOR",
  "uep": "olericultura",
  "exp": 1732990000
}
```

> **Aviso de Segurança (AppSec):** A claim `uep` no JWT serve apenas para conveniência e leitura rápida no cliente. O frontend e o backend tratam **sempre** a resposta de `GET /api/auth/me` e a checagem no banco de dados como a única autoridade final.

---

## 4. Fluxos de Entrada e Remoção do Cadastro Manual (Issue #177)

Após a adoção do login institucional com Google, a jornada de autenticação do frontend segue estas regras:

- **Login institucional com Google (`POST /api/auth/login/google`):** apresentado como opção principal (**Continuar com Google**). O backend valida a assinatura do token Google e exige correspondência entre o domínio hospedado (`hd`) e os domínios autorizados (`@discente.ifpe.edu.br` para discentes e `@belojardim.ifpe.edu.br` para docentes); contas fora dos domínios institucionais são rejeitadas com HTTP `422`. Quando `VITE_GOOGLE_CLIENT_ID` está ausente, a interface informa indisponibilidade e mantém o botão desabilitado, sem simulação ou bypass.
- **Remoção do cadastro manual no frontend:** a página `RegisterPage`, a rota `/register` e o link *"Ainda não tem uma conta? Crie aqui"* foram removidos. Qualquer acesso direto a `/register` é redirecionado para `/login`.
- **Fluxos preservados:** o acesso por **e-mail e senha** (`POST /api/auth/login`, exibido sob demanda via *Entrar com e-mail e senha*) permanece ativo para compatibilidade com contas já cadastradas, administradores (`ADMIN`) e professores convidados, junto com aceite de convite (`/aceitar-convite`), confirmação de e-mail (`/confirm-email`) e recuperação de senha (`/forgot-password`). Nenhum usuário ou registro persistido é removido.

### Provisionamento de perfis (Issue #244)

- `POST /api/auth/registrar` permanece apenas para compatibilidade de cliente legado: retorna HTTP `202` e uma orientação genérica ao login Google, sem criar conta, consultar se o endereço já existe ou enviar confirmação.
- No primeiro login Google, o backend cria `ALUNO` somente depois de verificar o ID token, `email_verified`, o domínio institucional discente e a correspondência do claim `hd` com o domínio do e-mail. O `subject` Google fica persistido na conta.
- `PROFESSOR` nunca é criado a partir do domínio. Uma conta docente deve ser criada pela administração e ativada pelo aceite do convite. Depois disso, o Google pode vincular o `subject` à conta persistida.
- Contas existentes mantêm papel, credenciais e acesso. A classificação do endereço não altera contas legadas; ela apenas limita o perfil de uma conta nova provisionada pelo SSO.
- Respostas do Google para conta ausente, inativa, convite pendente ou identidade conflitante usam o mesmo HTTP `401` e mensagem genérica. Tokens inválidos e identidades sem domínio institucional seguem tratados como falhas de credencial/domínio.

## 5. Confirmação segura de e-mail e erros da API (Issue #245)

Novos e-mails de confirmação apontam para `GET /api/auth/confirmacao`, servido pelo backend. O token fica no fragmento (`#token=...`), é removido do histórico assim que a página carrega e só é enviado depois de uma ação explícita do usuário. A página solicita o CSRF existente em `GET /api/auth/csrf` e confirma por `POST /api/auth/confirmar-email` com JSON `{ "token": "..." }` e o cabeçalho CSRF retornado. A confirmação é de uso único.

- Novos tokens começam com `ce2_`, expiram em **1 hora** e só são consumidos por POST.
- Convites de professor continuam expirando em **24 horas**.
- Por compatibilidade, um token antigo sem prefixo ainda pode ser consumido pelo GET legado enquanto sua expiração já gravada estiver ativa (no máximo 24 horas desde a emissão). GET sem token legado ou com token `ce2_` responde `405` e não consome token. O POST aceita tokens novos e antigos enquanto válidos.
- Tokens são persistidos somente como hash. Tokens inválidos, expirados ou repetidos retornam erro genérico.

Respostas de erro da API usam o envelope `{ "codigo": "...", "erro": "...", "requestId": "..." }` e o mesmo identificador no cabeçalho `X-Request-Id`. Os códigos estáveis incluem `DADOS_INVALIDOS` (400), `AUTENTICACAO_NECESSARIA` ou `CREDENCIAIS_INVALIDAS` (401), `ACESSO_NEGADO` (403), `RECURSO_NAO_ENCONTRADO` (404), `METODO_NAO_SUPORTADO` (405), códigos de conflito de estado/integridade (409), `TIPO_MIDIA_NAO_SUPORTADO` (415), `REGRA_NEGOCIO` (422) e `ERRO_INTERNO` (5xx). As mensagens não expõem tokens, SQL, causas ou detalhes internos.
