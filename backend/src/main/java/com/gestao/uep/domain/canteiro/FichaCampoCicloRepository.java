package com.gestao.uep.domain.canteiro;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface FichaCampoCicloRepository extends JpaRepository<FichaCampoCiclo, UUID> {

    List<FichaCampoCiclo> findAllByCanteiroIdOrderByCicloProducaoDesc(String canteiroId);
}
