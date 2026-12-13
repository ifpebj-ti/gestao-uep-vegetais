# Decisões de Hardening

## Backend

- A API utiliza autenticação stateless com JWT (`SessionCreationPolicy.STATELESS`) no cabeçalho `Authorization: Bearer` e validação autoritativa em banco via `SecurityFilter` (`sub` + `versao_sessao` + `ativo && email_verificado`).
- A proteção contra CSRF está **habilitada** via `CookieCsrfTokenRepository` (cookie `XSRF-TOKEN` com `Path=/api` e `SameSite=Lax`, cabeçalho `X-XSRF-TOKEN` e `XorCsrfTokenRequestAttributeHandler`), consumida automaticamente pelo cliente `fetchApi` em requisições mutáveis (`POST`, `PUT`, `PATCH`, `DELETE`).
- CORS aceita somente as origens explícitas configuradas em `CORS_ALLOWED_ORIGINS`, rejeita wildcard `*`, permite credenciais (`allowCredentials: true`) estritamente para as origens autorizadas (viabilizando o cookie `XSRF-TOKEN`) e restringe métodos e cabeçalhos permitidos (`Authorization`, `Content-Type`, `Accept`, `Origin`, `X-XSRF-TOKEN`).
- A cadeia HTTP aplica `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, HSTS (`max-age=31536000; includeSubDomains`), `Referrer-Policy: strict-origin-when-cross-origin` e CSP restritiva (`default-src 'none'; frame-ancestors 'none'; base-uri 'none'`).
- A revogação ativa de sessão ocorre em `POST /api/auth/logout`, que incrementa `versao_sessao` no PostgreSQL e invalida imediatamente tokens emitidos anteriormente.
- O isolamento por UEP (Olericultura vs Fruticultura) é imposto no servidor por `CanteiroAuthorizationService`, `FruticulturaAuthorizationService`, `TurmaService` e `AlunoUepVinculoService`, sem depender de estado ou validações do navegador.

## Frontend e Bundle Público (Issue #247)

- **Fonte autoritativa única:** identidade, papel (`role`) e UEP (`uep`) exibidos e utilizados para navegação provêm exclusivamente de `GET /api/auth/me`. Nenhuma regra de derivação/promoção de papel por domínio de e-mail existe no frontend, e `UepContext` não lê nem persiste escopo de autorização em `sessionStorage`/`localStorage`.
- **Isolamento de chunks públicos:** páginas administrativas e operacionais autenticadas são carregadas sob demanda via `React.lazy`, mantendo o chunk público inicial restrito à jornada de autenticação.
- **Conteúdo permitido no bundle público:**
  - `VITE_GOOGLE_CLIENT_ID` (`*.apps.googleusercontent.com`): identificador público de cliente OAuth 2.0 Web necessário ao Google Identity Services. Não é credencial secreta; a segurança depende das origens autorizadas no Google Cloud Console e da validação server-side de assinatura, `aud` e `hd` em `GoogleIdentityService`.
  - `VITE_API_URL`: endpoint base público da API (`/api`).
  - Rótulos institucionais genéricos não pessoais (`Terrarium`, `IFPE Campus Belo Jardim`) e geometria neutra do mapa 3D.
- **Conteúdo proibido no bundle público:** e-mails institucionais reais ou de demonstração (`*@*ifpe.edu.br`), contas de teste, nomes pessoais operacionais, códigos demo (`AGRO-459`, `FRUT-102`), seeds operacionais, IDs previsíveis de seed, regras de promoção de papel por domínio e qualquer credencial, segredo, chave privada ou hash de senha.
- **Limites com a Issue #218:** o transporte atual mantém JWT via cabeçalho `Authorization: Bearer` em `sessionStorage`/`localStorage`. A decisão e eventual migração para cookies `HttpOnly`/`Secure`/`SameSite` e o threat model de armazenamento no navegador são tratados na Issue #218.
- A API usa JWT no cabeçalho `Authorization` e `SessionCreationPolicy.STATELESS`. O CSRF continua habilitado com cookie `XSRF-TOKEN` e cabeçalho `X-XSRF-TOKEN` para métodos inseguros; isso não cria uma sessão de autenticação.
- CORS aceita somente as origens definidas em `CORS_ALLOWED_ORIGINS`, não aceita `*` e limita métodos e cabeçalhos à API. Credenciais são permitidas para que o navegador envie o cookie CSRF de mesma origem.
- A cadeia aplica `X-Content-Type-Options`, `X-Frame-Options: DENY`, HSTS, política de referrer restritiva e CSP sem conteúdo por padrão. A página backend de confirmação em `/api/auth/confirmacao` usa CSP própria para liberar somente script e chamadas de API de mesma origem, `Referrer-Policy: no-referrer` e `Cache-Control: no-store`.
- Erros MVC e de Spring Security retornam JSON `{codigo, erro, requestId}` com mensagens seguras. O `requestId` corresponde ao cabeçalho `X-Request-Id`; respostas 401 mantêm `WWW-Authenticate: Bearer` nas rotas protegidas.
- Confirmações novas usam token versionado no fragmento da URL, removem-no do histórico antes do envio e exigem clique para confirmar por POST com CSRF. Tokens novos expiram em uma hora. O GET legado só consome tokens sem prefixo ainda válidos pela expiração persistida; convites docentes permanecem válidos por 24 horas.
- `SecurityConfigurationsTest` verifica a lista de origens, rejeição de origem não autorizada, ausência de credenciais e limites de métodos/cabeçalhos. A configuração da cadeia é declarativa e revisada junto ao código.

## CI/CD e Code Scanning

- Todos os workflows têm `permissions` explícitas. O CI usa `contents: read`; publicação no GHCR é o único motivo para `packages: write`.
- **Gate de segurança do bundle frontend:** o workflow `ci.yml` executa os testes unitários do verificador (`.github/scripts/check-frontend-bundle-security.test.mjs`) e, imediatamente após `npm run build`, inspeciona todo o diretório `frontend/dist` com `.github/scripts/check-frontend-bundle-security.mjs`, falhando a esteira caso qualquer padrão proibido apareça no bundle compilado.
- O workflow versionado executa CodeQL em pushes e pull requests da `main`, além de uma varredura semanal, para Java/Kotlin e JavaScript/TypeScript, usando as consultas `security-and-quality`. Como o repositório mantém o CodeQL default setup ativo, esse workflow não publica SARIF (`upload: never`); o default setup permanece como fonte oficial dos alertas.
- O job CodeQL é um check obrigatório da proteção de branch da `main`. Após o processamento, o job `security-gate` consulta os alertas da `main` e falha quando há alerta aberto de severidade alta ou crítica; exceções exigem descarte formal no alerta e aprovação do responsável pela segurança.
- Trivy é o gate de imagem para vulnerabilidades `HIGH` e `CRITICAL` corrigíveis nas imagens do backend e frontend. A opção `--ignore-unfixed` mantém vulnerabilidades sem correção conhecida fora do bloqueio até que exista uma atualização aplicável.

## Exceções

Não há exceções de segurança aprovadas nesta alteração. Falhas de análise, testes backend/frontend, build frontend, gate de segurança do bundle e varredura de imagem interrompem a pipeline.

## Scans SAST e DAST

Semgrep e OWASP ZAP são executados no workflow `security-scans.yml`. Os gates bloqueiam somente findings acima dos limiares documentados em [`docs/security-scanning.md`](security-scanning.md), e os relatórios ficam disponíveis como artefatos por 14 dias.

## Adendo de acompanhamento

O CI possui uma exceção temporária e específica para o advisory `GHSA-fc5q-39xc-vjpf` do `picomatch`. O advisory é HIGH, mas ainda não possui versão upstream corrigida; o downgrade sugerido pelo npm mantém a dependência vulnerável transitivamente pelo Vitest.

A exceção não libera outros alertas: qualquer vulnerabilidade HIGH/CRITICAL diferente continua interrompendo a pipeline. A issue de acompanhamento deve ser atualizada quando houver patch para que a exceção seja removida imediatamente.
