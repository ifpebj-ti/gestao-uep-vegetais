# Plano: hardening de produção do backend (#246)

> Trabalhar na branch `codex/issue-246-backend-production`, derivada da branch da PR #279. Alterações permitidas: backend, configuração do serviço backend no Compose, CI e documentação. Não tocar em `frontend/`.

## Etapa 1 — Configuração explícita de produção

- Adicionar `backend/src/main/resources/application-prod.yml` com `ddl-auto: validate`, Flyway sem `clean`, datasource obrigatório sem defaults, `server.forward-headers-strategy: framework` e `app.security.csrf-cookie-secure: true`.
- Preservar configurações locais de `application.yml`; manter o fallback aleatório do JWT somente fora de `prod`.
- Adicionar validação pura registrada por um `BeanFactoryPostProcessor` estático apenas no profile `prod`, lendo valores do `Environment` e falhando antes de criar beans de datasource/Flyway. Exigir segredo JWT de pelo menos 32 bytes e senha de banco de pelo menos 24 bytes UTF-8; rejeitar placeholders/trechos fracos sem revelar valores.
- Testar profile de produção com configuração válida, valor ausente e valor fraco; comprovar que homologação não ativa o bootstrap de usuários de teste em `prod`.

## Etapa 2 — Cookie CSRF e headers encaminhados

- Tornar `Secure` do cookie CSRF configurável por propriedade, default `false` para desenvolvimento e `true` em `prod`.
- Testar que o cookie de CSRF emite `Secure` no profile de produção, que o profile local preserva o uso HTTP local e que `X-Forwarded-Proto: https` torna a requisição segura e habilita HSTS.

## Etapa 3 — Compose e autorização

- Atualizar apenas as variáveis do serviço `backend` e do banco no `docker-compose.yml` para exigir nomes/credenciais e segredo JWT sem fallback inseguro; manter `SPRING_PROFILES_ACTIVE=prod`.
- Ajustar o `Caddyfile` da raiz para servir HSTS na borda TLS e encaminhar `/api` diretamente a `backend:8080`, preservando `X-Forwarded-Proto` do Caddy e evitando que o fallback da SPA responda por caminhos da API.
- Adicionar teste arquitetural do backend que enumera rotas MVC, reconhece explicitamente as rotas públicas e sensíveis e confirma a regra autenticada padrão. A verificação deve falhar se aparecer uma rota pública fora da allowlist ou se a regra final deixar de autenticar por padrão.
- Confirmar que o workflow CI já executa `mvn --batch-mode verify -Pintegration`; manter essa execução para que o novo teste entre no gate sem depender de banco de produção.
- Adicionar ao workflow um passo nomeado que rode os testes marcados `authorization-policy`, deixando o gate explícito e isolado.

## Etapa 4 — Documentação e validação

- Documentar variáveis obrigatórias, profile `prod`, política do cookie e a limitação de escopo: CSP e headers da SPA continuam dependendo da configuração Nginx que não pode ser alterada nesta entrega; a validação pública por `curl` depende de acesso ao runtime publicado.
- Rodar testes direcionados do profile/security, a suíte unitária completa, o gate `authorization-policy`, `mvn --batch-mode verify -Pintegration`, validação de Compose com env sintético, `git diff --check` e `git diff --exit-code -- frontend/`. A integração local depende de Postgres disponível na porta 5432; a esteira CI já inicia o serviço Postgres.
- Abrir uma PR draft referenciando #246 sem `Closes #246`, pois os critérios de Nginx/SPA permanecem pendentes por restrição de escopo.
