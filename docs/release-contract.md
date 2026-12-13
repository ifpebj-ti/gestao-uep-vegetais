# Contrato de release e imagens

## Fonte canônica

`VERSION` é a fonte da versão sem prefixo (`0.1.9`). O Release Please também
sincroniza o `backend/pom.xml`, `frontend/package.json`, o lockfile e o
`CHANGELOG.md` na PR de release.

## Cadeia publicada

| Artefato | Formato | Exemplo |
| --- | --- | --- |
| Versão dos arquivos | `X.Y.Z` | `0.1.9` |
| Tag Git/GitHub Release | `gestao-uep-vegetais-vX.Y.Z` | `gestao-uep-vegetais-v0.1.9` |
| Imagem GHCR de versão | `X.Y.Z` | `0.1.9` |
| Imagem GHCR imutável | `sha-<short-sha>` | `sha-abc1234` |
| Imagem GHCR móvel | somente branch padrão | `latest` |

A imagem de uma tag é construída a partir do commit da própria tag. O CI
valida que a tag corresponde ao `VERSION` antes de executar a publicação; o
valor da tag de imagem é então derivado de `VERSION`, evitando depender do
prefixo de componente do nome Git.

## Reprocessamento e rollback

- Se uma execução de tag falhar antes da publicação, reexecute o workflow no
  mesmo SHA. A validação continua exigindo a mesma tag e versão.
- Se o build for corrigido, crie uma nova versão sem reutilizar uma tag já
  publicada. Tags de versão e SHA não são sobrescritas.
- Para rollback de produção, fixe o deploy em uma tag GHCR de versão conhecida
  ou em seu digest/SHA; não use `latest` para restaurar uma versão específica.
- Tags antigas com o prefixo histórico continuam documentadas no CHANGELOG e
  não são renomeadas nesta issue.

## Fluxos

`release-please.yml` é o único fluxo de preparação de release. Ele abre/atualiza
a PR revisável e, após o merge, cria a tag e a GitHub Release. `ci.yml` é o único
fluxo que constrói/publica as imagens GHCR. Não há workflow legado de draft na
árvore atual.

O secret opcional `RELEASE_PLEASE_TOKEN` deve ser usado quando a organização
precisar que a tag criada dispare automaticamente workflows posteriores; sem
ele, o `GITHUB_TOKEN` continua suficiente para criar a PR, tag e release, mas
as restrições padrão do GitHub podem impedir o encadeamento automático de
workflows iniciado pelo próprio token.
