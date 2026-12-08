package com.gestao.uep.domain.canteiro.dto;

import com.gestao.uep.domain.canteiro.Canteiro;
import com.gestao.uep.domain.canteiro.TipoCanteiro;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

public record CanteiroDetalheDTO(
        String id,
        String codigo,
        String nome,
        TipoCanteiro tipo,
        String setor,
        PosicaoCanteiroDTO posicao,
        BigDecimal areaM2,
        boolean ativo,
        long versao,
        Instant atualizadoEm,
        List<AlunoResumoDTO> responsaveis,
        FichaCampoDTO ficha,
        boolean podeEditar
) {

    public static CanteiroDetalheDTO from(
            Canteiro canteiro,
            List<AlunoResumoDTO> responsaveis,
            FichaCampoDTO ficha,
            boolean podeEditar
    ) {
        return new CanteiroDetalheDTO(
                canteiro.getId(),
                canteiro.getCodigo(),
                canteiro.getNome(),
                canteiro.getTipo(),
                canteiro.getSetor(),
                PosicaoCanteiroDTO.from(canteiro),
                canteiro.calcularAreaM2(),
                canteiro.isAtivo(),
                canteiro.getVersao(),
                canteiro.getAtualizadoEm(),
                responsaveis,
                ficha,
                podeEditar
        );
    }
}
