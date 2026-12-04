-- Migration forward para ajustes de integridade, versionamento de plantas,
-- compatibilidade de passos com quadras de dimensao 1, soft-delete reutilizavel
-- e auditoria de equipamentos (PR #257 / Issue #230).

-- 1. Versionamento otimista em plantas_pomar
ALTER TABLE plantas_pomar
    ADD COLUMN IF NOT EXISTS versao BIGINT NOT NULL DEFAULT 0;

-- 2. Permitir reutilizacao de codigo apos remocao logica da quadra
ALTER TABLE quadras_pomar
    DROP CONSTRAINT IF EXISTS quadras_pomar_codigo_key;

CREATE UNIQUE INDEX IF NOT EXISTS uk_quadras_pomar_codigo_ativo
    ON quadras_pomar (lower(codigo))
    WHERE ativo = TRUE;

-- 3. Compatibilizar passos com quadras de 1 coluna ou 1 linha (passo >= 0 quando dimensao = 1)
ALTER TABLE quadras_pomar
    DROP CONSTRAINT IF EXISTS ck_quadra_pomar_passos;

ALTER TABLE quadras_pomar
    ADD CONSTRAINT ck_quadra_pomar_passos CHECK (
        ((colunas = 1 AND passo_x_px >= 0) OR (colunas > 1 AND passo_x_px > 0))
        AND ((linhas = 1 AND passo_y_px >= 0) OR (linhas > 1 AND passo_y_px > 0))
    );

-- 4. Unicidade de codigo e de posicao entre plantas nao removidas
ALTER TABLE plantas_pomar
    DROP CONSTRAINT IF EXISTS uk_planta_pomar_quadra_codigo;

CREATE UNIQUE INDEX IF NOT EXISTS uk_plantas_pomar_quadra_codigo_ativa
    ON plantas_pomar (quadra_id, lower(codigo))
    WHERE estado <> 'REMOVIDA';

CREATE UNIQUE INDEX IF NOT EXISTS uk_plantas_pomar_quadra_posicao_ativa
    ON plantas_pomar (quadra_id, coluna, linha)
    WHERE estado <> 'REMOVIDA';

-- 5. Escopo de UEP e trilha de auditoria em equipamentos_pomar
ALTER TABLE equipamentos_pomar
    ADD COLUMN IF NOT EXISTS uep VARCHAR(12) NOT NULL DEFAULT 'fruticultura',
    ADD COLUMN IF NOT EXISTS atualizado_por UUID;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'ck_equipamento_pomar_uep'
    ) THEN
        ALTER TABLE equipamentos_pomar
            ADD CONSTRAINT ck_equipamento_pomar_uep CHECK (uep = 'fruticultura');
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'fk_equipamento_pomar_atualizado_por'
    ) THEN
        ALTER TABLE equipamentos_pomar
            ADD CONSTRAINT fk_equipamento_pomar_atualizado_por
                FOREIGN KEY (atualizado_por) REFERENCES usuarios (id);
    END IF;
END $$;

-- 6. Indice para consultas e integridade de manejos por planta
CREATE INDEX IF NOT EXISTS idx_manejo_pomar_planta
    ON manejos_pomar (planta_id);
