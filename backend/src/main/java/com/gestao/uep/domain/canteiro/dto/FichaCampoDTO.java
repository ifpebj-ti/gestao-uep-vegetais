package com.gestao.uep.domain.canteiro.dto;

import com.gestao.uep.domain.canteiro.FichaCampo;
import com.gestao.uep.domain.cultivo.dto.PrevisaoColheitaDTO;

import java.math.BigDecimal;
import java.util.UUID;

public record FichaCampoDTO(
        String canteiroId,
        String grupo,
        String turma,
        String canteiroCodigo,
        String cultura,
        String variedade,
        String dataPlantio,
        String espacamento,
        String plantasPorCanteiro,
        String previsaoColheita,
        String adubacao,
        String controlePragas,
        String limpaCapina,
        String obs,
        String statusEntrega,
        String dataEntrega,
        boolean vistoAssinado,
        String dataVisto,
        String parecer,
        String updatedAt,
        String updatedBy,
        String produzidoPor,
        String entreguePor,
        String aprovadoPor,
        Integer cicloProducao,
        String justificativaDevolucao,
        String devolvidoPor,
        String dataDevolucao,
        String justificativaReabertura,
        String reabertoPor,
        String dataReabertura,
        boolean persistida,
        UUID modeloCultivoId,
        BigDecimal areaCanteiroM2,
        BigDecimal plantasPorCanteiroValor,
        PrevisaoColheitaDTO previsaoKg,
        boolean podeAprovar,
        boolean podeDevolver,
        boolean podeReabrir
) {

    public static FichaCampoDTO from(FichaCampo ficha) {
        return from(ficha, false, false, false);
    }

    public static FichaCampoDTO from(FichaCampo ficha, boolean podeAprovar) {
        return from(ficha, podeAprovar, false, false);
    }

    public static FichaCampoDTO from(
            FichaCampo ficha,
            boolean podeAprovar,
            boolean podeDevolver,
            boolean podeReabrir
    ) {
        return new FichaCampoDTO(
                ficha.getCanteiro().getId(),
                ficha.getGrupo(),
                ficha.getTurma(),
                ficha.getCanteiroCodigo(),
                ficha.getCultura(),
                ficha.getModeloCultivo() == null ? null : ficha.getModeloCultivo().getVariedade(),
                ficha.getDataPlantio(),
                ficha.getEspacamento(),
                ficha.getPlantasPorCanteiro(),
                ficha.getPrevisaoColheita(),
                ficha.getAdubacao(),
                ficha.getControlePragas(),
                ficha.getLimpaCapina(),
                ficha.getObs(),
                ficha.getStatusEntrega(),
                ficha.getDataEntrega(),
                ficha.isVistoAssinado(),
                ficha.getDataVisto(),
                ficha.getParecer(),
                ficha.getUpdatedAt() == null ? null : ficha.getUpdatedAt().toString(),
                ficha.getUpdatedBy() == null ? null : ficha.getUpdatedBy().getEmail(),
                ficha.getProduzidoPor() == null ? null : ficha.getProduzidoPor().getEmail(),
                ficha.getEntreguePor() == null ? null : ficha.getEntreguePor().getEmail(),
                ficha.getAprovadoPor() == null ? null : ficha.getAprovadoPor().getEmail(),
                ficha.getCicloProducao() == null || ficha.getCicloProducao() < 1 ? 1 : ficha.getCicloProducao(),
                ficha.getJustificativaDevolucao(),
                ficha.getDevolvidoPor() == null ? null : ficha.getDevolvidoPor().getEmail(),
                ficha.getDataDevolucao(),
                ficha.getJustificativaReabertura(),
                ficha.getReabertoPor() == null ? null : ficha.getReabertoPor().getEmail(),
                ficha.getDataReabertura(),
                true,
                ficha.getModeloCultivo() == null ? null : ficha.getModeloCultivo().getId(),
                ficha.getAreaCanteiroM2(),
                ficha.getPlantasPorCanteiroValor(),
                PrevisaoColheitaDTO.from(ficha),
                podeAprovar,
                podeDevolver,
                podeReabrir
        );
    }
}
