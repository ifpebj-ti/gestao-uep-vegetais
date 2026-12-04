CREATE TABLE turmas (
    id UUID PRIMARY KEY,
    codigo VARCHAR(8) NOT NULL,
    nome VARCHAR(120) NOT NULL,
    professor_id UUID NOT NULL REFERENCES usuarios(id),
    uep VARCHAR(12) NOT NULL,
    ano_semestre VARCHAR(20) NOT NULL,
    criada_em TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uk_turmas_codigo UNIQUE (codigo),
    CONSTRAINT ck_turmas_uep CHECK (uep IN ('olericultura', 'fruticultura'))
);

CREATE INDEX idx_turmas_professor_uep ON turmas (professor_id, uep);

CREATE TABLE turma_alunos (
    turma_id UUID NOT NULL REFERENCES turmas(id) ON DELETE CASCADE,
    aluno_id UUID NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    entrou_em TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_turma_alunos PRIMARY KEY (turma_id, aluno_id)
);

CREATE INDEX idx_turma_alunos_aluno ON turma_alunos (aluno_id);
