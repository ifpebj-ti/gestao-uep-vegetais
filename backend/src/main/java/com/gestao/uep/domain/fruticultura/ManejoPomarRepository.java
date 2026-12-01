package com.gestao.uep.domain.fruticultura;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface ManejoPomarRepository extends JpaRepository<ManejoPomar, UUID> {

    List<ManejoPomar> findAllByQuadraIdOrderByRealizadoEmDesc(String quadraId);
}
