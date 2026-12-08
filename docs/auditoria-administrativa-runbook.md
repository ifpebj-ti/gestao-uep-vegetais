# Runbook de auditoria administrativa

## Acesso e proteção

`eventos_auditoria` é uma trilha interna. Restrinja leitura direta da tabela e dos logs aos operadores de segurança/auditoria autorizados, com acesso nominal, menor privilégio e registro de consultas administrativas. A aplicação não expõe endpoint público para consultar ou alterar esses eventos. A entidade é somente leitura; alterações operacionais diretas devem ser tratadas como incidente e preservadas em evidência.

Os snapshots contêm apenas campos explicitamente permitidos. Não inclua senha/hash, token, segredo, e-mail, nome, IP, corpo, query string ou cabeçalhos. Logs estruturados registram identificador do evento, request ID e metadados mínimos, nunca o snapshot completo.

O Nginx desativa o access log em todo o servidor da SPA e do proxy da API. Assim, links de convite e confirmação, referers e IPs de clientes ficam fora desse log. Para acompanhar uma chamada à API, use o `X-Request-Id` da resposta. O backend registra método, padrão de rota (ou `UNMAPPED`), status e duração com o mesmo ID.

## Consultas operacionais

Execute estas consultas somente em conexão autorizada, usando parâmetros preparados:

```sql
-- Faixa UTC: use limites inclusivo/exclusivo para facilitar paginação.
SELECT id, ocorrido_em, request_id, ator_id, ator_papel, acao,
       tipo_recurso, recurso_id, resultado, antes, depois
FROM eventos_auditoria
WHERE ocorrido_em >= :inicio_utc AND ocorrido_em < :fim_utc
ORDER BY ocorrido_em DESC
LIMIT :limite;

-- Investigar uma requisição (o request ID também está no X-Request-Id da resposta).
SELECT id, ocorrido_em, ator_id, ator_papel, acao,
       tipo_recurso, recurso_id, resultado, antes, depois
FROM eventos_auditoria
WHERE request_id = :request_id
ORDER BY ocorrido_em;

-- Atividade de um ator, ação ou recurso.
SELECT id, ocorrido_em, request_id, ator_papel, acao,
       tipo_recurso, recurso_id, resultado
FROM eventos_auditoria
WHERE ator_id = :ator_id
  AND acao = :acao
  AND tipo_recurso = :tipo_recurso
  AND recurso_id = :recurso_id
ORDER BY ocorrido_em DESC
LIMIT :limite;
```

Remova filtros que não forem necessários. Os índices estão disponíveis para data, request ID, ator, ação e tipo/ID de recurso. Para correlacionar, pesquise o mesmo `requestId` nos logs estruturados da aplicação; o ID inválido enviado pelo cliente é substituído por UUID gerado pelo servidor.

## Retenção e expurgo

Configure `app.audit.retention-days` com inteiro positivo aprovado pelo controlador de dados e pela política institucional. O serviço executa diariamente às 03:00 UTC e remove eventos anteriores ao limite calculado. Valor ausente, zero ou negativo desabilita o expurgo. Não há prazo universal fixado pela aplicação; defina-o conforme finalidade, obrigação institucional e orientação do encarregado LGPD. Preserve os registros sujeitos a investigação/ordem de preservação antes do expurgo e registre a autorização e execução da mudança de configuração.

## Alertas recomendados

O repositório não tem integração SIEM. Ao conectar a plataforma de logs/monitoramento, alerte e revise:

- sequência atípica de mudanças de UEP/status, contas, convites ou responsabilidades pelo mesmo ator;
- falhas repetidas de operações administrativas, agrupadas por ator, ação e período;
- operações fora do horário operacional ou originadas de contexto inesperado, sem coletar ou inferir IP a partir dos snapshots;
- lacunas de ingestão de logs ou indisponibilidade/erros de persistência de `eventos_auditoria`;
- falha de expurgo após retenção positiva estar configurada.

Use agrupamentos por `ator_id`, `acao`, `tipo_recurso`, `resultado` e `request_id`. Defina limiares, responsáveis e janela de resposta com a equipe operacional; evite alertas que exponham snapshots desnecessariamente.

## Resposta a incidente

1. Registre o request ID, janela UTC, ator/ação/recurso envolvidos e operador que iniciou a análise.
2. Preserve os eventos e logs correlacionados conforme procedimento institucional; não edite nem apague evidências durante a investigação.
3. Restrinja temporariamente a credencial ou privilégio suspeito pelo fluxo aprovado e avalie o impacto nos recursos afetados.
4. Documente consultas, cópias, decisões e responsáveis em canal institucional com acesso limitado.
5. Encaminhe ao encarregado/DPO e aos responsáveis técnicos para avaliar obrigação de comunicação e remediação.
6. Após a autorização de encerramento, restaure configurações, acompanhe alertas e registre a conclusão.

## Verificação de operação

Após implantação, confirme que a migração V24 e seus índices existem, que a resposta HTTP contém `X-Request-Id`, que o request ID aparece no log da requisição e nos eventos da mesma operação, e que origens CORS autorizadas podem ler o cabeçalho. Verifique também a métrica/resultado do job de retenção sem exportar dados pessoais para dashboards.
