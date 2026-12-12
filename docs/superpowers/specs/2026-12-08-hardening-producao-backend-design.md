# Design: hardening de produção do backend (#246)

## Intenção

Evitar inicialização insegura ou destrutiva do backend publicado e garantir que as configurações de produção sejam explícitas, verificáveis e exercitadas pelo CI.

## Objetivos

- Criar um profile `prod` que valida o schema existente, usa Flyway sem limpeza e não carrega usuários de homologação/teste.
- Configurar corretamente headers encaminhados e o cookie CSRF `Secure` quando `prod` estiver ativo.
- Fazer o Caddy encaminhar `/api` diretamente ao backend, preservando o protocolo TLS externo e devolvendo 404s da API sem passar pelo fallback da SPA; definir HSTS na borda TLS.
- Fazer o serviço backend do Compose exigir credenciais e segredo JWT fortes, sem valores de fallback de desenvolvimento.
- Manter `mvn verify -Pintegration` como gate isolado do CI e adicionar verificação automatizada de que a política de autorização permanece fechada por padrão.
- Não alterar nenhum caminho sob `frontend/`.

## Fora de escopo

- Alterar qualquer arquivo sob `frontend/`, incluindo `frontend/nginx.conf`, CSP da SPA ou fallback `try_files`.
- Validar a infraestrutura pública com `curl`; requer acesso ao runtime publicado.
- Publicar ou aplicar configurações em produção.

## Abordagens consideradas

1. **Backend, borda e CI, recomendada:** profile Spring de produção, validação de segredo antes da inicialização do datasource/Flyway, cookie CSRF seguro, Caddy enviando `/api` diretamente ao backend e definindo HSTS, configuração do serviço backend no Compose e gate de autorização. Mantém todos os arquivos de frontend intocados.
2. **Endurecimento completo da SPA:** inclui a opção 1 e altera Nginx/CSP/fallback da SPA para corrigir os headers e rotas atendidos pelo frontend. Atenderia os critérios restantes, mas toca diretamente em `frontend/` e fica fora da restrição dada.
3. **Apenas profile Spring:** mudança menor, sem ajustar implantação/Compose nem garantir os gates correspondentes no CI. Não cobre os critérios de execução do backend publicado.

## Decisões e restrições

- O usuário determinou backend-only e orientou seguir as opções recomendadas; portanto, a opção 1 foi escolhida.
- Arquivos do CI, a definição do serviço backend no Compose e o Caddyfile da raiz podem ser ajustados para validar e entregar o backend; a seção do serviço frontend e todos os arquivos em `frontend/` ficam intocados.
- O ambiente local permanece conveniente para desenvolvimento; endurecimento e exigência de segredos valem no profile `prod`.
- `ddl-auto=validate` deixa Flyway como responsável pelas alterações de schema.
- Segredo JWT fraco/ausente, senha do banco fraca/ausente e variáveis obrigatórias do serviço de produção devem falhar antes da criação de beans que possam migrar/conectar ao banco, com mensagens que não imprimam os valores. O mínimo recomendado será 32 bytes para JWT e 24 para o banco.
- A política de autorização deve continuar negando por padrão; um teste arquitetural no backend deve verificar a allowlist de rotas públicas e regras explícitas das rotas sensíveis, e falhar se uma rota nova escapar dessa cobertura. O CI já executa `mvn verify -Pintegration`; essa execução será preservada.
- A PR deve declarar que CSP/headers da SPA não foram alterados. O issue não será fechado por esta PR se os critérios globais restantes dependerem de mudanças no Nginx.

## Verificação planejada

- Testes do profile de produção para `ddl-auto=validate`, Flyway, encaminhamento de headers e rejeição de segredos ausentes/fracos.
- Teste de configuração provando que `prod` emite cookie CSRF com `Secure` e desenvolvimento preserva o comportamento local.
- Gate arquitetural/estático no CI para autorização declarada e teste `mvn --batch-mode verify -Pintegration` com banco efêmero.
- Validação da configuração Compose do backend e `git diff --exit-code -- frontend/`.
- A validação HTTP pelo domínio público permanece pendente de acesso ao runtime publicado; os critérios de CSP/headers da SPA continuam fora do recorte.
