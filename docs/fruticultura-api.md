# API de Fruticultura — Issue #230

Esta documentação pública resume o contrato autoritativo criado para o Pomar e a Sala de Equipamentos. A implementação depende da V15 da Issue #229 e usa a migration V16. As especificações completas permanecem em `specs/004-fruticultura-persistencia/`, pasta local ignorada pelo Git.

## Fonte de verdade

Quadras, plantas, manejos e equipamentos são persistidos no backend. Os dados seed/layout da PR #227 servem somente como bootstrap inicial. `localStorage` não pode autorizar, criar, editar ou excluir recursos.

O frontend deve usar `frontend/src/services/fruticulturaService.ts` sobre o `apiClient` existente. Preferências visuais podem permanecer locais apenas quando não forem enviadas como autoridade de negócio.

## Endpoints

Todos exigem Bearer token e usam o principal autenticado para descobrir usuário, papel e UEP.

- `GET /api/fruticultura/quadras`
- `GET /api/fruticultura/quadras/{id}`
- `POST /api/fruticultura/quadras`
- `PUT /api/fruticultura/quadras/{id}` com `versao`
- `DELETE /api/fruticultura/quadras/{id}`
- `PUT /api/fruticultura/quadras/{id}/responsaveis`
- `GET|POST /api/fruticultura/quadras/{quadraId}/plantas`
- `PUT /api/fruticultura/plantas/{id}`
- `GET|POST /api/fruticultura/quadras/{quadraId}/manejos`
- `GET|POST /api/fruticultura/equipamentos`
- `PUT /api/fruticultura/equipamentos/{id}` com `versao`

Professor de Fruticultura pode administrar a UEP; aluno só lê quadras vinculadas persistentemente; ADMIN tem acesso transversal. Olericultura recebe 403.

## Estados para o frontend

- `401`: sessão ausente, inválida, expirada ou revogada; o `apiClient` encerra a sessão.
- `403`: sessão válida, mas sem UEP/vínculo/permissão.
- `404`: recurso ativo inexistente.
- `409` com `codigo=CONFLITO_VERSAO`: outra sessão alterou o recurso; recarregar antes de tentar novamente.
- `400`: payload inválido ou enum desconhecido.

Em carregamento, vazio, erro e conflito, a tela deve mostrar o estado correspondente e nunca voltar silenciosamente ao seed/localStorage.

## Migration e rollback

A V16 é aditiva, cria constraints/índices e insere o bootstrap de quadras/equipamentos com identificadores determinísticos. Não editar migrations aplicadas. Em caso de falha, interromper a promoção e corrigir com nova migration forward; não remover manualmente o histórico Flyway. O rollback do código deve ser coordenado com a V16 já aplicada.

## Dependências

- #228: contrato autoritativo de sessão.
- #229: isolamento por UEP e migration V15; esta branch é empilhada sobre ela.
- #227: telas do Pomar que devem adotar o adapter.
- #231: homologação full-stack após reunir as PRs.
