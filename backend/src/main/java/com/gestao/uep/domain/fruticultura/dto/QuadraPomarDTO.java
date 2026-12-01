package com.gestao.uep.domain.fruticultura.dto;

import com.gestao.uep.domain.canteiro.dto.AlunoResumoDTO;
import com.gestao.uep.domain.fruticultura.QuadraPomar;
import com.gestao.uep.domain.fruticultura.TipoFruteira;
import com.gestao.uep.domain.fruticultura.TipoQuadraPomar;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

public record QuadraPomarDTO(
        String id,
        String codigo,
        String nome,
        String uep,
        TipoQuadraPomar tipo,
        TipoFruteira tipoFruteira,
        List<String> culturas,
        Integer origemXPx,
        Integer origemYPx,
        Integer colunas,
        Integer linhas,
        BigDecimal passoXPx,
        BigDecimal passoYPx,
        BigDecimal larguraPx,
        BigDecimal alturaPx,
        BigDecimal rotacaoGraus,
        boolean ativo,
        long versao,
        Instant criadoEm,
        Instant atualizadoEm,
        List<PlantaPomarDTO> plantas,
        List<AlunoResumoDTO> responsaveis,
        boolean podeEditar
) {

    public static QuadraPomarDTO from(
            QuadraPomar quadra,
            List<PlantaPomarDTO> plantas,
            List<AlunoResumoDTO> responsaveis,
            boolean podeEditar
    ) {
        return new QuadraPomarDTO(
                quadra.getId(),
                quadra.getCodigo(),
                quadra.getNome(),
                quadra.getUep(),
                quadra.getTipo(),
                quadra.getTipoFruteira(),
                List.copyOf(quadra.getCulturas()),
                quadra.getOrigemXPx(),
                quadra.getOrigemYPx(),
                quadra.getColunas(),
                quadra.getLinhas(),
                quadra.getPassoXPx(),
                quadra.getPassoYPx(),
                quadra.getLarguraPx(),
                quadra.getAlturaPx(),
                quadra.getRotacaoGraus(),
                quadra.isAtivo(),
                quadra.getVersao(),
                quadra.getCriadoEm(),
                quadra.getAtualizadoEm(),
                List.copyOf(plantas),
                List.copyOf(responsaveis),
                podeEditar
        );
    }
}
