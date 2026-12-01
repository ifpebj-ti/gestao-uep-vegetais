package com.gestao.uep.domain.fruticultura.dto;

import com.gestao.uep.domain.fruticultura.ManejoPomar;
import com.gestao.uep.domain.fruticultura.SituacaoManejoPomar;
import com.gestao.uep.domain.fruticultura.TipoManejoPomar;

import java.time.Instant;
import java.util.UUID;

public record ManejoPomarDTO(
        UUID id,
        String quadraId,
        UUID plantaId,
        TipoManejoPomar tipo,
        String descricao,
        Instant realizadoEm,
        SituacaoManejoPomar situacao,
        UUID responsavelId,
        String responsavelNome
) {

    public static ManejoPomarDTO from(ManejoPomar manejo) {
        return new ManejoPomarDTO(
                manejo.getId(),
                manejo.getQuadra().getId(),
                manejo.getPlanta() == null ? null : manejo.getPlanta().getId(),
                manejo.getTipo(),
                manejo.getDescricao(),
                manejo.getRealizadoEm(),
                manejo.getSituacao(),
                manejo.getResponsavel().getId(),
                manejo.getResponsavel().getNome()
        );
    }
}
