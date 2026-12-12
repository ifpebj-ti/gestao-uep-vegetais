-- =============================================================================
-- Diagnóstico Somente Leitura — Pré-verificação da Migração V23 (PR #276)
-- =============================================================================
-- FINALIDADE:
--   Identificar registros duplicados em `modelos_cultivo` segundo a MESMA
--   expressão de identidade do bloco `DO $$` e do índice único
--   `uk_modelos_cultivo_identidade` da migração:
--   `V23__consistencia_concorrente_modelos_e_responsaveis.sql`.
--
-- REGRAS OPERACIONAIS OBRIGATÓRIAS:
--   1. Execute este script EXCLUSIVAMENTE em modo somente leitura
--      (ex.: `psql -v ON_ERROR_STOP=1` com sessão read-only).
--   2. Este arquivo contém APENAS instruções `SELECT` e NÃO altera nenhum dado.
--   3. Registros inativos (`ativo = FALSE`) NÃO são ignorados, pois o índice
--      `uk_modelos_cultivo_identidade` abrange toda a tabela `modelos_cultivo`.
--   4. Duplicidades entre UEPs diferentes NÃO violam a unicidade (a chave
--      inclui `uep`).
--   5. Qualquer linha retornada pela CONSULTA 1 indica duplicidade BLOQUEANTE
--      que fará a migração V23 abortar com `RAISE EXCEPTION`. Investigue e
--      resolva manualmente (preservando os vínculos da FK `fichas_campo.modelo_cultivo_id`
--      e as referências históricas em `historico_fichas_campo_alteracoes`;
--      `fichas_campo_ciclos` não possui FK para `modelos_cultivo` no schema V20)
--      ANTES de iniciar o deploy.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- CONSULTA 1 (BLOQUEANTE): Duplicidades que efetivamente impedirão a V23
-- -----------------------------------------------------------------------------
-- Projeta em memória (sem modificar a tabela) o ajuste de variedade previsto
-- nas linhas 3-12 da V23 apenas para os dois seeds legados da V8
-- (`00000000-0000-0000-0000-000000000501` e `...0502`), aplicando em seguida
-- exatamente a mesma normalização do bloco `DO $$` e de
-- `uk_modelos_cultivo_identidade`:
--   - uep
--   - lower(btrim(cultura, ' ' || chr(9) || chr(10) || chr(11) || chr(12) || chr(13)))
--   - lower(coalesce(btrim(variedade, ' ' || chr(9) || chr(10) || chr(11) || chr(12) || chr(13)), ''))
--
-- Resultado esperado para prosseguir com o deploy: 0 linhas.
-- -----------------------------------------------------------------------------
WITH modelos_pos_ajuste_seed AS (
    SELECT
        id,
        uep,
        cultura,
        CASE
            WHEN id = '00000000-0000-0000-0000-000000000501'
                 AND lower(variedade) = 'cucurbita pepo l.'
                THEN 'Cucurbita pepo L. - Caserta'
            WHEN id = '00000000-0000-0000-0000-000000000502'
                 AND lower(variedade) = 'cucurbita pepo l.'
                THEN 'Cucurbita pepo L. - Menina'
            ELSE variedade
        END AS variedade_efetiva,
        ativo,
        criado_em,
        atualizado_em
    FROM modelos_cultivo
),
duplicidades_bloqueantes AS (
    SELECT
        uep,
        lower(btrim(cultura, ' ' || chr(9) || chr(10) || chr(11) || chr(12) || chr(13))) AS cultura_normalizada,
        lower(coalesce(btrim(variedade_efetiva, ' ' || chr(9) || chr(10) || chr(11) || chr(12) || chr(13)), '')) AS variedade_normalizada,
        COUNT(*) AS quantidade_duplicados,
        array_agg(id ORDER BY id) AS ids_envolvidos,
        array_agg(ativo ORDER BY id) AS situacoes_ativo,
        string_agg(
            id::text || ' (ativo=' || ativo::text
            || ', cultura=' || cultura
            || ', variedade=' || coalesce(variedade_efetiva, '<NULL>') || ')',
            ' | ' ORDER BY id
        ) AS detalhes_registros
    FROM modelos_pos_ajuste_seed
    GROUP BY
        uep,
        lower(btrim(cultura, ' ' || chr(9) || chr(10) || chr(11) || chr(12) || chr(13))),
        lower(coalesce(btrim(variedade_efetiva, ' ' || chr(9) || chr(10) || chr(11) || chr(12) || chr(13)), ''))
    HAVING COUNT(*) > 1
)
SELECT
    uep,
    cultura_normalizada,
    variedade_normalizada,
    quantidade_duplicados,
    ids_envolvidos,
    situacoes_ativo,
    detalhes_registros
FROM duplicidades_bloqueantes
ORDER BY uep, cultura_normalizada, variedade_normalizada;

-- -----------------------------------------------------------------------------
-- CONSULTA 2 (DETALHAMENTO POR REGISTRO): Todos os registros individuais
-- envolvidos em duplicidades bloqueantes e seus vínculos no banco
-- -----------------------------------------------------------------------------
-- Mapeamento verificado nas migrations V1..V23:
--   - `fichas_campo.modelo_cultivo_id` -> ÚNICA chave estrangeira (`fk_ficha_modelo_cultivo`, V5)
--     que referencia `modelos_cultivo(id)`.
--   - `historico_fichas_campo_alteracoes` -> referências históricas não-FK via UUID textual
--     quando `campo = 'modeloCultivoId'` (`valor_anterior` ou `valor_novo`).
--   - `fichas_campo_ciclos` (V20) -> NÃO possui `modelo_cultivo_id` nem FK para
--     `modelos_cultivo` (armazena apenas snapshot textual da cultura/espaçamento).
--
-- Use esta consulta para inspeção manual caso a CONSULTA 1 retorne linhas.
-- Não remova nem funda registros com vínculos sem avaliação funcional.
-- -----------------------------------------------------------------------------
WITH modelos_pos_ajuste_seed AS (
    SELECT
        id,
        uep,
        cultura,
        variedade AS variedade_atual,
        CASE
            WHEN id = '00000000-0000-0000-0000-000000000501'
                 AND lower(variedade) = 'cucurbita pepo l.'
                THEN 'Cucurbita pepo L. - Caserta'
            WHEN id = '00000000-0000-0000-0000-000000000502'
                 AND lower(variedade) = 'cucurbita pepo l.'
                THEN 'Cucurbita pepo L. - Menina'
            ELSE variedade
        END AS variedade_efetiva,
        ativo,
        criado_em,
        atualizado_em
    FROM modelos_cultivo
),
chaves_duplicadas AS (
    SELECT
        uep,
        lower(btrim(cultura, ' ' || chr(9) || chr(10) || chr(11) || chr(12) || chr(13))) AS cultura_norm,
        lower(coalesce(btrim(variedade_efetiva, ' ' || chr(9) || chr(10) || chr(11) || chr(12) || chr(13)), '')) AS variedade_norm
    FROM modelos_pos_ajuste_seed
    GROUP BY 1, 2, 3
    HAVING COUNT(*) > 1
)
SELECT
    m.id,
    m.uep,
    m.cultura,
    m.variedade_atual,
    m.variedade_efetiva,
    m.ativo,
    m.criado_em,
    m.atualizado_em,
    (SELECT COUNT(*) FROM fichas_campo f WHERE f.modelo_cultivo_id = m.id) AS qtd_fichas_vinculadas,
    (SELECT array_agg(f.canteiro_id ORDER BY f.canteiro_id)
       FROM fichas_campo f
      WHERE f.modelo_cultivo_id = m.id) AS canteiros_fichas_vinculadas,
    (SELECT COUNT(DISTINCT a.evento_id)
       FROM historico_fichas_campo_alteracoes a
      WHERE a.campo = 'modeloCultivoId'
        AND (a.valor_anterior = m.id::text OR a.valor_novo = m.id::text)) AS qtd_eventos_historico,
    (SELECT array_agg(DISTINCT a.evento_id ORDER BY a.evento_id)
       FROM historico_fichas_campo_alteracoes a
      WHERE a.campo = 'modeloCultivoId'
        AND (a.valor_anterior = m.id::text OR a.valor_novo = m.id::text)) AS eventos_historico_ids
FROM modelos_pos_ajuste_seed m
JOIN chaves_duplicadas d
  ON d.uep = m.uep
 AND d.cultura_norm = lower(btrim(m.cultura, ' ' || chr(9) || chr(10) || chr(11) || chr(12) || chr(13)))
 AND d.variedade_norm = lower(coalesce(btrim(m.variedade_efetiva, ' ' || chr(9) || chr(10) || chr(11) || chr(12) || chr(13)), ''))
ORDER BY m.uep, d.cultura_norm, d.variedade_norm, m.ativo DESC, m.criado_em ASC, m.id;

-- -----------------------------------------------------------------------------
-- CONSULTA 3 (VISÃO BRUTA PRÉ-SEED): Duplicidades atuais antes do UPDATE da V23
-- -----------------------------------------------------------------------------
-- Reproduz literalmente o GROUP BY do bloco `DO $$` sem projetar a correção
-- dos dois seeds `0501`/`0502`. Em bancos com V8 aplicada e sem duplicidades
-- manuais, espera-se retornar exclusivamente o par de seeds `...0501` e `...0502`
-- em `olericultura / abobrinha / cucurbita pepo l.`.
-- -----------------------------------------------------------------------------
SELECT
    uep,
    lower(btrim(cultura, ' ' || chr(9) || chr(10) || chr(11) || chr(12) || chr(13))) AS cultura_normalizada,
    lower(coalesce(btrim(variedade, ' ' || chr(9) || chr(10) || chr(11) || chr(12) || chr(13)), '')) AS variedade_normalizada,
    COUNT(*) AS quantidade_duplicados,
    array_agg(id ORDER BY id) AS ids_envolvidos,
    array_agg(ativo ORDER BY id) AS situacoes_ativo
FROM modelos_cultivo
GROUP BY
    uep,
    lower(btrim(cultura, ' ' || chr(9) || chr(10) || chr(11) || chr(12) || chr(13))),
    lower(coalesce(btrim(variedade, ' ' || chr(9) || chr(10) || chr(11) || chr(12) || chr(13)), ''))
HAVING COUNT(*) > 1
ORDER BY uep, cultura_normalizada, variedade_normalizada;
