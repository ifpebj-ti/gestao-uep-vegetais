CREATE TABLE tarefas_aluno (
    id UUID PRIMARY KEY,
    canteiro_id VARCHAR(64) NOT NULL REFERENCES canteiros(id) ON DELETE CASCADE,
    turma_id UUID REFERENCES turmas(id) ON DELETE SET NULL,
    aluno_id UUID NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    titulo VARCHAR(160) NOT NULL,
    descricao TEXT,
    tipo VARCHAR(24) NOT NULL,
    data_limite VARCHAR(20),
    concluida BOOLEAN NOT NULL DEFAULT FALSE,
    concluida_em TIMESTAMPTZ,
    visto_professor BOOLEAN NOT NULL DEFAULT FALSE,
    visto_por_id UUID REFERENCES usuarios(id) ON DELETE SET NULL,
    visto_por_nome VARCHAR(255),
    criada_em TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT ck_tarefas_aluno_tipo CHECK (
        tipo IN ('preparo', 'semeadura', 'irrigacao', 'tratos', 'adubacao', 'colheita', 'outro')
    )
);

CREATE INDEX idx_tarefas_aluno_canteiro ON tarefas_aluno (canteiro_id, criada_em DESC);
CREATE INDEX idx_tarefas_aluno_aluno ON tarefas_aluno (aluno_id, criada_em DESC);
