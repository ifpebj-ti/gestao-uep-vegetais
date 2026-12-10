package com.gestao.uep.domain.canteiro.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

import java.math.BigDecimal;
import java.util.UUID;

@JsonIgnoreProperties(ignoreUnknown = false)
public record AtualizarFichaCampoDTO(
        String grupo,
        String turma,
        String canteiroCodigo,
        String cultura,
        String dataPlantio,
        String espacamento,
        String plantasPorCanteiro,
        String previsaoColheita,
        String adubacao,
        String controlePragas,
        String limpaCapina,
        String obs,
        UUID modeloCultivoId,
        BigDecimal areaCanteiroM2,
        BigDecimal plantasPorCanteiroValor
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
