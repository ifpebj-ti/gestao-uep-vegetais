package com.gestao.uep.domain.fruticultura.dto;

import com.gestao.uep.domain.fruticultura.SituacaoManejoPomar;
import com.gestao.uep.domain.fruticultura.TipoManejoPomar;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.UUID;

public record ManejoPomarInputDTO(
        UUID plantaId,
        @NotNull TipoManejoPomar tipo,
        @NotBlank @Size(max = 2000) String descricao,
        @NotNull Instant realizadoEm,
        @NotNull SituacaoManejoPomar situacao
) {
}
