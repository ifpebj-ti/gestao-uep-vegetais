-- Migration V21: remove a tabela de designacao unica de professor responsavel por UEP.
-- A autorizacao docente passa a considerar qualquer professor ativo vinculado a respectiva UEP.

DROP TABLE IF EXISTS uep_responsaveis;
