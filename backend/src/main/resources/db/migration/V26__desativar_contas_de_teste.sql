-- V14 é uma migration histórica já aplicada em alguns ambientes e não deve ser editada.
-- Invalida as contas de demonstração que ela criou, preservando dados e vínculos associados.
UPDATE usuarios
SET ativo = FALSE,
    versao_sessao = versao_sessao + 1
WHERE lower(email) IN (
    'alunoteste@discente.ifpe.edu.br',
    'professorteste+novo@belojardim.ifpe.edu.br',
    'admteste@belojardim.ifpe.edu.br'
);
