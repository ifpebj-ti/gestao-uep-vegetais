# Changelog

Todas as alterações notáveis neste projeto serão documentadas neste arquivo.

O formato baseia-se em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.0.0/), e este projeto adere ao [Versionamento Semântico](https://semver.org/lang/pt-BR/).

## [0.1.8](https://github.com/ifpebj-ti/gestao-uep-vegetais/compare/gestao-uep-vegetais-v0.1.7...gestao-uep-vegetais-v0.1.8) (2026-12-04)


### Features

* **fruticultura:** persist pomar and expose api ([4eeb4f1](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/4eeb4f15ce276d3369ed428c23580886dd34f416))
* **fruticultura:** persist pomar and expose api ([#230](https://github.com/ifpebj-ti/gestao-uep-vegetais/issues/230)) ([87bb976](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/87bb976b87c0e5b7c89b3768e823a1bbb1220ccf))
* **turmas:** persist classes and student enrollment ([d1567fe](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/d1567fe13f9d644cb7a5690e17ad1cd370d67a2c))
* **turmas:** persist classes and student enrollment ([ed24cad](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/ed24cad1b44498a2d2b4db83c19a1b5d955c5683))


### Bug Fixes

* **ci:** make nginx config cleanup idempotent ([79a4310](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/79a4310947361baf3ecc02763d7939763629bdc7))
* **ci:** pull fresh frontend base image before Trivy ([5dc3ccc](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/5dc3ccc483ddc7224e38367ed66993420240ca23))
* **ci:** update frontend Alpine security packages ([d3d611b](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/d3d611bc9058c4ae30e8b0836afbf1cf3ad6f910))
* **fruticultura:** endurece autorizacao por UEP, persistencia, concorrencia e adapter da API ([#230](https://github.com/ifpebj-ti/gestao-uep-vegetais/issues/230)) ([39a97b0](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/39a97b004aa0ba3644ec0e903a9828bc3e22ed1d))
* **fruticultura:** reject maneuvers for removed plants ([5704cfd](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/5704cfdd05f3ef81bae00316b12cf4969a9fe197))
* **quality:** corrigir warnings nos testes de fruticultura ([05bee1b](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/05bee1bc6d02ce4f31dd59edf0a2aa15baf0904f))
* **turmas:** avoid flyway migration version collision ([4bdf4f2](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/4bdf4f26ed9e02ead4c689f5f818f909b6964ea5))

## [0.1.7](https://github.com/ifpebj-ti/gestao-uep-vegetais/compare/gestao-uep-vegetais-v0.1.6...gestao-uep-vegetais-v0.1.7) (2026-12-01)


### Features

* **security:** implementar contrato autoritativo de sessao e revogac… ([bd90f77](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/bd90f77de97e4c62e3ae3b5df3067df1e8ebc1cf))
* **security:** implementar contrato autoritativo de sessao e revogacao ([#228](https://github.com/ifpebj-ti/gestao-uep-vegetais/issues/228)) ([01bb149](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/01bb149511e728fd83b1816440db67c8e06771ab))


### Bug Fixes

* **backend:** isolate resources by UEP scope ([#229](https://github.com/ifpebj-ti/gestao-uep-vegetais/issues/229)) ([3295b23](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/3295b23a40a7d07bc2e9877a6589449a73851a8b))
* **security:** aplicar isolamento por UEP no servidor ([d21902e](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/d21902e0bf574c1f8351b24f4e7c64bb19bea02e))
* **security:** harden UEP isolation checks and expand tests ([#229](https://github.com/ifpebj-ti/gestao-uep-vegetais/issues/229)) ([fa61374](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/fa613749b5df3dc440d5cf2780a28e1a2a5df9c1))

## [0.1.6](https://github.com/ifpebj-ti/gestao-uep-vegetais/compare/gestao-uep-vegetais-v0.1.5...gestao-uep-vegetais-v0.1.6) (2026-11-28)


### Bug Fixes

* **release:** sync frontend display version ([6d06dca](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/6d06dca7bd9c16866b920d7c7f07095273274c6c))

## [0.1.0](https://github.com/ifpebj-ti/gestao-uep-vegetais/releases/tag/v0.1.0) (2026-09-30)

### Features

* primeira versão oficial do Terrarium, com frontend React/Vite, mapa interativo 3D e visualização de canteiros;
* ficha de campo de Olericultura com histórico de manejos, parâmetros de solo e visto docente;
* fluxos responsivos de login, registro, recuperação de senha e confirmação de e-mail para professores e estudantes;
* API REST com persistência JPA/Hibernate, autenticação JWT, RBAC e validação de domínio institucional do IFPE;
* ambiente local com Docker Compose e pipelines de CI/CD no GitHub Actions;
* suíte inicial de testes de frontend e backend, além de Dependabot e atualizações de segurança das imagens.

## [0.1.5](https://github.com/ifpebj-ti/gestao-uep-vegetais/compare/gestao-uep-vegetais-v0.1.4...gestao-uep-vegetais-v0.1.5) (2026-11-25)


### Features

* provisiona contas de teste para os perfis ([0756a4c](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/0756a4ce0eb5f2a634ca0d7cc6003c0f2a2403bf))
* provisiona contas de teste para os perfis ([a202577](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/a202577c8c3f0554da1c28eaf4eddf652eab34d3))


### Bug Fixes

* avoid nginx cache header override ([27c746e](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/27c746e9c0f09c904a71a967b9fe54c57b4c3386))

## [0.1.4](https://github.com/ifpebj-ti/gestao-uep-vegetais/compare/gestao-uep-vegetais-v0.1.3...gestao-uep-vegetais-v0.1.4) (2026-11-18)


### Bug Fixes

* **ci:** ignorar validação de Issue em PRs de release ([6c5d60f](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/6c5d60f3327ee722ef01797474295409d0772f68))
* **ci:** preserve VM changes during Oracle deploy ([5354eb3](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/5354eb3db4363c3c129caa14a25a8b6c15f064fe))
* **ci:** skip linked issue check for release PRs ([0d75ac9](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/0d75ac9435a522380bf3fb9e849b9a65d65c2a25))
* **ci:** tornar deploy Oracle resiliente a alterações locais na VM ([6114984](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/6114984c44d5d0857e2a251ff224932c1dd456c2))

## [0.1.3](https://github.com/ifpebj-ti/gestao-uep-vegetais/compare/gestao-uep-vegetais-v0.1.2...gestao-uep-vegetais-v0.1.3) (2026-11-18)


### Features

* aceitar convite e definir senha de professor ([4ac52ad](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/4ac52ad706b6cc1b66206e3b74454a6129bdb81c))
* admin professor accounts ([f3f617b](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/f3f617b0f707f9137f3939b72010e54bd2e90ebd))
* autenticar com JWT revogável e provisionar o primeiro admin ([1d28361](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/1d283613fe337be5c12c9d30205dab07cf6dd611))
* conectar painel de professores à API ([d02368f](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/d02368ffb7848f4d5c6f821d7ccf711e2629a11b))
* expor API administrativa de professores ([ad1a413](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/ad1a413efcd20cc1cf3b76aec3bd74c7e815ac7a))
* implementar convites de professores ([bb87b03](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/bb87b03a19ecbdd3327e359abb0b26599b0d1428))
* persistir estado e UEP dos professores ([131351b](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/131351bfc92b9b30cab88a00d9771f4ffbbcb2b1))


### Bug Fixes

* alinhar link do email com aceite de convite ([651f790](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/651f7905c4c67e616eb276dfbd20d5f7ea904c29))
* **ci:** ignore only unpatched picomatch advisory ([2ee0094](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/2ee0094a4b0b5f3bb4aadb28e97ac1bdb0d349ad))
* completa lockfile do frontend para Linux ([dd00e7a](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/dd00e7ab8f3fcb149089947434dd597c235cf705))
* incluir wget no healthcheck do backend ([7a28105](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/7a28105cc092ad0f2e48cce89c07880ce4ca0928))
* integrar tokens CSRF nos fluxos públicos ([3110a2d](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/3110a2dbb029e6d080679f1f2dba30bd18712c4d))
* limitar a troca rápida de UEP ao campo UEP ([b88ee82](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/b88ee82ba2bdee9e0391b110d4faa0550a44f250))
* ordenar migrations de professores após main atual ([1b96890](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/1b9689033870b0a7d10c0525126a3d6a65d8663e))
* persistir a data de criação das contas ([36dcad1](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/36dcad184aa6867ebbfbc0747f6adaa429391aab))

## [0.1.2](https://github.com/ifpebj-ti/gestao-uep-vegetais/compare/gestao-uep-vegetais-v0.1.1...gestao-uep-vegetais-v0.1.2) (2026-11-13)


### Bug Fixes

* **security:** pin guava to patched version ([3cbe808](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/3cbe808dece8714585c37db588e98aff0955cc8d))

## [0.1.1](https://github.com/ifpebj-ti/gestao-uep-vegetais/compare/gestao-uep-vegetais-v0.1.0...gestao-uep-vegetais-v0.1.1) (2026-11-13)


### Features

* adiciona pagina de colheita e registro de pesagem na ficha de campo ([80c4118](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/80c4118fa5030671df4bf4cc44096ae03de90990))
* **admin:** ajustar dashboard de administracao e servicos de integracao ([61860ef](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/61860ef1f529f749f65ae5d15af15998d16451a6))
* **admin:** ajustar dashboard de administracao e servicos de integracao ([28054c6](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/28054c6ca51e7d151a9612ad960a36af4b5ebabd))
* **aluno:** implementa área do aluno na olericultura ([5432a68](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/5432a6851e58a358961c97bfaaabb2bfccd2547a))
* **aluno:** implementa área do aluno na olericultura ([e410b1e](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/e410b1e1de7d7fc8e67ee638687fe59e15e3ae17))
* **auth:** adiciona login Google para contas institucionais ([dd4e6c4](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/dd4e6c4b5e0f17affc2d4ed8794ec628246bb2da))
* **auth:** adiciona painel admin, vinculo docente por uep e remove s… ([5c5e78d](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/5c5e78d8681ed5391b7155c240310aba64696e86))
* **auth:** adiciona painel admin, vinculo docente por uep e remove selecao manual ([29f48ff](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/29f48ff48d122ceab55ea37ea6eb518541e10421))
* **auth:** autorizar papel docente para email de demonstracao ([1b396fd](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/1b396fdbcccc43ad1ded8068bf7b399e63b17098))
* **auth:** implementa módulo de autenticação com Spring Security e JWT ([f02cd5c](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/f02cd5c2474488171ac698ecf3afd6f0153d9e21))
* **auth:** implementa módulo de autenticação com Spring Security e JWT ([715d216](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/715d216fe9a160540f89f6a575a19e7aaa80913f))
* **auth:** login Google para contas institucionais ([7c49df5](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/7c49df5c1da48bce302073b5b748be214598ed0e))
* **ci:** adicionar categorização ao PR template e automação de release notes ([7bcdb85](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/7bcdb853faf371959c5f70c33a9c1b6df357227c))
* **ci:** adicionar categorização ao PR template e automação de release notes ([#80](https://github.com/ifpebj-ti/gestao-uep-vegetais/issues/80)) ([7d51fef](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/7d51fef28129f08732cfc6aa92334c2bfa7cb3ba))
* compartilhar ficha persistida com alunos ([3165145](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/3165145a058f59b2c1481de4d6f61b13b7aa39e1))
* exibir mudancas da ficha na linha do tempo ([da7b563](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/da7b563f855ba3bac9194b31b86edf6379123b72))
* expor historico autorizado da ficha ([c46db17](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/c46db17a00a76deaaf2a31a3f176743cfd8bfcca))
* **frontend:** inicializar estrutura base, componente button e suite de testes (closes [#53](https://github.com/ifpebj-ti/gestao-uep-vegetais/issues/53)) ([fb90521](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/fb9052151fc6cb6d593476fad928fafb4ccfa941))
* **frontend:** inicializar estrutura base, componente button e suite… ([4ef1057](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/4ef1057ce381ac805be55019c7b87dd7ec280356))
* **frontend:** reestruturação arquitetural e novos recursos de gestão agrícola ([55dc167](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/55dc1674c809bed1a9731ebbfcb3d5cb2632f2c4))
* **frontend:** reestruturação arquitetural e novos recursos de gestão agrícola ([2680c7d](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/2680c7d31b3fc140ade319e90626fcacaa70c21a))
* implementa autenticação e cadastro de usuários (closes [#39](https://github.com/ifpebj-ti/gestao-uep-vegetais/issues/39), closes [#42](https://github.com/ifpebj-ti/gestao-uep-vegetais/issues/42)) ([ab78492](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/ab784921132159bbb1b68d0198a67fbf73989ad9))
* implementa autenticação e cadastro de usuários (closes [#39](https://github.com/ifpebj-ti/gestao-uep-vegetais/issues/39), closes [#42](https://github.com/ifpebj-ti/gestao-uep-vegetais/issues/42)) ([e0e749e](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/e0e749e7181621f5852c52df5e568a244863a0e3))
* **olericultura:** compartilhar ficha e histórico do canteiro ([6af109a](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/6af109a859c4bc5a8de60fc99f4636b324006204))
* **olericultura:** implementa edição do layout dos canteiros ([79361af](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/79361afa2d7fa795415709fc7fddefdeb214dd68))
* **olericultura:** implementa edição do layout dos canteiros ([bea972e](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/bea972e1afb58afd7333623ea5e0ced1338666cc))
* **olericultura:** implementar cronograma semanal por modulos e padr… ([2b520b6](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/2b520b6efa5544ef150c387e73e892f1256e8582))
* **olericultura:** implementar cronograma semanal por modulos e padronizar unidades em kg (closes [#36](https://github.com/ifpebj-ti/gestao-uep-vegetais/issues/36)) ([d713aca](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/d713acac3bd5bd7ccad033b0eee2a0a269123cb7))
* **olericultura:** incluir ciclo e resumo dos canteiros ([37dfe05](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/37dfe05e6d8a3dfc8777404be3e7bd82533c9411))
* **olericultura:** incluir ciclo e resumo dos canteiros ([5fc67d3](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/5fc67d35213cb33dd49e86cb0a942b1ea810a448))
* persistir historico de alteracoes da ficha ([8f0c0d3](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/8f0c0d3620afc781d7017983b502ea5302d95560))
* **professor:** gerenciar turmas, códigos de acesso e ajustes de inf… ([22f8cd1](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/22f8cd16196b06a8265b3eea8dd9e4a490119cf6))
* **professor:** gerenciar turmas, códigos de acesso e ajustes de infraestrutura no mapa 3D ([878d4ed](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/878d4ed2dca7b5e4a36d7a6b08cf7d4af3b77133))
* **routes:** integrar rotas de Aluno e Fruticultura com controle ProtectedRoute ([41e39cc](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/41e39ccd9d8d8963d3038161141410713afdece5))
* sincronizar cultura e nome cientifico do canteiro ([91194a0](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/91194a08249ee2b5a89f06ba1b2d09d601cc79e6))
* sincronizar cultura e nome científico do canteiro ([9dbbacd](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/9dbbacd0e98d49329afd343e2ef24258a7ce59c5))
* verifica usuarios por email institucional ([4bb6a6a](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/4bb6a6a450ebe771bdaf492fbca081cc0d099e12))
* verificacao de e-mail institucional ([84a3182](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/84a318275808e517f852b3b82f71a3943b505f48))


### Bug Fixes

* align ficha history route ([ab9a360](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/ab9a360003647f478ad25688e583eb390429eb9a))
* atualiza pacotes alpine no dockerfile do frontend para mitigar cve (closes [#13](https://github.com/ifpebj-ti/gestao-uep-vegetais/issues/13)) ([92b7127](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/92b7127d0e58a462fa33b4fcb4caeef0fd41efa0))
* **ci:** adiciona package-lock da raiz ([350ec2c](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/350ec2cb538431755fcb45970a176a10751fa179))
* **ci:** corrigir gate de alertas CodeQL ([60ef622](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/60ef622c824026918ee26406e36257b847bea1e7))
* **ci:** pin Trivy action and version ([4dd992d](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/4dd992dc65fb7fd6584a67c87f6d762e6ab30464))
* **ci:** refresh production image bases ([101a5e7](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/101a5e720ead24c46ef9c1cccc26fd00e9198d52))
* **ci:** resolve Trivy failures in Docker pipeline ([777b533](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/777b5338646bb5beaf49ec8dd6262c1750469dc2))
* **ci:** restaura entradas inBundle do [@emnapi](https://github.com/emnapi) no package-lock.json ([5605f88](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/5605f887bfbbc7ce603ec16382b0a187fdd0b1bd))
* **ci:** run Trivy from official container ([5bac371](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/5bac371746e32eb002a112951e1fd7786c1e3047))
* **ci:** update Docker base images for Trivy ([0862701](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/0862701dd71dfa21dbbb1ff253c5ea990ec9d9a3))
* **deps:** atualiza Spring Boot 3.3.5 para 3.5.16 - corrige 6 CVEs criticos do tomcat-embed-core ([d8a612a](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/d8a612ab70aab240653813f407251cb112e46ced))
* **deps:** corrige tomcat.version hardcoded 10.1.35 para 10.1.60 - resolve 6 CVEs criticos ([5a4a3e7](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/5a4a3e74ac3a81bb313d68b131c262c2930bd05d))
* endurece verificacao por email institucional ([3566a7c](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/3566a7c8ac37c0319b564c5cfb3e75ac7aa1c740))
* evita confirmacao dupla no modo desenvolvimento ([a058c6d](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/a058c6d27dc4865cb2f1eef84a964240579b91b4))
* harden ficha history final review ([e2a43fe](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/e2a43fe6c40e88c9eb5b06873a1574e98323706b))
* **lint:** remover imports nao utilizados em PomarPage e AppRoutes.test ([04d5c3a](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/04d5c3a4cef3693bcd78cb8887a95bfd9c9988fd))
* make ficha history persistence atomic ([997c14b](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/997c14b3d7362d982018f7a1d59a04dea08ed811))
* permite cors para frontend local ([7cbfcae](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/7cbfcaefcba48e056c730c7f3eb27c7413d6da4a))
* **quality:** remover imports e variáveis não utilizados apontados pelo bot ([b14c485](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/b14c485a798a4ee10ae2c4cfb0ac62f3f84bcad0))
* **quality:** remover imports e variáveis não utilizados apontados pelo bot ([1165538](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/1165538f2011bbeec241c2a5769f41d96f74a4fc))
* **quality:** remover variavel nao utilizada nova em TurmasProfessorPage ([e9a7331](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/e9a7331882bad13629618c14ea8653b270ad13cf))
* refletir resposta canonica na ficha do aluno ([83246a9](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/83246a94b3beaefbc86b8f9a232420e7dcf5ebbe))
* remove importações não utilizadas ([25e4863](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/25e486305034f7094f2d267a0991fccc4d42c226))
* resolve criacao do dist no frontend e remove npm da imagem final do backend (closes [#13](https://github.com/ifpebj-ti/gestao-uep-vegetais/issues/13)) ([9ed37b3](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/9ed37b3cda486add044a58bab13b4ce90b8697b2))
* **routes:** restaurar rotas legadas de aluno para manter isolamento da branch de professor ([a5d453e](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/a5d453ea7cb275600840b6f6ac862c1831f73f62))
* **security:** atualiza build do backend com dependências corrigidas ([1c4eb30](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/1c4eb30ca99369d0a4f20393a94049cec936d869))
* **security:** atualiza versoes do tomcat e spring security para corrigir vulnerabilidades criticas ([97632f8](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/97632f8419eebb8238aa17a6bfac86e1aec3df44))
* **security:** impede cadastro publico como administrador ([8a4b6e0](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/8a4b6e0f640af83ec4d09b21a08a93ebf6d09bbe))
* **security:** manter protecao csrf ativa ([b05ebc1](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/b05ebc18100ac92e9fccad3f9c0e3926c6e0d4a6))
* **security:** simplifica validação de e-mail institucional para domínio do IFPE ([a6518c4](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/a6518c40b8f563a1c4d7a546498eeb8ce3be7a76))


### Performance Improvements

* otimiza renderizacao 3d e iluminacao do mapa terrarium ([8fda1de](https://github.com/ifpebj-ti/gestao-uep-vegetais/commit/8fda1de9001dd3148ee5afb123b5156038c9fe90))

## [Unreleased] - Em Desenvolvimento

### Adicionado
- Estrutura base de diretórios em monorepo separando `backend`, `frontend` e `config`.
- Arquivo `docker-compose.yml` para orquestração local dos serviços.
- `Dockerfile` configurado para o ambiente do backend.
- `Dockerfile` e arquivo `nginx.conf` configurados para o ambiente do frontend.
- Arquivo `.env.example` para mapeamento seguro de segredos e variáveis de ambiente.
- Pipeline de Integração Contínua (CI) no GitHub Actions (`.github/workflows/ci.yml`).
- Workflow para obrigatoriedade de vínculo de issues nos Pull Requests (`require-linked-issue.yml`).
- Configuração do GitHub Dependabot (`dependabot.yml`) para monitoramento de vulnerabilidades nas dependências.
- Templates padronizados para abertura de Issues (Bug Report, Feature Request e configuração geral).
- Template padronizado para Pull Requests (`pull_request_template.md`).
- Arquivos de governança globais: `.gitignore`, `LICENSE` e `README.md`.
