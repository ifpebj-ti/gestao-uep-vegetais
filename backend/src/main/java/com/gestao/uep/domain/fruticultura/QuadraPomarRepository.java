package com.gestao.uep.domain.fruticultura;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface QuadraPomarRepository extends JpaRepository<QuadraPomar, String> {

    List<QuadraPomar> findAllByAtivoTrueOrderByCodigoAsc();

    @Query("select distinct q from QuadraPomar q left join fetch q.culturas "
            + "where q.ativo = true order by q.codigo asc")
    List<QuadraPomar> findAllAtivasComCulturas();

    @Query("select distinct q from QuadraPomar q left join fetch q.culturas "
            + "where q.ativo = true and q.id in :ids order by q.codigo asc")
    List<QuadraPomar> findAllAtivasComCulturasByIdIn(@Param("ids") List<String> ids);

    @Query("select q from QuadraPomar q left join fetch q.culturas "
            + "where q.id = :id and q.ativo = true")
    Optional<QuadraPomar> findAtivaComCulturasById(@Param("id") String id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select q from QuadraPomar q where q.id = :id and q.ativo = true")
    Optional<QuadraPomar> findAtivaByIdForUpdate(@Param("id") String id);

    boolean existsByCodigoIgnoreCaseAndAtivoTrue(String codigo);

    boolean existsByCodigoIgnoreCaseAndAtivoTrueAndIdNot(String codigo, String id);
}
