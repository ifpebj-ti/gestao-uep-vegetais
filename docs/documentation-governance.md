# Governança da documentação

## Fonte oficial

O repositório é a fonte oficial e versionada da documentação operacional do
Terrarium. A pasta `docs/`, o `README.md`, `SECURITY.md`, os workflows e os
templates do GitHub devem ser revisados junto com o código. A Wiki do GitHub
continua disponível como referência histórica e de navegação, mas uma página
da Wiki não substitui um arquivo revisado em Pull Request.

Essa decisão evita que a documentação fique congelada fora do fluxo de revisão:
cada mudança relevante pode ser ligada a uma Issue, validada pela CI e
recuperada junto ao commit que a introduziu.

## Mapa e responsáveis

| Área | Fonte principal | Responsável funcional sugerido |
| --- | --- | --- |
| Visão e escopo | `docs/product-vision.md` | Equipe do produto |
| Uso, perfis e limitações | `docs/user-manual.md` | Isabela / produto |
| Testes e qualidade | `docs/testing-strategy.md` | Antonio / QA e DevSecOps |
| Segurança, privacidade e LGPD | `docs/security-privacy-lgpd.md`, `SECURITY.md` | Antonio / segurança |
| APIs e persistência | contratos em `docs/` e código do backend | Ítalo / backend |
| Deploy, rollback e operação | `docs/u2-operations.md`, `docs/deploy-oracle.md` | Antonio / infraestrutura |
| Observabilidade | [`docs/observability.md`](observability.md) | Antonio / infraestrutura e SRE |
| Teste de carga (k6) | [`docs/load-testing.md`](load-testing.md) | Antonio / QA e performance |
| Gestão opcional da stack | Issue #291 / PR #299 (dependente de integração na `main`) | Antonio / infraestrutura |

Os responsáveis sugeridos são donos de revisão, não permissões automáticas. A
revisão técnica continua obedecendo `CODEOWNERS`, proteção da `main` e os
checks obrigatórios.

## Quando atualizar

Atualize a documentação na mesma PR quando houver mudança em:

- rotas, autenticação, papéis, UEPs ou fluxo de usuário;
- variáveis de ambiente, Compose, imagens, deploy, backup ou rollback;
- testes, thresholds, ferramentas de segurança ou jobs de CI;
- retenção, observabilidade, dados pessoais ou resposta a incidentes.

Não registre segredos, tokens, e-mails reais, IPs da VM, dumps ou dados de
homologação nos arquivos versionados.

## Checklist de revisão por release

- [ ] O README e o mapa de documentação apontam para arquivos existentes.
- [ ] Comandos e nomes de variáveis foram conferidos no Compose e nos workflows.
- [ ] Rotas e perfis foram conferidos no frontend e no backend.
- [ ] Testes locais, CI, segurança, deploy e rollback estão descritos sem
  prometer uma validação que não foi executada.
- [ ] Links para Issues e PRs estão corretos.
- [ ] Não há credenciais, dados pessoais ou instruções que exponham serviços.
- [ ] O revisor registrou a data e a versão/commit que foram verificados.

## Processo de mudança

1. Abra ou vincule uma Issue.
2. Atualize a especificação SDD e a documentação afetada na mesma branch.
3. Confira links, comandos e exemplos com o runtime atual.
4. Abra uma PR usando o template oficial e descreva os limites da validação.
5. Após merge, atualize a Wiki apenas como cópia de navegação, apontando para
   o arquivo versionado.
