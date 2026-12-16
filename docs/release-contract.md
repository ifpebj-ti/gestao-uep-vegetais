# Contrato de release e imagens

## Fonte canônica

`VERSION` é a fonte da versão sem prefixo (atualmente `0.1.12`). O Release Please também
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
  publicada. Tags de versão e SHA não devem ser sobrescritas após publicação
  bem-sucedida.
- **Publicação no GHCR vs. deploy atual na VM Oracle:** o workflow `ci.yml`
  publica artefatos rastreáveis no GHCR (`X.Y.Z`, `sha-<short-sha>` e `latest`
  na branch padrão), mas o deploy atual de produção (`deploy-oracle.yml`) não
  consome diretamente essas imagens. Atualmente, `deploy-oracle.yml` atualiza a
  branch `main` (`git pull --ff-only origin main`) e executa
  `docker compose up -d --build` sobre o `docker-compose.yml`, que constrói
  backend e frontend localmente a partir do código-fonte.
- **Rollback operacional atual:** para o procedimento de rollback efetivamente
  disponível em produção hoje (reversão controlada via PR/hotfix na `main`,
  preservação de estado e verificação de migrations/backups), consulte
  [`docs/u2-operations.md`](u2-operations.md) e
  [`docs/deploy-oracle.md`](deploy-oracle.md).
- **Rollback futuro por imagem GHCR:** fixar o deploy em uma tag GHCR de versão
  conhecida ou em seu digest/SHA (sem depender de `latest`) ainda **não está
  habilitado em produção** e exige alteração prévia no `docker-compose.yml` e no
  `deploy-oracle.yml` para consumir imagens diretamente do GHCR.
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
