# API de Fruticultura — Issue #230

Esta documentação pública resume o contrato autoritativo criado para o Pomar e a Sala de Equipamentos. A implementação depende da V15 da Issue #229 e utiliza as migrations aditivas V16 e V17. As especificações completas permanecem em `specs/004-fruticultura-persistencia/`, pasta local ignorada pelo Git.

## Fonte de verdade

Quadras, plantas, manejos e equipamentos são persistidos no backend. Os dados seed/layout da PR #227 servem somente como bootstrap inicial. `localStorage` não pode autorizar, criar, editar ou excluir recursos.

O frontend deve usar `frontend/src/services/fruticulturaService.ts` sobre o `apiClient` existente (cujos caminhos relativos são `/fruticultura/...`, pois `apiClient.baseUrl` já inclui `/api`). O serviço também exporta mapeadores explícitos de compatibilidade com a interface visual da PR #227 (`quadraApiToLayoutCompat`, `quadraLayoutCompatToInput`, `equipamentoApiToMaterialCompat`, `materialCompatToEquipamentoInput`).

## Endpoints

Todos exigem Bearer token e usam o principal autenticado para descobrir usuário, papel e UEP. Requisições sem autenticação válida ou com JWT expirado/revogado retornam `401 Unauthorized` com `WWW-Authenticate: Bearer`.

- `GET /api/fruticultura/quadras`
- `GET /api/fruticultura/quadras/{id}`
- `POST /api/fruticultura/quadras`
- `PUT /api/fruticultura/quadras/{id}` com `versao`
- `DELETE /api/fruticultura/quadras/{id}`
- `PUT /api/fruticultura/quadras/{id}/responsaveis`
- `GET|POST /api/fruticultura/quadras/{quadraId}/plantas`
- `PUT /api/fruticultura/plantas/{id}` com `versao`
- `GET|POST /api/fruticultura/quadras/{quadraId}/manejos`
- `DELETE /api/fruticultura/manejos/{id}`
- `GET|POST /api/fruticultura/equipamentos`
- `PUT /api/fruticultura/equipamentos/{id}` com `versao`
- `DELETE /api/fruticultura/equipamentos/{id}`

### Autorização e privacidade

- **ADMIN**: acesso transversal de leitura e escrita.
- **PROFESSOR de Fruticultura**: leitura e gestão completa do Pomar e da Sala de Equipamentos.
- **PROFESSOR de Olericultura ou sem UEP**: bloqueado com `403 Forbidden` antes de qualquer consulta de domínio (sem enumeração de IDs).
- **ALUNO**: acesso ao mapa do Pomar (`GET /api/fruticultura/quadras`) permitido para alunos com vínculo ativo em `quadra_pomar_responsaveis` ou matriculados em turma de Fruticultura (`turma_alunos`). Na listagem geral do mapa, apenas as quadras em que o aluno está designado trazem seu próprio vínculo em `responsaveis` e `plantas` (sem expor e-mails/UUIDs de outros alunos); nas demais quadras do mapa, `responsaveis` e `plantas` retornam vazios. Alunos sem matrícula em turma de Fruticultura nem vínculo de quadra recebem `403 Forbidden`. O detalhamento (`/quadras/{id}`, `/plantas`, `/manejos`) e o registro de manejos (`POST /quadras/{quadraId}/manejos`) exigem vínculo ativo do aluno na quadra solicitada (o responsável do manejo é sempre o usuário autenticado no JWT). A exclusão de manejos (`DELETE /api/fruticultura/manejos/{id}`) é permitida apenas ao próprio aluno autor ainda vinculado à quadra, ou a `PROFESSOR` de Fruticultura / `ADMIN`. Alunos não têm acesso à Sala de Equipamentos (`/equipamentos`) nem a escrita em quadras, plantas ou responsáveis. Vínculos cross-UEP entre Olericultura e Fruticultura são bloqueados com lock pessimista transacional.

## Estados para o frontend

- `401`: sessão ausente, inválida, expirada ou revogada; o `apiClient` encerra a sessão.
- `403`: sessão válida, mas sem UEP/vínculo/permissão.
- `404`: recurso ativo inexistente (apenas após autorização).
- `409`:
  - `codigo=CONFLITO_VERSAO`: outra sessão alterou o recurso; recarregar antes de tentar novamente.
  - `codigo=CODIGO_DUPLICADO`: já existe registro ativo com o código informado.
  - `codigo=POSICAO_OCUPADA`: já existe planta ativa/inativa na mesma posição `(coluna, linha)` da quadra.
- `400`: payload inválido, coordenadas fora da quadra ou enum desconhecido.

Em carregamento, vazio, erro e conflito, a tela deve mostrar o estado correspondente e nunca voltar silenciosamente ao seed/localStorage.

## Migrations e rollback

- `V16__persistencia_fruticultura.sql`: cria tabelas, FKs, checks, índices e bootstrap inicial determinístico.
- `V17__ajustes_integridade_fruticultura.sql`: adiciona versionamento otimista em `plantas_pomar`, índices únicos parciais para reutilização de código após exclusão lógica e unicidade de posição `(quadra_id, coluna, linha)`, suporte a `passo = 0` quando `colunas = 1` ou `linhas = 1` (compatibilidade com PR #227), auditoria/UEP em `equipamentos_pomar` e índice de manejos por planta.

Não editar migrations aplicadas. Em caso de falha, interromper a promoção e corrigir com nova migration forward; não remover manualmente o histórico Flyway.

## Dependências

- #228: contrato autoritativo de sessão.
- #229 (PR #255): isolamento por UEP e migration V15 (integrada à `main`).
- #227: telas do Pomar e Sala de Equipamentos que devem adotar `fruticulturaService` e seus mapeadores.
- #231: homologação full-stack após reunir as PRs.
