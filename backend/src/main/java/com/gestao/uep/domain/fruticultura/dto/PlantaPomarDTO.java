package com.gestao.uep.domain.fruticultura.dto;

import com.gestao.uep.domain.fruticultura.EstadoPlantaPomar;
import com.gestao.uep.domain.fruticultura.PlantaPomar;

import java.time.Instant;
import java.util.UUID;

public record PlantaPomarDTO(
        UUID id,
        String quadraId,
        String codigo,
        String cultura,
        Integer coluna,
        Integer linha,
        EstadoPlantaPomar estado,
        long versao,
        Instant criadoEm,
        Instant atualizadoEm
) {

    public static PlantaPomarDTO from(PlantaPomar planta) {
        return new PlantaPomarDTO(
                planta.getId(),
                planta.getQuadra().getId(),
                planta.getCodigo(),
                planta.getCultura(),
                planta.getColuna(),
                planta.getLinha(),
                planta.getEstado(),
                planta.getVersao(),
                planta.getCriadoEm(),
                planta.getAtualizadoEm()
        );
    }
}
