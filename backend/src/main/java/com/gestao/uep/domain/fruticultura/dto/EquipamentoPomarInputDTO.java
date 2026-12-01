package com.gestao.uep.domain.fruticultura.dto;

import com.gestao.uep.domain.fruticultura.CategoriaEquipamentoPomar;
import com.gestao.uep.domain.fruticultura.EstadoEquipamentoPomar;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

public record EquipamentoPomarInputDTO(
        @NotBlank @Size(max = 160) String nome,
        @NotNull CategoriaEquipamentoPomar categoria,
        @NotNull @Min(1) Integer quantidadeTotal,
        @NotNull @Min(0) Integer quantidadeDisponivel,
        @NotBlank @Size(max = 40) String unidade,
        @NotNull EstadoEquipamentoPomar estado,
        @NotBlank @Size(max = 180) String localizacao,
        LocalDate ultimaManutencao,
        Long versao
) {
}
