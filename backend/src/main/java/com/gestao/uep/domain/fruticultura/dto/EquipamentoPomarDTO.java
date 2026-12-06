package com.gestao.uep.domain.fruticultura.dto;

import com.gestao.uep.domain.fruticultura.CategoriaEquipamentoPomar;
import com.gestao.uep.domain.fruticultura.EquipamentoPomar;
import com.gestao.uep.domain.fruticultura.EstadoEquipamentoPomar;

import java.time.LocalDate;
import java.util.UUID;

public record EquipamentoPomarDTO(
        UUID id,
        String uep,
        String nome,
        CategoriaEquipamentoPomar categoria,
        Integer quantidadeTotal,
        Integer quantidadeDisponivel,
        String unidade,
        EstadoEquipamentoPomar estado,
        String localizacao,
        LocalDate ultimaManutencao,
        boolean ativo,
        long versao
) {

    public static EquipamentoPomarDTO from(EquipamentoPomar equipamento) {
        return new EquipamentoPomarDTO(
                equipamento.getId(),
                equipamento.getUep(),
                equipamento.getNome(),
                equipamento.getCategoria(),
                equipamento.getQuantidadeTotal(),
                equipamento.getQuantidadeDisponivel(),
                equipamento.getUnidade(),
                equipamento.getEstado(),
                equipamento.getLocalizacao(),
                equipamento.getUltimaManutencao(),
                equipamento.isAtivo(),
                equipamento.getVersao()
        );
    }
}
