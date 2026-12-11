# Design: confirmação de e-mail segura e erros rastreáveis

## Intenção

Atender à issue #245 removendo tokens novos das URLs de rede, evitando consumo por scanners de e-mail e tornando os erros HTTP da API estáveis, seguros e correlacionáveis por `X-Request-ID`. O usuário restringiu as alterações ao backend; portanto, a tela mínima de confirmação será servida pelo próprio backend e nenhum arquivo em `frontend/` será alterado.

## Abordagens consideradas

1. **POST com token ainda na query da URL.** É uma alteração pequena no endpoint, mas o navegador ainda solicita uma URL com o segredo; não satisfaz os critérios de histórico, Referer e logs.
2. **Fragmento na URL, página mínima do backend e POST após confirmação explícita (escolhida).** O fragmento não é enviado na navegação HTTP. Uma página pequena servida por uma rota pública do backend o lê, substitui a entrada atual do histórico por URL limpa e aguarda clique antes de enviar JSON ao endpoint POST. A página pede o CSRF existente em `/api/auth/csrf`; não é preciso editar `frontend/`. Novos tokens têm prefixo de versão e só são aceitos por POST. O POST aceita tokens antigos ainda válidos para entrada manual. GET conserva consumo temporário somente para tokens sem prefixo emitidos por versões anteriores, até a expiração persistida, em no máximo 24 horas; esse caminho não pode exigir clique sem editar o frontend antigo, então o prazo limita a exceção.
3. **Criar outro desafio CSRF com cookie/sessão antes do POST.** É redundante: a cadeia stateless do projeto já exige CSRF para métodos inseguros e o `fetchApi` gerencia o token existente.

**Escolha:** abordagem 2, adaptada à restrição de backend-only. Novos e-mails usarão a rota de confirmação hospedada em `/api` com o token no fragmento. GET sem token legado ou contendo token novo retorna `405 METODO_NAO_SUPORTADO` e não consome token. GET com token antigo consome somente durante a validade persistida desse token, preservando e-mails já enviados; o frontend antigo pode iniciar esse GET automaticamente, por isso essa exceção fica limitada à validade máxima preexistente de 24 horas. O POST aceita token novo ou antigo e continua aplicando consumo único.

## Objetivos

- Confirmar tokens novos por `POST /api/auth/confirmar-email` com token no corpo; GET sem token legado ou com token novo responde `405 METODO_NAO_SUPORTADO`, sem consumir tokens. POST também aceita tokens antigos ainda válidos inseridos manualmente.
- Servir uma página mínima de confirmação pelo backend em `/api/auth/confirmacao`, sem alterações no projeto `frontend/`; ler token do fragmento, limpar a URL antes de outras operações, solicitar clique explícito e usar o CSRF já existente.
- Aceitar por GET apenas tokens de confirmação no formato legado sem prefixo, já emitidos antes desta mudança. Sua validade gravada limita essa compatibilidade a no máximo 24 horas após emissão. Novas emissões sempre recebem um prefixo de versão e são recusadas pelo caminho GET.
- Requerer ação explícita para consumir token, preservando o preenchimento manual de token.
- Reduzir a validade de confirmação/reconfirmação para 1 hora e manter convites de professor em 24 horas, separando as constantes que hoje compartilham a mesma validade.
- Preservar consumo único, recusa uniforme de token inválido/expirado/repetido e armazenamento somente do hash.
- Padronizar respostas de validação, regra de negócio, recurso ausente, método, tipo de mídia e conflito, sem stack traces nem detalhes do banco.
- Centralizar o envelope de erro para que handlers locais de controllers (incluindo o de administração de professores) não retornem formatos sem código ou request ID.
- Retornar e propagar `X-Request-ID`; o filtro existente já cria/valida o ID, inclui o cabeçalho na resposta e registra a rota sem query string.
- Manter os campos legados `codigo` e `erro`; adicionar `requestId` ao corpo dos erros para facilitar suporte.

## Taxonomia proposta

| HTTP | Código estável | Uso |
|---|---|---|
| 400 | `DADOS_INVALIDOS` | Validação e corpo JSON malformado |
| 404 | `RECURSO_NAO_ENCONTRADO` | Recurso/rota inexistente |
| 405 | `METODO_NAO_SUPORTADO` | Método HTTP incompatível com a rota |
| 409 | Código de conflito existente, `CONFLITO_ESTADO` ou `CONFLITO_INTEGRIDADE` | Concorrência, duplicidade, transições de estado e integridade persistida |
| 415 | `TIPO_MIDIA_NAO_SUPORTADO` | `Content-Type` não aceito |
| 422 | `REGRA_NEGOCIO` | Regra de negócio já exposta como 422 |
| 401 | `AUTENTICACAO_NECESSARIA` ou `CREDENCIAIS_INVALIDAS` | Bearer ausente/inválido ou login inválido |
| 403 | `ACESSO_NEGADO` | CSRF inválido ou usuário autenticado sem permissão |
| 5xx | `ERRO_INTERNO` | Exceção inesperada tratada pelo advice MVC |

Cada corpo terá `codigo`, `erro` genérico e seguro e `requestId`. Respostas de 401/403 mantêm o status e os headers necessários (incluindo `WWW-Authenticate` para Bearer) com o envelope JSON comum.

## Fora de escopo e restrições

- Reusar a proteção CSRF existente para POST; não criar sessão, segundo mecanismo de cookie ou alterar qualquer arquivo em `frontend/`.
- Não alterar o prazo de convites de professor nem invalidar tokens já emitidos com expiração persistida.
- Não registrar token, corpo de requisição, query string ou stack trace em logs.
- Não alterar o envelope de sucesso nem remover compatibilidade de `erro` no frontend.

## Validação esperada

- Testes de endpoint comprovam que GET não consome, POST consome uma vez, e token inválido/expirado/repetido falha uniformemente.
- Testes do backend verificam a página servida, fragmento/URL limpa, ausência de GET para tokens novos, POST após clique com CSRF e compatibilidade temporária de token legado.
- Testes do handler verificam códigos, status, request ID e mensagens sem detalhes internos para validação, negócio, 404, 405, 409 e 415.
- Testes HTTP através da cadeia MVC/security comprovam que erros de integridade retornam conflito JSON, não 403 vazio, e que métodos/mídias incorretos recebem taxonomia própria.
- Suite completa de backend, `git diff --check` e verificação de que `frontend/` permanece sem alterações.
