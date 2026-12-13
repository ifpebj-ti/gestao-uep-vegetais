# API de Fruticultura — Issue #230

Esta documentação pública resume o contrato autoritativo criado para o Pomar, o terreno da UEP Fruticultura e a Sala de Equipamentos. A implementação depende da V15 da Issue #229 e utiliza as migrations aditivas V16, V17 e V22 (com a tabela `terrenos_uep` criada na V19). As especificações completas permanecem em `specs/004-fruticultura-persistencia/`, pasta local ignorada pelo Git.

## Fonte de verdade

Quadras, plantas, manejos e equipamentos são persistidos no backend. Os dados seed/layout da PR #227 servem somente como bootstrap inicial. `localStorage` não pode autorizar, criar, editar ou excluir recursos.

O frontend deve usar `frontend/src/services/fruticulturaService.ts` sobre o `apiClient` existente (cujos caminhos relativos são `/fruticultura/...`, pois `apiClient.baseUrl` já inclui `/api`). O serviço também exporta mapeadores explícitos de compatibilidade com a interface visual da PR #227 (`quadraApiToLayoutCompat`, `quadraLayoutCompatToInput`, `equipamentoApiToMaterialCompat`, `materialCompatToEquipamentoInput`).

## Endpoints

Todos exigem Bearer token e usam o principal autenticado para descobrir usuário, papel e UEP. Requisições sem autenticação válida ou com JWT expirado/revogado retornam `401 Unauthorized` com `WWW-Authenticate: Bearer`.

- `GET /api/fruticultura/terreno` — consulta as dimensões reais e configuração do terreno da UEP Fruticultura (`TerrenoUepDTO`).
- `PUT /api/fruticultura/terreno` — atualiza `nomeArea`, `largura` (`10.00` a `200.00 m`), `comprimento` (`10.00` a `300.00 m`), `espacamentoGrade` (`0.10` a `5.00 m`) e `tipoFormato` (`AtualizarTerrenoUepDTO`), exigindo `versao` atual (`@Version`) e validando que todas as quadras ativas (incluindo posição, dimensões e rotação) permaneçam dentro dos novos limites físicos do terreno.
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

- **ADMIN**: bloqueado com `403 Forbidden` em todas as rotas pedagógicas da Fruticultura (sem acesso transversal às UEPs), permanecendo restrito ao módulo administrativo (`/api/admin/professores`).
- **PROFESSOR de Fruticultura**: leitura e gestão completa do terreno (`/terreno`), do Pomar (`/quadras`, `/plantas`, `/manejos`) e da Sala de Equipamentos (`/equipamentos`) para qualquer professor ativo vinculado à UEP Fruticultura.
- **PROFESSOR de Olericultura ou sem UEP**: bloqueado com `403 Forbidden` antes de qualquer consulta de domínio (sem enumeração de IDs).
- **ALUNO**: acesso de leitura ao terreno (`GET /api/fruticultura/terreno`) e às quadras derivado exclusivamente de vínculos persistidos em `quadra_pomar_responsaveis` (não exige `usuarios.uep = 'fruticultura'`). Alunos sem vínculo ativo recebem `403 Forbidden`. O registro de manejos exige vínculo ativo na quadra; a exclusão é limitada ao próprio autor ainda vinculado, ao professor de Fruticultura ou ao ADMIN. Alunos não têm acesso à Sala de Equipamentos (`/equipamentos`) nem a operações de escrita em terreno, quadras ou plantas. Vínculos cross-UEP entre Olericultura e Fruticultura são bloqueados com lock pessimista transacional. Na resposta de quadras para `ALUNO`, apenas o próprio vínculo é exibido (sem expor e-mails/UUIDs de outros alunos).

## Estados para o frontend

- `401`: sessão ausente, inválida, expirada ou revogada; o `apiClient` encerra a sessão.
- `403`: sessão válida, mas sem UEP/vínculo/permissão.
- `404`: recurso ativo inexistente (apenas após autorização).
- `409`:
  - `codigo=CONFLITO_VERSAO`: outra sessão alterou o recurso; recarregar antes de tentar novamente.
  - `codigo=CODIGO_DUPLICADO`: já existe registro ativo com o código informado.
  - `codigo=POSICAO_OCUPADA`: já existe planta ativa/inativa na mesma posição `(coluna, linha)` da quadra.
- `400` (`DADOS_INVALIDOS`): payload inválido, coordenadas fora da quadra, enum desconhecido ou tentativa de reduzir o terreno deixando quadras ativas (considerando posição, dimensões e rotação) fora dos novos limites físicos.

Em carregamento, vazio, erro e conflito, a tela deve mostrar o estado correspondente e nunca voltar silenciosamente ao seed/localStorage.

## Migrations e rollback

- `V16__persistencia_fruticultura.sql`: cria tabelas, FKs, checks, índices e bootstrap inicial determinístico.
- `V17__ajustes_integridade_fruticultura.sql`: adiciona versionamento otimista em `plantas_pomar`, índices únicos parciais para reutilização de código após exclusão lógica e unicidade de posição `(quadra_id, coluna, linha)`, suporte a `passo = 0` quando `colunas = 1` ou `linhas = 1` (compatibilidade com PR #227), auditoria/UEP em `equipamentos_pomar` e índice de manejos por planta.
- `V29__terreno_fruticultura.sql`: insere o registro inicial da UEP Fruticultura na tabela `terrenos_uep` (`160.00 m × 135.00 m`, `21600.00 m²`, idempotente com `ON CONFLICT (uep) DO NOTHING`), sem alterar migrations anteriores.

Não editar migrations aplicadas. Em caso de falha, interromper a promoção e corrigir com nova migration forward; não remover manualmente o histórico Flyway.

## Dependências

- #228: contrato autoritativo de sessão.
- #229 (PR #255): isolamento por UEP e migration V15 (integrada à `main`).
- #227: telas do Pomar e Sala de Equipamentos que devem adotar `fruticulturaService` e seus mapeadores.
- #231: homologação full-stack após reunir as PRs.
