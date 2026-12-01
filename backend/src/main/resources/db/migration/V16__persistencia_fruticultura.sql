CREATE TABLE IF NOT EXISTS quadras_pomar (
    id VARCHAR(64) NOT NULL PRIMARY KEY,
    codigo VARCHAR(32) NOT NULL UNIQUE,
    nome VARCHAR(120) NOT NULL,
    uep VARCHAR(12) NOT NULL DEFAULT 'fruticultura',
    tipo VARCHAR(20) NOT NULL,
    tipo_fruteira VARCHAR(20) NOT NULL,
    origem_x_px INTEGER NOT NULL,
    origem_y_px INTEGER NOT NULL,
    colunas INTEGER NOT NULL,
    linhas INTEGER NOT NULL,
    passo_x_px NUMERIC(10,3) NOT NULL,
    passo_y_px NUMERIC(10,3) NOT NULL,
    largura_px NUMERIC(10,3) NOT NULL,
    altura_px NUMERIC(10,3) NOT NULL,
    rotacao_graus NUMERIC(8,3) NOT NULL,
    ativo BOOLEAN NOT NULL DEFAULT TRUE,
    versao BIGINT NOT NULL DEFAULT 0,
    criado_em TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    atualizado_em TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    atualizado_por UUID,
    CONSTRAINT ck_quadra_pomar_uep CHECK (uep = 'fruticultura'),
    CONSTRAINT ck_quadra_pomar_tipo CHECK (tipo IN ('FRUTEIRA', 'VIDEIRA', 'EQUIPAMENTO')),
    CONSTRAINT ck_quadra_pomar_tipo_fruteira CHECK (
        tipo_fruteira IN ('GOIABA', 'BANANA', 'MANGA', 'COCO', 'UVA', 'CITROS', 'GRAVIOLA', 'PITAYA', 'EQUIPAMENTO')
    ),
    CONSTRAINT ck_quadra_pomar_origem CHECK (origem_x_px >= 0 AND origem_y_px >= 0),
    CONSTRAINT ck_quadra_pomar_dimensoes CHECK (colunas BETWEEN 1 AND 200 AND linhas BETWEEN 1 AND 200),
    CONSTRAINT ck_quadra_pomar_passos CHECK (passo_x_px > 0 AND passo_y_px > 0),
    CONSTRAINT ck_quadra_pomar_tamanho CHECK (largura_px > 0 AND altura_px > 0),
    CONSTRAINT ck_quadra_pomar_rotacao CHECK (rotacao_graus BETWEEN -360 AND 360),
    CONSTRAINT fk_quadra_pomar_atualizado_por FOREIGN KEY (atualizado_por) REFERENCES usuarios (id)
);

CREATE TABLE IF NOT EXISTS quadra_pomar_culturas (
    quadra_id VARCHAR(64) NOT NULL,
    ordem INTEGER NOT NULL,
    cultura VARCHAR(80) NOT NULL,
    CONSTRAINT pk_quadra_pomar_culturas PRIMARY KEY (quadra_id, ordem),
    CONSTRAINT fk_quadra_pomar_culturas_quadra FOREIGN KEY (quadra_id) REFERENCES quadras_pomar (id) ON DELETE CASCADE,
    CONSTRAINT ck_quadra_pomar_culturas_ordem CHECK (ordem >= 0)
);

CREATE TABLE IF NOT EXISTS plantas_pomar (
    id UUID NOT NULL PRIMARY KEY,
    quadra_id VARCHAR(64) NOT NULL,
    codigo VARCHAR(32) NOT NULL,
    cultura VARCHAR(120) NOT NULL,
    coluna INTEGER NOT NULL,
    linha INTEGER NOT NULL,
    estado VARCHAR(20) NOT NULL DEFAULT 'ATIVA',
    criado_em TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    atualizado_em TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_planta_pomar_quadra FOREIGN KEY (quadra_id) REFERENCES quadras_pomar (id),
    CONSTRAINT uk_planta_pomar_quadra_codigo UNIQUE (quadra_id, codigo),
    CONSTRAINT ck_planta_pomar_posicao CHECK (coluna >= 0 AND linha >= 0),
    CONSTRAINT ck_planta_pomar_estado CHECK (estado IN ('ATIVA', 'INATIVA', 'REMOVIDA'))
);

CREATE TABLE IF NOT EXISTS quadra_pomar_responsaveis (
    id UUID NOT NULL PRIMARY KEY,
    quadra_id VARCHAR(64) NOT NULL,
    usuario_id UUID NOT NULL,
    criado_em TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_quadra_pomar_responsavel_quadra FOREIGN KEY (quadra_id) REFERENCES quadras_pomar (id) ON DELETE CASCADE,
    CONSTRAINT fk_quadra_pomar_responsavel_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios (id),
    CONSTRAINT uk_quadra_pomar_responsavel UNIQUE (quadra_id, usuario_id)
);

CREATE TABLE IF NOT EXISTS manejos_pomar (
    id UUID NOT NULL PRIMARY KEY,
    quadra_id VARCHAR(64) NOT NULL,
    planta_id UUID,
    tipo VARCHAR(30) NOT NULL,
    descricao VARCHAR(2000) NOT NULL,
    realizado_em TIMESTAMP WITH TIME ZONE NOT NULL,
    situacao VARCHAR(20) NOT NULL,
    responsavel_id UUID NOT NULL,
    criado_em TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_manejo_pomar_quadra FOREIGN KEY (quadra_id) REFERENCES quadras_pomar (id),
    CONSTRAINT fk_manejo_pomar_planta FOREIGN KEY (planta_id) REFERENCES plantas_pomar (id),
    CONSTRAINT fk_manejo_pomar_responsavel FOREIGN KEY (responsavel_id) REFERENCES usuarios (id),
    CONSTRAINT ck_manejo_pomar_tipo CHECK (tipo IN ('PODA', 'IRRIGACAO', 'ADUBACAO', 'COLHEITA', 'CONTROLE_PRAGAS', 'OUTRO')),
    CONSTRAINT ck_manejo_pomar_situacao CHECK (situacao IN ('PLANEJADO', 'CONCLUIDO', 'CANCELADO')),
    CONSTRAINT ck_manejo_pomar_descricao CHECK (length(trim(descricao)) > 0)
);

CREATE TABLE IF NOT EXISTS equipamentos_pomar (
    id UUID NOT NULL PRIMARY KEY,
    nome VARCHAR(160) NOT NULL,
    categoria VARCHAR(20) NOT NULL,
    quantidade_total INTEGER NOT NULL,
    quantidade_disponivel INTEGER NOT NULL,
    unidade VARCHAR(40) NOT NULL,
    estado VARCHAR(30) NOT NULL,
    localizacao VARCHAR(180) NOT NULL,
    ultima_manutencao DATE,
    ativo BOOLEAN NOT NULL DEFAULT TRUE,
    versao BIGINT NOT NULL DEFAULT 0,
    criado_em TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    atualizado_em TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT ck_equipamento_pomar_quantidade CHECK (quantidade_total >= 1 AND quantidade_disponivel BETWEEN 0 AND quantidade_total),
    CONSTRAINT ck_equipamento_pomar_categoria CHECK (categoria IN ('FERRAMENTA', 'INSUMO', 'EPI', 'IRRIGACAO', 'COLHEITA')),
    CONSTRAINT ck_equipamento_pomar_estado CHECK (estado IN ('EXCELENTE', 'BOM', 'NECESSITA_MANUTENCAO'))
);

CREATE INDEX IF NOT EXISTS idx_quadra_pomar_uep_ativo ON quadras_pomar (uep, ativo);
CREATE INDEX IF NOT EXISTS idx_planta_pomar_quadra_estado ON plantas_pomar (quadra_id, estado);
CREATE INDEX IF NOT EXISTS idx_quadra_pomar_responsavel_usuario ON quadra_pomar_responsaveis (usuario_id);
CREATE INDEX IF NOT EXISTS idx_manejo_pomar_quadra_data ON manejos_pomar (quadra_id, realizado_em DESC);
CREATE INDEX IF NOT EXISTS idx_equipamento_pomar_ativo ON equipamentos_pomar (ativo, nome);

INSERT INTO quadras_pomar (
    id, codigo, nome, tipo, tipo_fruteira, origem_x_px, origem_y_px, colunas, linhas,
    passo_x_px, passo_y_px, largura_px, altura_px, rotacao_graus
) VALUES
    ('sala-equipamento', 'EQ', 'Sala de equipamento', 'EQUIPAMENTO', 'EQUIPAMENTO', 318, 4, 1, 1, 1, 1, 76, 64, -5),
    ('goiaba-1', 'GO1', 'Goiaba', 'FRUTEIRA', 'GOIABA', 24, 124, 15, 6, 26, 27.4, 22, 22, -3.3),
    ('goiaba-2', 'GO2', 'Goiaba (borda)', 'FRUTEIRA', 'GOIABA', 73, 89, 10, 1, 22, 1, 18, 18, -2),
    ('goiaba-3', 'GO3', 'Goiaba (topo)', 'FRUTEIRA', 'GOIABA', 157, 55, 5, 1, 20, 1, 18, 20, 0),
    ('banana', 'BA', 'Banana', 'FRUTEIRA', 'BANANA', 461, 58, 17, 4, 24.7, 22.8, 24, 21, -3),
    ('manga', 'MA', 'Manga', 'FRUTEIRA', 'MANGA', 505, 187, 16, 3, 25.8, 27, 23, 23, -3),
    ('coco', 'CO', 'Coco', 'FRUTEIRA', 'COCO', 513, 280, 16, 3, 25.8, 27, 23, 23, -3),
    ('uva', 'UV', 'Uva', 'VIDEIRA', 'UVA', 11, 317, 1, 6, 1, 21, 211, 14, 5.3),
    ('citros-caju', 'LC', 'Laranja, limao e caju', 'FRUTEIRA', 'CITROS', 240, 342, 16, 3, 15.2, 38.5, 13, 32, 6.8),
    ('graviola-pinha', 'GP', 'Graviola e pinha', 'FRUTEIRA', 'GRAVIOLA', 254, 488, 5, 4, 41.5, 15.7, 34, 13, 3),
    ('pitaya-1', 'PI1', 'Pitaya 1', 'FRUTEIRA', 'PITAYA', 520, 390, 5, 4, 26.7, 28, 23, 23, -1.5),
    ('pitaya-2', 'PI2', 'Pitaya 2', 'FRUTEIRA', 'PITAYA', 709, 356, 5, 4, 26.7, 26.5, 25, 25, -1),
    ('pitaya-3', 'PI3', 'Pitaya 3', 'FRUTEIRA', 'PITAYA', 533, 534, 5, 4, 27.5, 30, 23, 24, -1),
    ('pitaya-4', 'PI4', 'Pitaya 4', 'FRUTEIRA', 'PITAYA', 546, 667, 5, 4, 17.5, 19, 15, 15, -1)
ON CONFLICT (id) DO NOTHING;

INSERT INTO quadra_pomar_culturas (quadra_id, ordem, cultura) VALUES
    ('sala-equipamento', 0, 'Infraestrutura'),
    ('goiaba-1', 0, 'Goiaba'),
    ('goiaba-2', 0, 'Goiaba'),
    ('goiaba-3', 0, 'Goiaba'),
    ('banana', 0, 'Banana'),
    ('manga', 0, 'Manga'),
    ('coco', 0, 'Coco'),
    ('uva', 0, 'Uva'),
    ('citros-caju', 0, 'Laranja'),
    ('citros-caju', 1, 'Limao'),
    ('citros-caju', 2, 'Caju'),
    ('graviola-pinha', 0, 'Graviola'),
    ('graviola-pinha', 1, 'Pinha'),
    ('pitaya-1', 0, 'Pitaya'),
    ('pitaya-2', 0, 'Pitaya'),
    ('pitaya-3', 0, 'Pitaya'),
    ('pitaya-4', 0, 'Pitaya')
ON CONFLICT (quadra_id, ordem) DO NOTHING;

INSERT INTO equipamentos_pomar (
    id, nome, categoria, quantidade_total, quantidade_disponivel, unidade, estado, localizacao, ultima_manutencao
) VALUES
    ('00000000-0000-0000-0000-000000000601', 'Tesoura de Poda Profissional (Bypass)', 'FERRAMENTA', 18, 15, 'unidades', 'EXCELENTE', 'Armario A1 - Prateleira 2', '2026-11-10'),
    ('00000000-0000-0000-0000-000000000602', 'Serrote de Poda Dobrável', 'FERRAMENTA', 10, 8, 'unidades', 'BOM', 'Armario A1 - Prateleira 3', '2026-11-05'),
    ('00000000-0000-0000-0000-000000000603', 'Pulverizador Costal Manual (20L)', 'FERRAMENTA', 6, 5, 'unidades', 'BOM', 'Bancada B - Setor de Calda', '2026-11-02'),
    ('00000000-0000-0000-0000-000000000604', 'Caixas Plasticas Vazadas para Colheita', 'COLHEITA', 80, 64, 'caixas', 'EXCELENTE', 'Palete Sul - Setor de Carga', NULL),
    ('00000000-0000-0000-0000-000000000605', 'Escada de Aluminio em A (3 Metros)', 'FERRAMENTA', 4, 3, 'unidades', 'EXCELENTE', 'Suporte de Parede Leste', '2026-10-12'),
    ('00000000-0000-0000-0000-000000000606', 'Gotejadores Autocompensantes (Reposicao)', 'IRRIGACAO', 300, 240, 'pecas', 'EXCELENTE', 'Gaveteiro G3', NULL),
    ('00000000-0000-0000-0000-000000000607', 'Fita para Enxertia Parafilm', 'INSUMO', 25, 21, 'rolos', 'EXCELENTE', 'Armario Central - Gaveta 1', NULL),
    ('00000000-0000-0000-0000-000000000608', 'Oculos de Protecao e Luvas de Vaqueta (Kits)', 'EPI', 30, 27, 'kits', 'EXCELENTE', 'Armario de EPIs - Entrada', NULL),
    ('00000000-0000-0000-0000-000000000609', 'Adubo Foliar Micronutrientes (Frutificacao)', 'INSUMO', 40, 28, 'litros', 'BOM', 'Prateleira de Fertilizantes', NULL),
    ('00000000-0000-0000-0000-000000000610', 'Podador de Galhos Altos Telescopico', 'FERRAMENTA', 3, 1, 'unidades', 'NECESSITA_MANUTENCAO', 'Suporte de Parede Oeste', '2026-09-15')
ON CONFLICT (id) DO NOTHING;
