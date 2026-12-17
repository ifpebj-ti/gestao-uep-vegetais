-- Contas sinteticas para validar os perfis do Terrarium.
-- As senhas sao BCrypt; todos devem trocar a credencial no primeiro acesso.
-- Emails existentes sao preservados para nao sobrescrever contas previamente criadas.
INSERT INTO usuarios (
    id,
    nome,
    email,
    senha,
    role,
    email_verificado,
    confirmacao_novo_email_pendente,
    ativo,
    versao_sessao,
    troca_senha_obrigatoria,
    uep,
    criado_em
)
VALUES
    (
        gen_random_uuid(),
        'Aluno Homologacao',
        'aluno.homologacao@discente.ifpe.edu.br',
        '$2a$10$zUD7EH.TeoarU2J88uxHluMznsJTIBl35EcNl6VrBBMAklHUxbnnK',
        'ALUNO',
        TRUE,
        FALSE,
        TRUE,
        0,
        TRUE,
        NULL,
        CURRENT_TIMESTAMP
    ),
    (
        gen_random_uuid(),
        'Professor Olericultura',
        'professor.olericultura@belojardim.ifpe.edu.br',
        '$2a$10$dvDiUqs5khnTB6cEaNBQjex2qf4g5moeByDjlRSQ71gI9DJSmx8sC',
        'PROFESSOR',
        TRUE,
        FALSE,
        TRUE,
        0,
        TRUE,
        'olericultura',
        CURRENT_TIMESTAMP
    ),
    (
        gen_random_uuid(),
        'Professor Fruticultura',
        'professor.fruticultura@belojardim.ifpe.edu.br',
        '$2a$10$anC1nF7fw5agz0QwsshuY.11ntZQlo4hBvomQZlw50SzcLZa1x42e',
        'PROFESSOR',
        TRUE,
        FALSE,
        TRUE,
        0,
        TRUE,
        'fruticultura',
        CURRENT_TIMESTAMP
    ),
    (
        gen_random_uuid(),
        'Administrador Homologacao',
        'admin.homologacao@belojardim.ifpe.edu.br',
        '$2a$10$WZjw7QvfYutyVwgAddqCL.U1/cYhpMn1wTL4xWXM6gtaZGSJJaQtW',
        'ADMIN',
        TRUE,
        FALSE,
        TRUE,
        0,
        TRUE,
        NULL,
        CURRENT_TIMESTAMP
    )
ON CONFLICT (email) DO NOTHING;
