package com.gestao.uep.domain.cultivo.dto;

import com.gestao.uep.domain.cultivo.ModeloCultivo;
import com.gestao.uep.domain.cultivo.UnidadeProducao;

import java.math.BigDecimal;
import java.util.UUID;

public record ModeloCultivoDTO(
        UUID id,
        String uep,
        String cultura,
        String variedade,
        String categoria,
        Integer cicloDias,
        BigDecimal espacamentoLinhasM,
        BigDecimal espacamentoPlantasM,
        BigDecimal produtividadeKgPorPlanta,
        BigDecimal pesoMedioKgPorUnidade,
        BigDecimal pesoMedioKgPorPlanta,
        UnidadeProducao unidadeProducao,
        BigDecimal fatorAproveitamento,
        boolean ativo,
        Long versao
) {

    public static ModeloCultivoDTO from(ModeloCultivo modelo) {
        return new ModeloCultivoDTO(
                modelo.getId(),
                modelo.getUep(),
                modelo.getCultura(),
                modelo.getVariedade(),
                modelo.getCategoria(),
                modelo.getCicloDias(),
                modelo.getEspacamentoLinhasM(),
                modelo.getEspacamentoPlantasM(),
                modelo.getProdutividadeKgPorPlanta(),
                modelo.getPesoMedioKgPorUnidade(),
                modelo.getPesoMedioKgPorPlanta(),
                modelo.getUnidadeProducao(),
                modelo.getFatorAproveitamento(),
                modelo.isAtivo(),
                modelo.getVersao()
        );
    }
}
