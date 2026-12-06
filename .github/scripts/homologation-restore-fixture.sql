-- Dados descartáveis usados para comprovar backup/restauração de relações reais.
-- Valores de entrada são literais citados pelo psql e o marcador é um run_id numérico.

INSERT INTO usuarios (
    id, nome, email, senha, role, email_verificado,
    confirmacao_novo_email_pendente, ativo, versao_sessao, uep, criado_em
)
VALUES (
    md5('restore-fixture-aluno-frut-' || :'run_id')::uuid,
    'Aluno Fruticultura fixture inativo',
    'restore-frut-' || :'run_id' || '@discente.ifpe.edu.br',
    '!fixture-account-disabled!',
    'ALUNO', FALSE, FALSE, FALSE, 0, NULL, CURRENT_TIMESTAMP
);

INSERT INTO canteiros (id, codigo, nome, uep)
VALUES (
    'homologation-restore-ol-' || :'run_id',
    'HRO' || :'run_id',
    'Fixture de restore Olericultura',
    'olericultura'
);

INSERT INTO fichas_campo (
    id, canteiro_id, grupo, canteiro_codigo, cultura, status_entrega, updated_by
)
SELECT
    md5('restore-fixture-ficha-' || :'run_id')::uuid,
    c.id,
    'Grupo fixture restore',
    c.codigo,
    'Alface fixture restore',
    'entregue',
    u.id
FROM canteiros c
JOIN usuarios u ON u.email = :'olericultura_email' AND u.role = 'PROFESSOR'
WHERE c.id = 'homologation-restore-ol-' || :'run_id';

INSERT INTO canteiro_responsaveis (id, canteiro_id, usuario_id, ordem)
SELECT
    md5('restore-fixture-canteiro-aluno-' || :'run_id')::uuid,
    c.id,
    u.id,
    1
FROM canteiros c
JOIN usuarios u ON u.email = :'aluno_email' AND u.role = 'ALUNO'
WHERE c.id = 'homologation-restore-ol-' || :'run_id';

INSERT INTO quadras_pomar (
    id, codigo, nome, uep, tipo, tipo_fruteira, origem_x_px, origem_y_px,
    colunas, linhas, passo_x_px, passo_y_px, largura_px, altura_px, rotacao_graus,
    ativo, versao, atualizado_por
)
SELECT
    'homologation-restore-fr-' || :'run_id',
    'HRF' || :'run_id',
    'Fixture de restore Fruticultura',
    'fruticultura', 'FRUTEIRA', 'BANANA', 0, 0, 2, 2, 1, 1, 1, 1, 0,
    TRUE, 0, u.id
FROM usuarios u
WHERE u.email = :'fruticultura_email' AND u.role = 'PROFESSOR';

INSERT INTO quadra_pomar_culturas (quadra_id, ordem, cultura)
VALUES ('homologation-restore-fr-' || :'run_id', 0, 'Banana fixture restore');

INSERT INTO quadra_pomar_responsaveis (id, quadra_id, usuario_id)
VALUES (
    md5('restore-fixture-quadra-aluno-' || :'run_id')::uuid,
    'homologation-restore-fr-' || :'run_id',
    md5('restore-fixture-aluno-frut-' || :'run_id')::uuid
);

INSERT INTO plantas_pomar (id, quadra_id, codigo, cultura, coluna, linha, estado)
VALUES (
    md5('restore-fixture-planta-' || :'run_id')::uuid,
    'homologation-restore-fr-' || :'run_id',
    'P' || :'run_id', 'Banana fixture restore', 0, 0, 'ATIVA'
);

INSERT INTO manejos_pomar (
    id, quadra_id, planta_id, tipo, descricao, realizado_em, situacao, responsavel_id
)
SELECT
    md5('restore-fixture-manejo-' || :'run_id')::uuid,
    'homologation-restore-fr-' || :'run_id',
    p.id,
    'PODA',
    'Manejo fixture para validação de restore',
    CURRENT_TIMESTAMP,
    'CONCLUIDO',
    u.id
FROM plantas_pomar p
JOIN usuarios u ON u.email = :'fruticultura_email' AND u.role = 'PROFESSOR'
WHERE p.id = md5('restore-fixture-planta-' || :'run_id')::uuid;

INSERT INTO turmas (id, codigo, nome, professor_id, uep, ano_semestre)
SELECT
    md5('restore-fixture-turma-ol-' || :'run_id')::uuid,
    'O' || upper(substr(md5('restore-fixture-codigo-ol-' || :'run_id'), 1, 7)),
    'Turma fixture Olericultura',
    p.id,
    'olericultura',
    '2026.2'
FROM usuarios p
WHERE p.email = :'olericultura_email' AND p.role = 'PROFESSOR';

INSERT INTO turma_alunos (turma_id, aluno_id)
SELECT t.id, u.id
FROM turmas t
JOIN usuarios u ON u.email = :'aluno_email' AND u.role = 'ALUNO'
WHERE t.id = md5('restore-fixture-turma-ol-' || :'run_id')::uuid;

INSERT INTO turmas (id, codigo, nome, professor_id, uep, ano_semestre)
SELECT
    md5('restore-fixture-turma-fr-' || :'run_id')::uuid,
    'F' || upper(substr(md5('restore-fixture-codigo-fr-' || :'run_id'), 1, 7)),
    'Turma fixture Fruticultura',
    p.id,
    'fruticultura',
    '2026.2'
FROM usuarios p
WHERE p.email = :'fruticultura_email' AND p.role = 'PROFESSOR';

INSERT INTO turma_alunos (turma_id, aluno_id)
SELECT t.id, u.id
FROM turmas t
JOIN usuarios u ON u.email = 'restore-frut-' || :'run_id' || '@discente.ifpe.edu.br'
  AND u.role = 'ALUNO'
WHERE t.id = md5('restore-fixture-turma-fr-' || :'run_id')::uuid;

-- Fail rather than backing up an empty or partially-created fixture.
SELECT CASE WHEN
    (SELECT count(*) FROM fichas_campo WHERE canteiro_id = 'homologation-restore-ol-' || :'run_id') = 1
    AND (SELECT count(*) FROM canteiro_responsaveis WHERE canteiro_id = 'homologation-restore-ol-' || :'run_id') = 1
    AND (SELECT count(*) FROM quadras_pomar WHERE id = 'homologation-restore-fr-' || :'run_id') = 1
    AND (SELECT count(*) FROM quadra_pomar_culturas WHERE quadra_id = 'homologation-restore-fr-' || :'run_id') = 1
    AND (SELECT count(*) FROM quadra_pomar_responsaveis WHERE quadra_id = 'homologation-restore-fr-' || :'run_id') = 1
    AND (SELECT count(*) FROM plantas_pomar WHERE id = md5('restore-fixture-planta-' || :'run_id')::uuid) = 1
    AND (SELECT count(*) FROM manejos_pomar WHERE id = md5('restore-fixture-manejo-' || :'run_id')::uuid) = 1
    AND (SELECT count(*) FROM turma_alunos ta JOIN turmas t ON t.id = ta.turma_id
         WHERE t.id IN (md5('restore-fixture-turma-ol-' || :'run_id')::uuid,
                        md5('restore-fixture-turma-fr-' || :'run_id')::uuid)) = 2
    THEN 1 ELSE 0 END AS restore_fixture_complete;
