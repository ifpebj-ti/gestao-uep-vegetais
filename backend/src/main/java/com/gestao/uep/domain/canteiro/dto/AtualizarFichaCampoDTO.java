package com.gestao.uep.domain.canteiro.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

import java.math.BigDecimal;
import java.util.UUID;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Size;

@JsonIgnoreProperties(ignoreUnknown = false)
public record AtualizarFichaCampoDTO(
        @Size(max = 120) String grupo,
        @Size(max = 180) String turma,
        @Size(max = 32) String canteiroCodigo,
        @Size(max = 120) String cultura,
        @Size(max = 10) String dataPlantio,
        @Size(max = 120) String espacamento,
        @Size(max = 120) String plantasPorCanteiro,
        @JsonProperty(access = JsonProperty.Access.READ_ONLY) String previsaoColheita,
        @Size(max = 4000) String adubacao,
        @Size(max = 4000) String controlePragas,
        @Size(max = 4000) String limpaCapina,
        @Size(max = 4000) String obs,
        UUID modeloCultivoId,
        @DecimalMin(value = "0.01") @DecimalMax(value = "100000.00") BigDecimal areaCanteiroM2,
        @JsonProperty(access = JsonProperty.Access.READ_ONLY)
        @DecimalMin(value = "0.00") @DecimalMax(value = "100000000.00") BigDecimal plantasPorCanteiroValor
) {
    public boolean estaVazio() {
        return grupo == null
                && turma == null
                && canteiroCodigo == null
                && cultura == null
                && dataPlantio == null
                && espacamento == null
                && plantasPorCanteiro == null
                && previsaoColheita == null
                && adubacao == null
                && controlePragas == null
                && limpaCapina == null
                && obs == null
                && modeloCultivoId == null
                && areaCanteiroM2 == null
                && plantasPorCanteiroValor == null;
    }
}
