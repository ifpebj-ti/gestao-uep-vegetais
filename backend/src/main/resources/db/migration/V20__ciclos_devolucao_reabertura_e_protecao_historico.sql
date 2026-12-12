ALTER TABLE fichas_campo
    ADD COLUMN IF NOT EXISTS justificativa_devolucao TEXT,
    ADD COLUMN IF NOT EXISTS devolvido_por UUID,
    ADD COLUMN IF NOT EXISTS data_devolucao VARCHAR(32),
    ADD COLUMN IF NOT EXISTS justificativa_reabertura TEXT,
    ADD COLUMN IF NOT EXISTS reaberto_por UUID,
    ADD COLUMN IF NOT EXISTS data_reabertura VARCHAR(32);

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'fk_ficha_devolvido_por'
    ) THEN
        ALTER TABLE fichas_campo
            ADD CONSTRAINT fk_ficha_devolvido_por
                FOREIGN KEY (devolvido_por) REFERENCES usuarios (id);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'fk_ficha_reaberto_por'
    ) THEN
        ALTER TABLE fichas_campo
            ADD CONSTRAINT fk_ficha_reaberto_por
                FOREIGN KEY (reaberto_por) REFERENCES usuarios (id);
    END IF;
END $$;

CREATE TABLE IF NOT EXISTS fichas_campo_ciclos (
    id UUID NOT NULL PRIMARY KEY,
    canteiro_id VARCHAR(64) NOT NULL,
    ciclo_producao INTEGER NOT NULL,
    grupo TEXT,
    turma VARCHAR(180),
    canteiro_codigo VARCHAR(32),
    cultura TEXT,
    data_plantio VARCHAR(32),
    espacamento TEXT,
    plantas_por_canteiro TEXT,
    previsao_colheita VARCHAR(32),
    adubacao TEXT,
    controle_pragas TEXT,
    limpa_capina TEXT,
    observacoes TEXT,
    area_canteiro_m2 NUMERIC(10, 2),
    plantas_por_canteiro_valor NUMERIC(12, 2),
    previsao_colheita_kg NUMERIC(12, 2),
    status_entrega VARCHAR(32) NOT NULL,
    data_entrega VARCHAR(32),
    visto_assinado BOOLEAN NOT NULL DEFAULT FALSE,
    data_visto VARCHAR(32),
    parecer TEXT,
    produzido_por UUID,
    entregue_por UUID,
    aprovado_por UUID,
    responsaveis_snapshot TEXT,
    reaberto_por UUID,
    data_reabertura VARCHAR(32),
    justificativa_reabertura TEXT,
    arquivado_em TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_ficha_ciclo_canteiro
        FOREIGN KEY (canteiro_id) REFERENCES canteiros (id),
    CONSTRAINT fk_ficha_ciclo_produzido_por
        FOREIGN KEY (produzido_por) REFERENCES usuarios (id),
    CONSTRAINT fk_ficha_ciclo_entregue_por
        FOREIGN KEY (entregue_por) REFERENCES usuarios (id),
    CONSTRAINT fk_ficha_ciclo_aprovado_por
        FOREIGN KEY (aprovado_por) REFERENCES usuarios (id),
    CONSTRAINT fk_ficha_ciclo_reaberto_por
        FOREIGN KEY (reaberto_por) REFERENCES usuarios (id),
    CONSTRAINT uk_ficha_ciclo_canteiro_numero
        UNIQUE (canteiro_id, ciclo_producao),
    CONSTRAINT ck_ficha_ciclo_numero_positivo
        CHECK (ciclo_producao >= 1)
);

CREATE INDEX IF NOT EXISTS idx_ficha_ciclo_canteiro
    ON fichas_campo_ciclos (canteiro_id, ciclo_producao DESC);

CREATE OR REPLACE FUNCTION impedir_alteracao_historico_ficha_campo()
RETURNS TRIGGER AS $$
BEGIN
    -- UPDATE e sempre proibido em tabelas de auditoria append-only.
    -- A configuracao de sessao app.allow_history_purge destina-se exclusivamente
    -- a limpeza controlada de dados sinteticos em teardown de testes ou manutencao
    -- autorizada via DELETE; a aplicacao nunca habilita essa configuracao.
    IF TG_OP = 'DELETE' AND current_setting('app.allow_history_purge', true) = 'true' THEN
        RETURN OLD;
    END IF;
    RAISE EXCEPTION 'Historico de ficha de campo e imutavel (% nao permitido em %)', TG_OP, TG_TABLE_NAME;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_impedir_alteracao_historico_fichas_campo ON historico_fichas_campo;
CREATE TRIGGER trg_impedir_alteracao_historico_fichas_campo
    BEFORE UPDATE OR DELETE ON historico_fichas_campo
    FOR EACH ROW
    EXECUTE FUNCTION impedir_alteracao_historico_ficha_campo();

DROP TRIGGER IF EXISTS trg_impedir_alteracao_historico_fichas_campo_alteracoes ON historico_fichas_campo_alteracoes;
CREATE TRIGGER trg_impedir_alteracao_historico_fichas_campo_alteracoes
    BEFORE UPDATE OR DELETE ON historico_fichas_campo_alteracoes
    FOR EACH ROW
    EXECUTE FUNCTION impedir_alteracao_historico_ficha_campo();
