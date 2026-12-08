# Confirmação de e-mail e erros rastreáveis — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Harden email confirmation and API errors for issue #245 using backend-only changes, a short-lived POST token flow, and a backend-served confirmation page.

**Architecture:** New confirmation tokens are version-prefixed, stored as SHA-256 hashes, expire after one hour, and are consumed only by POST with a JSON body. The backend serves a minimal HTML confirmation page that reads a URL fragment, removes it from browser history, and waits for explicit user action; legacy unversioned tokens remain GET-compatible only until their already-persisted expiry. MVC and Spring Security errors use one safe `{codigo, erro, requestId}` envelope with the existing request ID and CSRF filters.

**Tech Stack:** Java 21, Spring Boot MVC/Security, JPA, JUnit 5, React client remains untouched, backend-served HTML and JavaScript.

**Spec:** `docs/superpowers/specs/2026-12-08-confirmacao-email-erros-design.md`

## Global Constraints

- Modify backend code and backend-owned resources only; do not change anything under `frontend/`.
- Confirmation token lifetime is 1 hour for new tokens; professor invitation lifetime remains 24 hours.
- New confirmation tokens are never consumed by GET; old unversioned tokens are accepted by GET only until the expiry already stored for that token, at most 24 hours after issue. The new POST accepts either valid format.
- Keep token hashes in persistence; never log tokens, request bodies, raw query strings, stack traces, or database messages.
- Keep existing JSON fields `codigo` and `erro`; add `requestId` to API error bodies and preserve the `X-Request-ID` response header.
- Reuse the existing CSRF endpoint and `X-XSRF-TOKEN` cookie/header protocol; do not create a server session or another CSRF mechanism.
- Serve the confirmation page and its script on `/api/...` paths; the script URL must not end in `.js`, because the existing Nginx extension regex would serve it from the frontend container instead of proxying it to the backend.
- No new runtime dependencies or database migrations.

---

### Task 1: Standardize API error responses

**Files:**
- Modify: `backend/src/main/java/com/gestao/uep/controllers/ApiExceptionHandler.java`
- Create: `backend/src/main/java/com/gestao/uep/controllers/ApiErrorResponse.java`
- Modify: `backend/src/main/java/com/gestao/uep/controllers/AuthExceptionHandler.java`
- Modify: `backend/src/main/java/com/gestao/uep/controllers/ProfessorAdminController.java`
- Create: `backend/src/test/java/com/gestao/uep/controllers/ApiExceptionHandlerTest.java`
- Modify: `backend/src/test/java/com/gestao/uep/controllers/AuthExceptionHandlerTest.java`
- Modify: `backend/src/test/java/com/gestao/uep/controllers/FruticulturaControllerTest.java`
- Modify: `backend/src/test/java/com/gestao/uep/controllers/ProfessorAdminControllerTest.java`
- Modify: `backend/src/test/java/com/gestao/uep/controllers/AuthControllerTest.java`

**Interfaces:**
- `ApiErrorResponse(String codigo, String erro, String requestId)` serializes the common error envelope; its factory reads the current MDC request ID.
- Every MVC error helper returns `ResponseEntity<ApiErrorResponse>` with safe `codigo`, `erro`, and the current MDC value `RequestId.MDC_KEY` as `requestId`.
- Keep existing fruticulture conflict codes such as `CODIGO_DUPLICADO`, `POSICAO_OCUPADA`, and `CONFLITO_VERSAO`.
- Use `DADOS_INVALIDOS` for 400, `RECURSO_NAO_ENCONTRADO` for 404, `METODO_NAO_SUPORTADO` for 405, `TIPO_MIDIA_NAO_SUPORTADO` for 415, `CONFLITO_INTEGRIDADE` for generic database-integrity 409 errors, `CONFLITO_ESTADO` for 409 `ResponseStatusException` state conflicts, `REGRA_NEGOCIO` for 422, `AUTENTICACAO_NECESSARIA` for bearer 401, `ACESSO_NEGADO` for authorization/CSRF 403, and `CREDENCIAIS_INVALIDAS` for password login failure.

- [x] **Step 1: Add failing contract tests**

In `ApiExceptionHandlerTest`, set `MDC.put(RequestId.MDC_KEY, "req-245")`, call the handler methods for validation, missing required parameter, missing resource, unsupported method/media, `ResponseStatusException`, and non-unique `DataIntegrityViolationException`, and assert the exact HTTP status, `codigo`, `requestId`, and a static `erro` that excludes exception details. Add an MVC test proving an unexpected exception returns HTTP 500 with `ERRO_INTERNO`, a safe static message, and matching `X-Request-Id` body/header. Assert a 409 `ResponseStatusException` maps to `CONFLITO_ESTADO`, while non-unique `DataIntegrityViolationException` maps to `CONFLITO_INTEGRIDADE`. Clear MDC in `@AfterEach`. In `AuthExceptionHandlerTest`, assert disabled accounts and bad credentials produce identical 401 responses with the common envelope. In `AuthControllerTest`, verify invalid Google credentials and non-institutional domains use stable error envelopes and do not expose exception details. In the existing Fruticultura controller test, cover unique violation and non-unique violation separately and assert both return 409 JSON without leaking SQL text. In Professor admin tests, assert its endpoint now uses the common envelope and a service state conflict returns `CONFLITO_ESTADO`.

Run: `mvn --batch-mode -Dtest=ApiExceptionHandlerTest,AuthExceptionHandlerTest,AuthControllerTest,FruticulturaControllerTest,ProfessorAdminControllerTest test`

Expected: new cases fail because handlers for 405/415 are missing, integrity is still returned as 400 when non-unique, and local professor/auth handlers omit stable codes/request IDs.

- [x] **Step 2: Implement the common safe envelope**

Add one private response builder in `ApiExceptionHandler` that takes status/code/static message and adds `MDC.get(RequestId.MDC_KEY)`. Map `MissingServletRequestParameterException` to 400 `DADOS_INVALIDOS`; map `HttpRequestMethodNotSupportedException` to 405, `HttpMediaTypeNotSupportedException` to 415, `NoResourceFoundException` to 404, and `ResponseStatusException` by status, using `CONFLITO_ESTADO` for a 409 state conflict. Map unexpected exceptions to a generic 500 `ERRO_INTERNO` response without exception details. Map database integrity failures to 409 `CONFLITO_INTEGRIDADE` without returning the SQL cause. Preserve specific known uniqueness codes using SQLSTATE and existing allowlisted constraint-name checks. Return Google-login MVC errors using the same envelope and allowlisted static messages. Remove local exception methods from `ProfessorAdminController` so global mappings apply to it.

- [x] **Step 3: Re-run focused tests and commit**

Run: `mvn --batch-mode -Dtest=ApiExceptionHandlerTest,AuthExceptionHandlerTest,FruticulturaControllerTest,ProfessorAdminControllerTest test`

Expected: all selected tests pass and error bodies contain only stable codes, safe messages, and the request ID.

Commit: `fix(api): standardize safe error responses`

### Task 2: Return traceable JSON from Spring Security errors

**Files:**
- Create: `backend/src/main/java/com/gestao/uep/infra/security/ApiSecurityErrorHandler.java`
- Modify: `backend/src/main/java/com/gestao/uep/infra/security/SecurityConfigurations.java`
- Modify: `backend/src/test/java/com/gestao/uep/infra/security/SecurityConfigurationsWebTest.java`

**Interfaces:**
- `ApiSecurityErrorHandler` implements `AuthenticationEntryPoint` and `AccessDeniedHandler`, writes `ApiErrorResponse` JSON, and preserves `WWW-Authenticate: Bearer` for protected API entrypoints.
- 401 and 403 retain their current statuses and include stable codes and the same request ID as the response header.

- [x] **Step 1: Add failing security envelope tests**

Extend `SecurityConfigurationsWebTest` to send a valid `X-Request-ID` to an unauthenticated admin route, a role-forbidden route, and a POST missing CSRF. Assert each returns the existing 401/403 status, JSON content type, the correct stable code, and a body `requestId` equal to the response header. Keep the Bearer challenge assertion.

Run: `mvn --batch-mode -Dtest=SecurityConfigurationsWebTest test`

Expected: status behavior exists, but error responses are empty and have no JSON request ID.

- [x] **Step 2: Write security errors through the shared envelope**

Inject the existing Jackson `ObjectMapper` into `ApiSecurityErrorHandler`. Serialize `ApiErrorResponse` to the servlet response with `application/json;charset=UTF-8`; set 401 or 403 and use only static safe messages. Wire the component into the current route-specific entrypoints and shared access-denied handler. Do not alter the request ID filter or CSRF policy.

- [x] **Step 3: Re-run focused tests and commit**

Run: `mvn --batch-mode -Dtest=SecurityConfigurationsWebTest test`

Expected: protected-route and CSRF statuses are unchanged, but responses are traceable JSON with safe codes and no token detail.

Commit: `fix(security): include request ids in auth errors`

### Task 3: Version confirmation tokens and migrate confirmation to POST

**Files:**
- Modify: `backend/src/main/java/com/gestao/uep/services/TokenEmail.java`
- Modify: `backend/src/main/java/com/gestao/uep/services/EmailVerificationTokenService.java`
- Modify: `backend/src/main/java/com/gestao/uep/services/ConviteProfessorService.java`
- Create: `backend/src/main/java/com/gestao/uep/domain/usuario/dto/ConfirmacaoEmailDTO.java`
- Modify: `backend/src/main/java/com/gestao/uep/controllers/AuthController.java`
- Modify: `backend/src/test/java/com/gestao/uep/services/EmailVerificationTokenServiceTest.java`
- Modify: `backend/src/test/java/com/gestao/uep/services/ConviteProfessorServiceTest.java`
- Modify: `backend/src/test/java/com/gestao/uep/controllers/AuthControllerTest.java`

**Interfaces:**
- `ConfirmacaoEmailDTO(String token)` validates a nonblank token.
- `POST /api/auth/confirmar-email` accepts `ConfirmacaoEmailDTO` and calls `verificationTokenService.confirmar(token)`.
- `TokenEmail.gerarConfirmacao()` returns `ce2_` followed by the existing URL-safe random token; `TokenEmail.ehLegadoConfirmacao(String)` identifies unprefixed prior tokens.
- `TokenEmail.VALIDADE_CONFIRMAR_EMAIL` is one hour; `TokenEmail.VALIDADE_CONVITE` remains 24 hours.

- [x] **Step 1: Add failing token and endpoint tests**

Assert new verification tokens carry the version prefix, their stored expiration is one hour after creation, invitation expiration stays 24 hours, POST with a JSON body confirms once for both new and old unprefixed tokens, and repeat/invalid/expired confirmation returns the same stable 400 code. Assert GET with a versioned token returns 405 without invoking confirmation, while GET with an old unprefixed token consumes it only if its persisted expiry is still active; expired legacy tokens fail uniformly.

Run: `mvn --batch-mode -Dtest=EmailVerificationTokenServiceTest,ConviteProfessorServiceTest,AuthControllerTest test`

Expected: new assertions fail because all tokens currently share one 24-hour format and confirmation is GET-only.

- [x] **Step 2: Add versioned token issuance and POST contract**

Use `gerarConfirmacao()` only in `EmailVerificationTokenService`; set its expiration to one hour. Keep `TokenEmail.gerar()` and the 24-hour lifetime for professor invitation tokens. Add `ConfirmacaoEmailDTO` and POST handler; its service consumes either token format by hash. Retain GET consumption only for unprefixed tokens already issued by older versions; GET without a legacy token or with a `ce2_` token throws `ResponseStatusException(HttpStatus.METHOD_NOT_ALLOWED, ...)`, mapped to the stable 405 error envelope. The old-format branch can only consume database rows whose persisted expiry remains active, so no newly emitted token can use it.

- [x] **Step 3: Re-run focused tests and commit**

Run: `mvn --batch-mode -Dtest=EmailVerificationTokenServiceTest,ConviteProfessorServiceTest,AuthControllerTest test`

Expected: POST consumes new or old-format tokens once, legacy GET only consumes an unexpired old-format token, and invitation tests remain 24-hour.

Commit: `fix(auth): confirm new email tokens with POST`

### Task 4: Serve a safe confirmation page from the backend

**Files:**
- Create: `backend/src/main/java/com/gestao/uep/controllers/ConfirmacaoEmailPageController.java`
- Create: `backend/src/main/resources/confirmacao-email.html`
- Create: `backend/src/main/resources/confirmacao-email-script.js`
- Modify: `backend/src/main/java/com/gestao/uep/services/EmailService.java`
- Modify: `backend/src/main/java/com/gestao/uep/infra/security/SecurityConfigurations.java`
- Create: `backend/src/test/java/com/gestao/uep/controllers/ConfirmacaoEmailPageControllerTest.java`
- Modify: `backend/src/test/java/com/gestao/uep/services/EmailServiceTest.java`
- Modify: `backend/src/test/java/com/gestao/uep/infra/security/SecurityConfigurationsWebTest.java`

**Interfaces:**
- `GET /api/auth/confirmacao` serves the backend-owned HTML page.
- `GET /api/auth/confirmacao-script` serves the JavaScript as `application/javascript`; the extensionless URL is required for the existing Nginx `/api` proxy.
- New confirmation emails link to `${frontendUrl}/api/auth/confirmacao#token=${encodedVersionedToken}`.
- The page script reads `#token=`, calls `history.replaceState` to remove query and fragment, fills the token field, and waits for submit. Submit obtains CSRF JSON from `/api/auth/csrf`, then POSTs `{"token":"..."}` to `/api/auth/confirmar-email` with `X-XSRF-TOKEN` and same-origin credentials. Manual entry accepts valid older tokens through POST.

- [x] **Step 1: Add failing page, link, security, and no-auto-submit tests**

Test that the backend route returns HTML and a route-specific restrictive CSP, the script route returns JavaScript content, new email text contains a fragment link and one-hour expiry text, the public page routes work through Spring Security, and the existing CSRF policy still rejects POST without its token. Test script behavior with a small DOM harness or focused unit assertions: URL replacement occurs before POST, and POST only occurs after explicit form submission.

Run: `mvn --batch-mode -Dtest=ConfirmacaoEmailPageControllerTest,EmailServiceTest,SecurityConfigurationsWebTest test`

Expected: page and script endpoints are absent, links still use query parameters, and the email copy still states 24 hours.

- [x] **Step 2: Add backend-owned page and safe email links**

Serve the two classpath resources from the controller with `text/html` and `application/javascript`. Set a route-specific CSP allowing only same-origin script and API calls, plus `Referrer-Policy: no-referrer`; keep all other security headers. Permit public GET for the two confirmation resources. Update only email construction in the backend: confirmation links use the backend page path and fragment; professor invitation links remain unchanged and continue to say 24 hours.

- [x] **Step 3: Re-run focused tests and commit**

Run: `mvn --batch-mode -Dtest=ConfirmacaoEmailPageControllerTest,EmailServiceTest,SecurityConfigurationsWebTest test`

Expected: links no longer put new confirmation tokens in the HTTP query, URL is cleaned before the user submits, and the CSRF-protected POST is the only path for new tokens.

Commit: `feat(auth): serve safe email confirmation page from backend`

### Task 5: Document the backend contract and verify the issue scope

**Files:**
- Modify: `docs/contrato-autenticacao-sessao.md`
- Modify: `docs/security-hardening.md`
- Verify: `frontend/` remains unchanged.

- [x] **Step 1: Document the new route and compatibility rules**

Document the fragment-based email link, backend HTML route, click-to-confirm POST JSON body, existing CSRF requirements, one-hour lifetime for new confirmation tokens, 24-hour professor invitations, legacy-token GET compatibility until its persisted expiry, stable error codes, and correlation by the `X-Request-ID` header/body.

- [x] **Step 2: Run scoped, full, and repository checks**

Run: `mvn --batch-mode -Dtest=ApiExceptionHandlerTest,EmailVerificationTokenServiceTest,ConviteProfessorServiceTest,AuthControllerTest,ConfirmacaoEmailPageControllerTest,EmailServiceTest,SecurityConfigurationsWebTest test`

Run: `mvn --batch-mode test`

Run: `git diff --check`

Run: `git diff --exit-code -- frontend/`

Expected: all selected and full backend tests pass, whitespace check succeeds, and the final command exits 0 with no frontend diff.

- [x] **Step 3: Commit documentation and final verification notes**

Commit: `docs(auth): document secure confirmation and API errors`

### Final verification

- Selected backend tests: 73 passed, 0 failed.
- Full backend suite: 319 passed, 0 failed.
- `git diff --check`: passed.
- `git diff --exit-code -- frontend/`: passed with no frontend changes.

