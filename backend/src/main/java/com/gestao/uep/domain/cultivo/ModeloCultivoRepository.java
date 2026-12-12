package com.gestao.uep.domain.cultivo;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Collection;
import java.util.UUID;
import java.util.Optional;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ModeloCultivoRepository extends JpaRepository<ModeloCultivo, UUID> {

    List<ModeloCultivo> findAllByAtivoTrueOrderByCulturaAscVariedadeAsc();

    List<ModeloCultivo> findAllByUepInAndAtivoTrueOrderByCulturaAscVariedadeAsc(Collection<String> ueps);

    @Query(value = """
            SELECT * FROM modelos_cultivo
            WHERE uep = :uep
              AND lower(btrim(cultura, ' ' || chr(9) || chr(10) || chr(11) || chr(12) || chr(13)))
                    = lower(btrim(:cultura, ' ' || chr(9) || chr(10) || chr(11) || chr(12) || chr(13)))
              AND lower(coalesce(btrim(variedade, ' ' || chr(9) || chr(10) || chr(11) || chr(12) || chr(13)), ''))
                    = lower(coalesce(btrim(:variedade, ' ' || chr(9) || chr(10) || chr(11) || chr(12) || chr(13)), ''))
            """, nativeQuery = true)
    Optional<ModeloCultivo> findByIdentidade(
            @Param("uep") String uep,
            @Param("cultura") String cultura,
            @Param("variedade") String variedade
    );

    @Query(value = """
            WITH lock AS MATERIALIZED (
                SELECT pg_advisory_xact_lock(hashtext(
                    :uep || chr(31)
                    || lower(btrim(:cultura, ' ' || chr(9) || chr(10) || chr(11) || chr(12) || chr(13)))
                    || chr(31) || lower(coalesce(
                        btrim(:variedade, ' ' || chr(9) || chr(10) || chr(11) || chr(12) || chr(13)), ''))
                ))
            )
            SELECT 1 FROM lock
            """, nativeQuery = true)
    Integer bloquearCriacaoPorIdentidade(
            @Param("uep") String uep,
            @Param("cultura") String cultura,
            @Param("variedade") String variedade
    );
}
