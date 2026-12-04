package com.gestao.uep.domain.fruticultura.dto;

import com.gestao.uep.domain.fruticultura.EstadoPlantaPomar;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record PlantaPomarInputDTO(
        @NotBlank @Size(max = 32) String codigo,
        @NotBlank @Size(max = 120) String cultura,
        @NotNull @Min(0) Integer coluna,
        @NotNull @Min(0) Integer linha,
        @NotNull EstadoPlantaPomar estado,
        Long versao
) {
}
