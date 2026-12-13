package com.gestao.uep.domain.canteiro.dto;

import com.gestao.uep.domain.canteiro.Canteiro;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;

public record PosicaoCanteiroDTO(
        @NotNull(message = "A coordenada X e obrigatoria")
        BigDecimal x,
        @NotNull(message = "A coordenada Z e obrigatoria")
        BigDecimal z,
        @NotNull(message = "A largura e obrigatoria")
        @DecimalMin(value = "0.50", message = "A largura deve estar entre 0.50 m e 50.00 m")
        @DecimalMax(value = "50.00", message = "A largura deve estar entre 0.50 m e 50.00 m")
        BigDecimal largura,
        @NotNull(message = "O comprimento e obrigatorio")
        @DecimalMin(value = "0.50", message = "O comprimento deve estar entre 0.50 m e 100.00 m")
        @DecimalMax(value = "100.00", message = "O comprimento deve estar entre 0.50 m e 100.00 m")
        BigDecimal comprimento,
        @DecimalMin(value = "-6.2832", message = "A rotacao deve estar entre -6.2832 e 6.2832 radianos")
        @DecimalMax(value = "6.2832", message = "A rotacao deve estar entre -6.2832 e 6.2832 radianos")
        BigDecimal rotacao
) {

    public static PosicaoCanteiroDTO from(Canteiro canteiro) {
        return new PosicaoCanteiroDTO(
                canteiro.getPosX(),
                canteiro.getPosZ(),
                canteiro.getLarguraM(),
                canteiro.getComprimentoM(),
                canteiro.getRotacaoRad()
        );
    }
}
