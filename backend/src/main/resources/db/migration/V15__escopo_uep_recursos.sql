ALTER TABLE canteiros
    ADD COLUMN IF NOT EXISTS uep VARCHAR(12);

UPDATE canteiros
SET uep = 'olericultura'
WHERE uep IS NULL;

ALTER TABLE canteiros
    ALTER COLUMN uep SET NOT NULL;

ALTER TABLE canteiros
    ADD CONSTRAINT ck_canteiros_uep
        CHECK (uep IN ('olericultura', 'fruticultura'));

CREATE INDEX IF NOT EXISTS idx_canteiros_uep
    ON canteiros (uep);

ALTER TABLE modelos_cultivo
    ADD COLUMN IF NOT EXISTS uep VARCHAR(12);

UPDATE modelos_cultivo
SET uep = 'olericultura'
WHERE uep IS NULL;

ALTER TABLE modelos_cultivo
    ALTER COLUMN uep SET NOT NULL;

ALTER TABLE modelos_cultivo
    ADD CONSTRAINT ck_modelos_cultivo_uep
        CHECK (uep IN ('olericultura', 'fruticultura'));

CREATE INDEX IF NOT EXISTS idx_modelos_cultivo_uep
    ON modelos_cultivo (uep);
