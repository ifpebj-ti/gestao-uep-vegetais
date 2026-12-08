-- Migration aditiva V19: persistencia do layout espacial dos canteiros
-- e configuracao do terreno da UEP Olericultura (Issue #158).
-- Preserva todos os IDs, fichas de campo, responsaveis e historicos existentes.

-- 1. Evolucao aditiva da tabela canteiros com geometria, tipo, ciclo de vida,
--    concorrencia otimista e trilha de auditoria.
ALTER TABLE canteiros
    ADD COLUMN IF NOT EXISTS tipo VARCHAR(20) NOT NULL DEFAULT 'HORTALICA',
    ADD COLUMN IF NOT EXISTS setor VARCHAR(120),
    ADD COLUMN IF NOT EXISTS pos_x NUMERIC(10,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS pos_z NUMERIC(10,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS largura_m NUMERIC(8,2) NOT NULL DEFAULT 5.20,
    ADD COLUMN IF NOT EXISTS comprimento_m NUMERIC(8,2) NOT NULL DEFAULT 1.60,
    ADD COLUMN IF NOT EXISTS rotacao_rad NUMERIC(8,4) NOT NULL DEFAULT 0.0000,
    ADD COLUMN IF NOT EXISTS ativo BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS versao BIGINT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS criado_em TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ADD COLUMN IF NOT EXISTS atualizado_em TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ADD COLUMN IF NOT EXISTS atualizado_por UUID,
    ADD COLUMN IF NOT EXISTS desativado_em TIMESTAMP WITH TIME ZONE,
    ADD COLUMN IF NOT EXISTS desativado_por UUID;

-- 2. Backfill deterministico das coordenadas, dimensoes, tipo e setor dos 31 registros
--    semeados em V3, utilizando exatamente os dados espaciais vigentes da UEP Olericultura
--    (origem: frontend/src/modules/olericultura/data/horticulturaData.ts).
UPDATE canteiros SET tipo = 'HORTALICA', setor = 'Hortaliças Folhosas',          pos_x =  5.00, pos_z = -16.50, largura_m =  5.20, comprimento_m =  1.60, rotacao_rad =  0.0000 WHERE id = 'c-01';
UPDATE canteiros SET tipo = 'HORTALICA', setor = NULL,                           pos_x =  5.00, pos_z = -13.50, largura_m =  5.20, comprimento_m =  1.60, rotacao_rad =  0.0000 WHERE id = 'c-02';
UPDATE canteiros SET tipo = 'HORTALICA', setor = 'Hortaliças Folhosas',          pos_x =  5.00, pos_z = -10.50, largura_m =  5.20, comprimento_m =  1.60, rotacao_rad =  0.0000 WHERE id = 'c-03';
UPDATE canteiros SET tipo = 'HORTALICA', setor = 'Raízes e Tubérculos',          pos_x =  5.00, pos_z =  -7.50, largura_m =  5.20, comprimento_m =  1.60, rotacao_rad =  0.0000 WHERE id = 'c-04';
UPDATE canteiros SET tipo = 'HORTALICA', setor = 'Raízes e Tubérculos',          pos_x =  5.00, pos_z =  -4.50, largura_m =  5.20, comprimento_m =  1.60, rotacao_rad =  0.0000 WHERE id = 'c-05';
UPDATE canteiros SET tipo = 'HORTALICA', setor = 'Hortaliças Folhosas',          pos_x =  5.00, pos_z =  -1.50, largura_m =  5.20, comprimento_m =  1.60, rotacao_rad =  0.0000 WHERE id = 'c-06';
UPDATE canteiros SET tipo = 'HORTALICA', setor = 'Condimentares e Folhosas',     pos_x =  5.00, pos_z =   1.50, largura_m =  5.20, comprimento_m =  1.60, rotacao_rad =  0.0000 WHERE id = 'c-07';
UPDATE canteiros SET tipo = 'HORTALICA', setor = 'Condimentares e Folhosas',     pos_x =  5.00, pos_z =   4.50, largura_m =  5.20, comprimento_m =  1.60, rotacao_rad =  0.0000 WHERE id = 'c-08';
UPDATE canteiros SET tipo = 'HORTALICA', setor = 'Raízes Rápidas',               pos_x =  5.00, pos_z =   7.50, largura_m =  5.20, comprimento_m =  1.60, rotacao_rad =  0.0000 WHERE id = 'c-09';
UPDATE canteiros SET tipo = 'HORTALICA', setor = 'Hortaliças Folhosas',          pos_x =  5.00, pos_z =  10.50, largura_m =  5.20, comprimento_m =  1.60, rotacao_rad =  0.0000 WHERE id = 'c-10';
UPDATE canteiros SET tipo = 'HORTALICA', setor = 'Hortaliças Aquáticas/Úmidas',  pos_x =  5.00, pos_z =  13.50, largura_m =  5.20, comprimento_m =  1.60, rotacao_rad =  0.0000 WHERE id = 'c-11';
UPDATE canteiros SET tipo = 'HORTALICA', setor = 'Condimentares e Folhosas',     pos_x =  5.00, pos_z =  16.50, largura_m =  5.20, comprimento_m =  1.60, rotacao_rad =  0.0000 WHERE id = 'c-12';

UPDATE canteiros SET tipo = 'HORTALICA', setor = 'Frutos Solanáceas',            pos_x = 12.00, pos_z = -16.50, largura_m =  5.20, comprimento_m =  1.60, rotacao_rad =  0.0000 WHERE id = 'c-13';
UPDATE canteiros SET tipo = 'HORTALICA', setor = 'Frutos Solanáceas',            pos_x = 12.00, pos_z = -13.50, largura_m =  5.20, comprimento_m =  1.60, rotacao_rad =  0.0000 WHERE id = 'c-14';
UPDATE canteiros SET tipo = 'HORTALICA', setor = 'Frutos Solanáceas',            pos_x = 12.00, pos_z = -10.50, largura_m =  5.20, comprimento_m =  1.60, rotacao_rad =  0.0000 WHERE id = 'c-15';
UPDATE canteiros SET tipo = 'HORTALICA', setor = 'Cucurbitáceas',                pos_x = 12.00, pos_z =  -7.50, largura_m =  5.20, comprimento_m =  1.60, rotacao_rad =  0.0000 WHERE id = 'c-16';
UPDATE canteiros SET tipo = 'HORTALICA', setor = 'Malváceas',                    pos_x = 12.00, pos_z =  -4.50, largura_m =  5.20, comprimento_m =  1.60, rotacao_rad =  0.0000 WHERE id = 'c-17';
UPDATE canteiros SET tipo = 'HORTALICA', setor = 'Hortaliças Folhosas',          pos_x = 12.00, pos_z =  -1.50, largura_m =  5.20, comprimento_m =  1.60, rotacao_rad =  0.0000 WHERE id = 'c-18';
UPDATE canteiros SET tipo = 'HORTALICA', setor = 'Raízes e Tubérculos',          pos_x = 12.00, pos_z =   1.50, largura_m =  5.20, comprimento_m =  1.60, rotacao_rad =  0.0000 WHERE id = 'c-19';
UPDATE canteiros SET tipo = 'HORTALICA', setor = 'Brássicas Folhosas',           pos_x = 12.00, pos_z =   4.50, largura_m =  5.20, comprimento_m =  1.60, rotacao_rad =  0.0000 WHERE id = 'c-20';
UPDATE canteiros SET tipo = 'HORTALICA', setor = NULL,                           pos_x = 12.00, pos_z =   7.50, largura_m =  5.20, comprimento_m =  1.60, rotacao_rad =  0.0000 WHERE id = 'c-21';
UPDATE canteiros SET tipo = 'HORTALICA', setor = 'Brássicas de Cabeça',          pos_x = 12.00, pos_z =  10.50, largura_m =  5.20, comprimento_m =  1.60, rotacao_rad =  0.0000 WHERE id = 'c-22';
UPDATE canteiros SET tipo = 'HORTALICA', setor = 'Brássicas de Inflorescência',  pos_x = 12.00, pos_z =  13.50, largura_m =  5.20, comprimento_m =  1.60, rotacao_rad =  0.0000 WHERE id = 'c-23';
UPDATE canteiros SET tipo = 'HORTALICA', setor = 'Brássicas de Inflorescência',  pos_x = 12.00, pos_z =  16.50, largura_m =  5.20, comprimento_m =  1.60, rotacao_rad =  0.0000 WHERE id = 'c-24';

UPDATE canteiros SET tipo = 'MEDICINAL', setor = 'Plantas Medicinais e Aromáticas', pos_x =  8.50, pos_z =  20.50, largura_m = 13.50, comprimento_m =  2.20, rotacao_rad =  0.0000 WHERE id = 'med-01';
UPDATE canteiros SET tipo = 'MEDICINAL', setor = 'Plantas Medicinais e Aromáticas', pos_x =  8.50, pos_z =  24.20, largura_m = 14.50, comprimento_m =  2.60, rotacao_rad =  0.0000 WHERE id = 'med-02';
UPDATE canteiros SET tipo = 'MEDICINAL', setor = 'Plantas Medicinais e Aromáticas', pos_x =  8.80, pos_z =  29.50, largura_m = 16.00, comprimento_m =  4.80, rotacao_rad =  0.0000 WHERE id = 'med-03';

UPDATE canteiros SET tipo = 'COMPOSTEIRA', setor = 'Gestão de Resíduos e Biomassa', pos_x = -8.50, pos_z =  -8.00, largura_m =  3.50, comprimento_m = 18.00, rotacao_rad =  0.0000 WHERE id = 'composteira';
UPDATE canteiros SET tipo = 'RECEPCAO',    setor = 'Apoio e Logística UEP',         pos_x = -7.50, pos_z =   9.00, largura_m =  4.20, comprimento_m =  8.00, rotacao_rad =  0.0000 WHERE id = 'recepcao';
UPDATE canteiros SET tipo = 'MINHOCARIO',  setor = 'Vermicompostagem',              pos_x = -6.50, pos_z =  19.50, largura_m =  2.80, comprimento_m =  5.50, rotacao_rad = -0.3500 WHERE id = 'minhocario';
UPDATE canteiros SET tipo = 'AGUA',        setor = 'Recursos Hídricos e Irrigação', pos_x = -1.50, pos_z = -10.50, largura_m =  4.80, comprimento_m =  3.50, rotacao_rad =  0.0000 WHERE id = 'agua';

-- 3. Constraints de integridade e auditoria em canteiros
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ck_canteiros_tipo') THEN
        ALTER TABLE canteiros
            ADD CONSTRAINT ck_canteiros_tipo
                CHECK (tipo IN ('HORTALICA', 'MEDICINAL', 'COMPOSTEIRA', 'AGUA', 'MINHOCARIO', 'RECEPCAO'));
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ck_canteiros_dimensoes') THEN
        ALTER TABLE canteiros
            ADD CONSTRAINT ck_canteiros_dimensoes
                CHECK (largura_m BETWEEN 0.50 AND 50.00 AND comprimento_m BETWEEN 0.50 AND 100.00);
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ck_canteiros_rotacao') THEN
        ALTER TABLE canteiros
            ADD CONSTRAINT ck_canteiros_rotacao
                CHECK (rotacao_rad BETWEEN -6.2832 AND 6.2832);
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_canteiro_atualizado_por') THEN
        ALTER TABLE canteiros
            ADD CONSTRAINT fk_canteiro_atualizado_por
                FOREIGN KEY (atualizado_por) REFERENCES usuarios (id);
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_canteiro_desativado_por') THEN
        ALTER TABLE canteiros
            ADD CONSTRAINT fk_canteiro_desativado_por
                FOREIGN KEY (desativado_por) REFERENCES usuarios (id);
    END IF;
END $$;

-- 4. Substituicao da restricao unica global de codigo por indice unico parcial entre ativos
--    (permite reutilizacao de codigo apos desativacao logica sem conflitar com historicos).
ALTER TABLE canteiros
    DROP CONSTRAINT IF EXISTS canteiros_codigo_key;

CREATE UNIQUE INDEX IF NOT EXISTS uk_canteiros_uep_codigo_ativo
    ON canteiros (uep, lower(codigo))
    WHERE ativo = TRUE;

CREATE INDEX IF NOT EXISTS idx_canteiros_uep_ativo
    ON canteiros (uep, ativo);

-- 5. Configuracao espacial do terreno da UEP (substitui terrarium_terreno_dimensoes_v1)
CREATE TABLE IF NOT EXISTS terrenos_uep (
    uep VARCHAR(12) NOT NULL PRIMARY KEY,
    nome_area VARCHAR(160) NOT NULL,
    largura_m NUMERIC(8,2) NOT NULL,
    comprimento_m NUMERIC(8,2) NOT NULL,
    origem_x NUMERIC(10,2) NOT NULL DEFAULT -14.50,
    origem_z NUMERIC(10,2) NOT NULL DEFAULT -19.00,
    espacamento_grade_m NUMERIC(6,2) NOT NULL DEFAULT 0.50,
    tipo_formato VARCHAR(20) NOT NULL DEFAULT 'RETANGULAR',
    versao BIGINT NOT NULL DEFAULT 0,
    criado_em TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    atualizado_em TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    atualizado_por UUID,
    CONSTRAINT ck_terreno_uep CHECK (uep IN ('olericultura', 'fruticultura')),
    CONSTRAINT ck_terreno_dimensoes CHECK (largura_m BETWEEN 10.00 AND 200.00 AND comprimento_m BETWEEN 10.00 AND 300.00),
    CONSTRAINT ck_terreno_grade CHECK (espacamento_grade_m BETWEEN 0.10 AND 5.00),
    CONSTRAINT ck_terreno_formato CHECK (tipo_formato IN ('REAL_UEP', 'RETANGULAR', 'PERSONALIZADO')),
    CONSTRAINT fk_terreno_atualizado_por FOREIGN KEY (atualizado_por) REFERENCES usuarios (id)
);

-- Seed inicial do terreno da UEP Olericultura (DIMENSOES_TERRENO_PADRAO em canteiroLayoutService.ts)
INSERT INTO terrenos_uep (
    uep,
    nome_area,
    largura_m,
    comprimento_m,
    origem_x,
    origem_z,
    espacamento_grade_m,
    tipo_formato
) VALUES (
    'olericultura',
    'UEP Vegetais - Olericultura & Plantas Medicinais',
    32.00,
    60.00,
    -14.50,
    -19.00,
    0.50,
    'RETANGULAR'
)
ON CONFLICT (uep) DO NOTHING;
