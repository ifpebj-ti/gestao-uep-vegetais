# API de Layout dos Canteiros e Terreno (UEP Olericultura) — Issue #158

Esta documentação resume o contrato autoritativo de persistência e gerenciamento do layout dos canteiros e dimensões reais do terreno da UEP Olericultura, construído sobre o isolamento por UEP da Issue #229 (`V15`) e evoluído pelas migrations `V19`, `V20` e `V21`.

## Fonte de verdade

Canteiros ativos, coordenadas espaciais (`x`, `z`, `largura`, `comprimento`, `rotacao`), versionamento otimista e dimensões do terreno (`terrenos_uep`) são persistidos no PostgreSQL. O `localStorage` não é utilizado como fonte de verdade nem como fallback de layout.

O frontend consome os endpoints via `frontend/src/services/canteiroService.ts` e `frontend/src/services/canteiroLayoutService.ts` sobre o `apiClient` (base `/api`).

## Endpoints

Todos exigem Bearer token válido e derivam identidade, papel (`role`) e UEP diretamente do usuário persistido no banco (`SecurityFilter`). Requisições sem autenticação válida ou com JWT expirado/revogado retornam `401 Unauthorized` com `WWW-Authenticate: Bearer`. Operações de mutação exigem token CSRF (`X-XSRF-TOKEN`).

- `GET /api/canteiros` — lista todos os canteiros ativos da UEP Olericultura.
- `GET /api/canteiros/{id}` — retorna detalhes de um canteiro ativo.
- `POST /api/canteiros` — cria um novo canteiro de cultivo na UEP Olericultura.
- `PUT /api/canteiros/{id}` — atualiza metadados, posição (`x`, `z`), dimensões e rotação, exigindo `versao` atual (`@Version`).
- `DELETE /api/canteiros/{id}?versao=<N>` — desativa logicamente o canteiro (`ativo = false`), preservando `fichas_campo`, `historico_fichas_campo` e `canteiro_responsaveis`, exigindo `versao` obrigatória.
- `PUT /api/canteiros/{id}/responsaveis` — gerencia alunos responsáveis pelo canteiro.
- `GET /api/olericultura/terreno` — consulta as dimensões reais e configuração de grade do terreno da UEP Olericultura.
- `PUT /api/olericultura/terreno` — atualiza dimensões reais do terreno com `versao` atual, validando que nenhum canteiro ativo fique fora dos novos limites.

### Autorização e isolamento por UEP

- **PROFESSOR ativo vinculado à UEP Olericultura**: leitura e gestão completa do layout, canteiros, terreno e responsáveis da Olericultura. Qualquer professor ativo da UEP pode editar, com controle de concorrência otimista (`@Version`).
- **PROFESSOR ativo vinculado à UEP Fruticultura**: bloqueado com `403 Forbidden` em todas as rotas de Olericultura (e pode gerenciar apenas sua própria UEP em `/api/fruticultura/**`).
- **PROFESSOR inativo ou sem UEP**: bloqueado com `403 Forbidden` (ou `401 Unauthorized` no filtro JWT quando desativado).
- **ALUNO de Olericultura**: acesso somente leitura a todos os canteiros ativos (`GET /api/canteiros`, `GET /api/canteiros/{id}`) e ao terreno (`GET /api/olericultura/terreno`), sem expor dados pessoais (`id`/`email`) ou fichas de outros alunos; bloqueado com `403 Forbidden` em todas as mutações de layout e terreno.
- **ADMIN**: restrito exclusivamente ao módulo administrativo (`/api/admin/professores`); bloqueado com `403 Forbidden` em todas as rotas pedagógicas da Olericultura.

## Estados para o frontend

- `400`: payload inválido, coordenadas fora dos limites físicos do terreno, versão ausente na exclusão ou tentativa de criar/excluir setor de infraestrutura.
- `401`: sessão ausente, inválida, expirada ou revogada.
- `403`: perfil sem permissão ou fora do escopo da UEP (verificado antes de consultar existência de IDs).
- `404`: canteiro ativo inexistente (apenas após autorização).
- `409`:
  - `codigo=CONFLITO_VERSAO`: registro alterado em outra sessão; recarregar antes de tentar novamente.
  - `codigo=CODIGO_DUPLICADO`: já existe canteiro ativo com o código informado (códigos de canteiros desativados podem ser reutilizados graças ao índice único parcial).

## Migrations Flyway

- `V19__layout_canteiros_e_terreno_olericultura.sql`: adiciona geometria/layout, soft delete (`ativo`, `desativado_em`, `desativado_por`), `@Version` em `canteiros`, índice único parcial `uk_canteiros_uep_codigo_ativo` e tabela `terrenos_uep`.
- `V20__professor_responsavel_por_uep.sql`: preservada no histórico Flyway (criou inicialmente `uep_responsaveis`).
- `V21__remover_uep_responsaveis.sql`: remove a tabela `uep_responsaveis` (`DROP TABLE IF EXISTS uep_responsaveis`), consolidando a regra de que qualquer professor ativo vinculado à respectiva UEP pode gerenciar seu layout.

Não editar migrations já aplicadas (`V1`–`V20`); qualquer evolução futura deve ser feita por nova migration forward.
