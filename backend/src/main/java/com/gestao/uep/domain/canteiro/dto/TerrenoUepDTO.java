package com.gestao.uep.domain.canteiro.dto;

import com.gestao.uep.domain.canteiro.TerrenoUep;
import com.gestao.uep.domain.canteiro.TipoFormatoTerreno;

import java.math.BigDecimal;
import java.time.Instant;

public record TerrenoUepDTO(
        String uep,
        String nomeArea,
        BigDecimal largura,
        BigDecimal comprimento,
        BigDecimal origemX,
        BigDecimal origemZ,
        BigDecimal espacamentoGrade,
        TipoFormatoTerreno tipoFormato,
        BigDecimal areaTotalM2,
        long versao,
        Instant atualizadoEm
) {

    public static TerrenoUepDTO from(TerrenoUep terreno) {
        return new TerrenoUepDTO(
                terreno.getUep(),
                terreno.getNomeArea(),
                terreno.getLarguraM(),
                terreno.getComprimentoM(),
                terreno.getOrigemX(),
                terreno.getOrigemZ(),
                terreno.getEspacamentoGradeM(),
                terreno.getTipoFormato(),
                terreno.calcularAreaTotalM2(),
                terreno.getVersao(),
                terreno.getAtualizadoEm()
        );
    }
}
