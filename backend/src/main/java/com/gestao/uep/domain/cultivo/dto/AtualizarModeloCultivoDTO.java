package com.gestao.uep.domain.cultivo.dto;

import com.gestao.uep.domain.cultivo.UnidadeProducao;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

public record AtualizarModeloCultivoDTO(
        @NotBlank @Size(max = 120) String cultura,
        @Size(max = 120) String variedade,
        @Size(max = 80) String categoria,
        @NotNull @Min(1) @Max(730) Integer cicloDias,
        @NotNull @DecimalMin("0.0001") @DecimalMax("100.0000") BigDecimal espacamentoLinhasM,
        @NotNull @DecimalMin("0.0001") @DecimalMax("100.0000") BigDecimal espacamentoPlantasM,
        @DecimalMin("0.0001") @DecimalMax("1000.0000") BigDecimal produtividadeKgPorPlanta,
        @DecimalMin("0.0001") @DecimalMax("1000.0000") BigDecimal pesoMedioKgPorUnidade,
        @NotNull @DecimalMin("0.0001") @DecimalMax("1000.0000") BigDecimal pesoMedioKgPorPlanta,
        @NotNull UnidadeProducao unidadeProducao,
        @NotNull @DecimalMin("0.0001") @DecimalMax("1.0000") BigDecimal fatorAproveitamento,
        Boolean ativo,
        @Pattern(regexp = "olericultura|fruticultura") String uep,
        Long versao
) {
}
