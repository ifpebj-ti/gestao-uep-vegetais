package com.gestao.uep.domain.canteiro.dto;

import com.gestao.uep.domain.canteiro.TipoFormatoTerreno;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

public record AtualizarTerrenoUepDTO(
        @NotBlank(message = "O nome da area e obrigatorio")
        @Size(max = 160, message = "O nome da area deve ter no maximo 160 caracteres")
        String nomeArea,
        @NotNull(message = "A largura do terreno e obrigatoria")
        @DecimalMin(value = "10.00", message = "A largura do terreno deve estar entre 10.00 m e 200.00 m")
        @DecimalMax(value = "200.00", message = "A largura do terreno deve estar entre 10.00 m e 200.00 m")
        BigDecimal largura,
        @NotNull(message = "O comprimento do terreno e obrigatorio")
        @DecimalMin(value = "10.00", message = "O comprimento do terreno deve estar entre 10.00 m e 300.00 m")
        @DecimalMax(value = "300.00", message = "O comprimento do terreno deve estar entre 10.00 m e 300.00 m")
        BigDecimal comprimento,
        @DecimalMin(value = "0.10", message = "O espacamento da grade deve estar entre 0.10 m e 5.00 m")
        @DecimalMax(value = "5.00", message = "O espacamento da grade deve estar entre 0.10 m e 5.00 m")
        BigDecimal espacamentoGrade,
        TipoFormatoTerreno tipoFormato,
        @NotNull(message = "A versao do terreno e obrigatoria para controle de concorrencia")
        @Min(value = 0, message = "A versao informada e invalida")
        Long versao
) {
}
