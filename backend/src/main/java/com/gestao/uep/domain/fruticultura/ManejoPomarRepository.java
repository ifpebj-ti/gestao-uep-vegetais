package com.gestao.uep.domain.fruticultura;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.UUID;

public interface ManejoPomarRepository extends JpaRepository<ManejoPomar, UUID> {

    List<ManejoPomar> findAllByQuadraIdOrderByRealizadoEmDesc(String quadraId);

    @Query("select m from ManejoPomar m join fetch m.responsavel left join fetch m.planta "
            + "where m.quadra.id = :quadraId order by m.realizadoEm desc")
    List<ManejoPomar> findAllByQuadraIdWithResponsavelOrderByRealizadoEmDesc(@Param("quadraId") String quadraId);
}
