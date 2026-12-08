package com.gestao.uep.domain.canteiro.dto;

import com.gestao.uep.domain.canteiro.TipoCanteiro;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record CriarCanteiroDTO(
        @NotBlank(message = "O codigo do canteiro e obrigatorio")
        @Size(max = 32, message = "O codigo do canteiro deve ter no maximo 32 caracteres")
        String codigo,
        @NotBlank(message = "O nome do canteiro e obrigatorio")
        @Size(max = 255, message = "O nome do canteiro deve ter no maximo 255 caracteres")
        String nome,
        @NotNull(message = "O tipo do canteiro e obrigatorio")
        TipoCanteiro tipo,
        @Size(max = 120, message = "O setor deve ter no maximo 120 caracteres")
        String setor,
        @NotNull(message = "A posicao e dimensoes do canteiro sao obrigatorias")
        @Valid
        PosicaoCanteiroDTO posicao
) {
}
