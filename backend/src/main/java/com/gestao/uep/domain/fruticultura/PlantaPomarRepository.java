package com.gestao.uep.domain.fruticultura;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface PlantaPomarRepository extends JpaRepository<PlantaPomar, UUID> {

    List<PlantaPomar> findAllByQuadraIdAndEstadoNotOrderByLinhaAscColunaAsc(String quadraId, EstadoPlantaPomar estado);

    boolean existsByQuadraIdAndCodigoIgnoreCase(String quadraId, String codigo);
}
