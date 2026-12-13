ALTER TABLE usuarios
    ADD COLUMN mfa_secret_encrypted TEXT,
    ADD COLUMN mfa_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN mfa_last_totp_step BIGINT;

CREATE TABLE usuario_mfa_codigos_recuperacao (
    id UUID PRIMARY KEY,
    usuario_id UUID NOT NULL REFERENCES usuarios (id) ON DELETE CASCADE,
    codigo_hash VARCHAR(100) NOT NULL,
    criado_em TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    usado_em TIMESTAMPTZ,
    CONSTRAINT uk_usuario_mfa_codigo_hash UNIQUE (codigo_hash)
);

CREATE INDEX idx_usuario_mfa_codigos_usuario ON usuario_mfa_codigos_recuperacao (usuario_id);

CREATE TABLE usuario_mfa_desafios_login (
    id UUID PRIMARY KEY,
    usuario_id UUID NOT NULL REFERENCES usuarios (id) ON DELETE CASCADE,
    desafio_hash VARCHAR(64) NOT NULL,
    criado_em TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expira_em TIMESTAMPTZ NOT NULL,
    tentativas SMALLINT NOT NULL DEFAULT 0,
    consumido_em TIMESTAMPTZ,
    CONSTRAINT uk_usuario_mfa_desafio_hash UNIQUE (desafio_hash),
    CONSTRAINT ck_usuario_mfa_desafio_tentativas CHECK (tentativas BETWEEN 0 AND 5)
);

CREATE INDEX idx_usuario_mfa_desafio_usuario_expira
    ON usuario_mfa_desafios_login (usuario_id, expira_em);
