CREATE TABLE eventos_auditoria (
    id UUID PRIMARY KEY,
    ocorrido_em TIMESTAMPTZ NOT NULL,
    request_id VARCHAR(36) NOT NULL,
    ator_id UUID,
    ator_papel VARCHAR(255) NOT NULL,
    acao VARCHAR(255) NOT NULL,
    tipo_recurso VARCHAR(255) NOT NULL,
    recurso_id VARCHAR(255) NOT NULL,
    resultado VARCHAR(255) NOT NULL,
    antes JSONB,
    depois JSONB
);

CREATE INDEX idx_eventos_auditoria_ocorrido_em ON eventos_auditoria (ocorrido_em);
CREATE INDEX idx_eventos_auditoria_request_id ON eventos_auditoria (request_id);
CREATE INDEX idx_eventos_auditoria_ator ON eventos_auditoria (ator_id);
CREATE INDEX idx_eventos_auditoria_acao ON eventos_auditoria (acao);
CREATE INDEX idx_eventos_auditoria_recurso ON eventos_auditoria (tipo_recurso, recurso_id);
