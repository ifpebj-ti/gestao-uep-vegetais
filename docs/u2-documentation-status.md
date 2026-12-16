# Status da documentação da Unidade 2

> Revisão baseada no estado do repositório e nas evidências consultadas em 15/12/2026. A lista de pendências de 09/12/2026 foi usada como checklist, não como evidência do estado atual.

## Itens de documentação atendidos

| Requisito documental | Estado registrado | Evidência canônica |
|---|---|---|
| Estratégia de testes na Wiki | Página criada com níveis, comandos, gates, meta/medição e limitações | [`testing-strategy.md`](testing-strategy.md), Wiki `Estrategia-de-Testes` |
| Manual de uso na Wiki | Página criada com perfis, primeiro acesso, suporte e limitações de armazenamento local | [`user-manual.md`](user-manual.md), Wiki `Manual-de-Uso` |
| Segurança, privacidade e LGPD na Wiki | Inventário técnico de categorias/dados e lacunas de governança; sem declarar conformidade | [`security-privacy-lgpd.md`](security-privacy-lgpd.md), Wiki `Seguranca-Privacidade-e-LGPD` |
| Observabilidade/operação na Wiki | Documenta stack opcional, acesso restrito e que presença no código não prova ativação em produção | [`observability.md`](observability.md), Wiki `Observabilidade-e-Operacao` |
| Teste de carga na Wiki | Registra execução k6 CI e limitações do ensaio | [`load-testing.md`](load-testing.md), Wiki `Teste-de-Carga-k6` |
| Atualização de visão, operação, arquitetura e ameaça | Páginas antigas da Wiki foram alinhadas ao estado atual e apontam para `docs/` | `product-vision.md`, `u2-operations.md`, `security-hardening.md` e Wiki |
| Badges de workflows | README exibe estado de CI/cobertura gate, CodeQL e Security Scans | [`README.md`](../README.md) |

## Evidências pontuais documentadas

- A execução CI `49433823758` (15/12/2026) mediu 93,56% de linhas no backend e 90,13% no frontend. Gates configurados continuam em 80% e 78%; números medidos não são garantias futuras.
- A execução k6 `49207451842` passou 24 thresholds no ambiente descartável; duração de 1 minuto e massa pequena não representam capacidade máxima nem produção.
- Dockge (`ENABLE_STACK_MANAGER`) e observabilidade (`ENABLE_OBSERVABILITY`) são overlays opcionais desativados por padrão. Não afirmar que estão ativos em produção sem evidência específica do ambiente.
- Os badges de workflows mostram status de execução, não métricas de Maintainability/Reliability nem contagem atual de vulnerabilidades. Não há badge numérico de qualidade adicionado por falta de uma fonte confiável de métrica.

## Pendências que permanecem explícitas

- A meta de 90% foi atingida em uma execução de CI, mas deve ser mantida e revalidada; os limites configurados não foram aumentados nesta atualização documental.
- Conformidade integral com LGPD não é declarada. Base legal, finalidade institucional, canal do encarregado e prazos de retenção formais precisam de validação do controlador/IFPE.
- Exclusão/portabilidade automatizada de conta continua vinculada à [Issue #38](https://github.com/ifpebj-ti/gestao-uep-vegetais/issues/38), que não é encerrada por esta documentação.
- A homologação/rollback e a ativação de overlays na VM real não são comprovados por testes de CI; usar a janela operacional e evidência do ambiente.
- Ainda não há suíte automatizada E2E de navegador.

## Escopo desta revisão

Este registro cobre somente entregáveis documentais identificados no checklist de U2. Não certifica requisitos de infraestrutura, nota de qualidade externa, ausência universal de vulnerabilidades, disponibilidade futura do site nem cumprimento jurídico. Para detalhes e mudanças, consultar os documentos e workflows vinculados acima.
