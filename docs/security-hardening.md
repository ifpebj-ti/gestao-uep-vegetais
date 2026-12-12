# Decisões de hardening

## Backend

- A API usa JWT no cabeçalho `Authorization` e `SessionCreationPolicy.STATELESS`. O CSRF continua habilitado com cookie `XSRF-TOKEN` e cabeçalho `X-XSRF-TOKEN` para métodos inseguros; isso não cria uma sessão de autenticação.
- CORS aceita somente as origens definidas em `CORS_ALLOWED_ORIGINS`, não aceita `*` e limita métodos e cabeçalhos à API. Credenciais são permitidas para que o navegador envie o cookie CSRF de mesma origem.
- A cadeia aplica `X-Content-Type-Options`, `X-Frame-Options: DENY`, HSTS, política de referrer restritiva e CSP sem conteúdo por padrão. A página backend de confirmação em `/api/auth/confirmacao` usa CSP própria para liberar somente script e chamadas de API de mesma origem, `Referrer-Policy: no-referrer` e `Cache-Control: no-store`.
- Erros MVC e de Spring Security retornam JSON `{codigo, erro, requestId}` com mensagens seguras. O `requestId` corresponde ao cabeçalho `X-Request-Id`; respostas 401 mantêm `WWW-Authenticate: Bearer` nas rotas protegidas.
- Confirmações novas usam token versionado no fragmento da URL, removem-no do histórico antes do envio e exigem clique para confirmar por POST com CSRF. Tokens novos expiram em uma hora. O GET legado só consome tokens sem prefixo ainda válidos pela expiração persistida; convites docentes permanecem válidos por 24 horas.
- `SecurityConfigurationsTest` verifica a lista de origens, rejeição de origem não autorizada, ausência de credenciais e limites de métodos/cabeçalhos. A configuração da cadeia é declarativa e revisada junto ao código.

## CI/CD e Code Scanning

- Todos os workflows têm `permissions` explícitas. O CI usa `contents: read`; publicação no GHCR é o único motivo para `packages: write`.
- O workflow versionado executa CodeQL em pushes e pull requests da `main`, além de uma varredura semanal, para Java/Kotlin e JavaScript/TypeScript, usando as consultas `security-and-quality`. Como o repositório mantém o CodeQL default setup ativo, esse workflow não publica SARIF (`upload: never`); o default setup permanece como fonte oficial dos alertas.
- O job CodeQL é um check obrigatório da proteção de branch da `main`. Após o processamento, o job `security-gate` consulta os alertas da `main` e falha quando há alerta aberto de severidade alta ou crítica; exceções exigem descarte formal no alerta e aprovação do responsável pela segurança.
- Trivy é o gate de imagem para vulnerabilidades `HIGH` e `CRITICAL` corrigíveis nas imagens do backend e frontend. A opção `--ignore-unfixed` mantém vulnerabilidades sem correção conhecida fora do bloqueio até que exista uma atualização aplicável.

## Exceções

Não há exceções de segurança aprovadas nesta alteração. Falhas de análise, testes backend/frontend, build frontend e varredura de imagem interrompem a pipeline.
## Scans SAST e DAST

Semgrep e OWASP ZAP sao executados no workflow `security-scans.yml`. Os gates
bloqueiam somente findings acima dos limiares documentados em
[`docs/security-scanning.md`](security-scanning.md), e os relatorios ficam
disponiveis como artefatos por 14 dias.

## Adendo de acompanhamento

O CI possui uma excecao temporaria e especifica para o advisory `GHSA-fc5q-39xc-vjpf` do `picomatch`. O advisory e HIGH, mas ainda nao possui versao upstream corrigida; o downgrade sugerido pelo npm mantem a dependencia vulneravel transitivamente pelo Vitest.

A excecao nao libera outros alertas: qualquer vulnerabilidade HIGH/CRITICAL diferente continua interrompendo a pipeline. A issue de acompanhamento deve ser atualizada quando houver patch para que a excecao seja removida imediatamente.
