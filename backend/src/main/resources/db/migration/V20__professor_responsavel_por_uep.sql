-- Migration aditiva V20: designacao de exatamente um professor responsavel por UEP.
-- Garante:
--   1. Integridade referencial com usuarios (FK professor_id -> usuarios.id)
--   2. Unicidade por UEP (PK uep: no maximo um responsavel por UEP)
--   3. Unicidade por professor (UNIQUE professor_id: mesmo professor nao pode ser responsavel por duas UEPs)

CREATE TABLE IF NOT EXISTS uep_responsaveis (
    uep VARCHAR(12) NOT NULL PRIMARY KEY,
    professor_id UUID NOT NULL,
    designado_em TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    atualizado_em TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT ck_uep_responsaveis_uep CHECK (uep IN ('olericultura', 'fruticultura')),
    CONSTRAINT uk_uep_responsaveis_professor UNIQUE (professor_id),
    CONSTRAINT fk_uep_responsaveis_professor FOREIGN KEY (professor_id) REFERENCES usuarios (id)
);

-- Backfill conservador: para cada UEP ainda sem responsavel, vincula automaticamente
-- somente quando houver exatamente um professor ativo e verificado associado a essa UEP.
INSERT INTO uep_responsaveis (uep, professor_id)
SELECT u.uep, MIN(u.id::text)::uuid
FROM usuarios u
WHERE u.role = 'PROFESSOR'
  AND u.ativo = TRUE
  AND u.email_verificado = TRUE
  AND u.uep IN ('olericultura', 'fruticultura')
GROUP BY u.uep
HAVING COUNT(*) = 1
ON CONFLICT DO NOTHING;
