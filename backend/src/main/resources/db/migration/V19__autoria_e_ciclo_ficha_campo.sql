ALTER TABLE fichas_campo
    ADD COLUMN IF NOT EXISTS produzido_por UUID,
    ADD COLUMN IF NOT EXISTS entregue_por UUID,
    ADD COLUMN IF NOT EXISTS aprovado_por UUID,
    ADD COLUMN IF NOT EXISTS ciclo_producao INTEGER NOT NULL DEFAULT 1;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'fk_ficha_produzido_por'
    ) THEN
        ALTER TABLE fichas_campo
            ADD CONSTRAINT fk_ficha_produzido_por
                FOREIGN KEY (produzido_por) REFERENCES usuarios (id);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'fk_ficha_entregue_por'
    ) THEN
        ALTER TABLE fichas_campo
            ADD CONSTRAINT fk_ficha_entregue_por
                FOREIGN KEY (entregue_por) REFERENCES usuarios (id);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'fk_ficha_aprovado_por'
    ) THEN
        ALTER TABLE fichas_campo
            ADD CONSTRAINT fk_ficha_aprovado_por
                FOREIGN KEY (aprovado_por) REFERENCES usuarios (id);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'ck_ficha_ciclo_producao_positivo'
    ) THEN
        ALTER TABLE fichas_campo
            ADD CONSTRAINT ck_ficha_ciclo_producao_positivo
                CHECK (ciclo_producao >= 1);
    END IF;
END $$;

ALTER TABLE historico_fichas_campo
    ADD COLUMN IF NOT EXISTS ciclo_producao INTEGER;

CREATE INDEX IF NOT EXISTS idx_historico_ficha_canteiro_ciclo
    ON historico_fichas_campo (canteiro_id, ciclo_producao, data_hora DESC);
