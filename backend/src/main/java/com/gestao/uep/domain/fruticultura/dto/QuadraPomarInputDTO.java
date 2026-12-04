package com.gestao.uep.domain.fruticultura.dto;

import com.gestao.uep.domain.fruticultura.TipoFruteira;
import com.gestao.uep.domain.fruticultura.TipoQuadraPomar;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.util.List;

public record QuadraPomarInputDTO(
        @NotBlank @Size(max = 32) String codigo,
        @NotBlank @Size(max = 120) String nome,
        @NotNull TipoQuadraPomar tipo,
        @NotNull TipoFruteira tipoFruteira,
        @NotEmpty @Size(max = 20) List<@NotBlank @Size(max = 80) String> culturas,
        @NotNull @Min(0) Integer origemXPx,
        @NotNull @Min(0) Integer origemYPx,
        @NotNull @Min(1) @Max(200) Integer colunas,
        @NotNull @Min(1) @Max(200) Integer linhas,
        @NotNull @DecimalMin("0") @DecimalMax("9999999.999") BigDecimal passoXPx,
        @NotNull @DecimalMin("0") @DecimalMax("9999999.999") BigDecimal passoYPx,
        @NotNull @DecimalMin("0.01") @DecimalMax("9999999.999") BigDecimal larguraPx,
        @NotNull @DecimalMin("0.01") @DecimalMax("9999999.999") BigDecimal alturaPx,
        @NotNull @DecimalMin("-360") @DecimalMax("360") BigDecimal rotacaoGraus,
        Long versao
) {
}
