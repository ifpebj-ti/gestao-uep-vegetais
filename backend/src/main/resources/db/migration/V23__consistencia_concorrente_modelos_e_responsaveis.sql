DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM modelos_cultivo
        GROUP BY uep,
            lower(btrim(cultura, ' ' || chr(9) || chr(10) || chr(11) || chr(12) || chr(13))),
            lower(coalesce(btrim(variedade, ' ' || chr(9) || chr(10) || chr(11) || chr(12) || chr(13)), ''))
        HAVING count(*) > 1
    ) THEN
        RAISE EXCEPTION 'Modelos de cultivo duplicados: consolide registros por UEP, cultura e variedade antes de aplicar V23';
    END IF;
END $$;

CREATE UNIQUE INDEX uk_modelos_cultivo_identidade
    ON modelos_cultivo (
        uep,
        lower(btrim(cultura, ' ' || chr(9) || chr(10) || chr(11) || chr(12) || chr(13))),
        lower(coalesce(btrim(variedade, ' ' || chr(9) || chr(10) || chr(11) || chr(12) || chr(13)), ''))
    );

ALTER TABLE modelos_cultivo
    ADD COLUMN versao BIGINT NOT NULL DEFAULT 0;

ALTER TABLE canteiros
    ADD COLUMN responsaveis_versao BIGINT NOT NULL DEFAULT 0;
