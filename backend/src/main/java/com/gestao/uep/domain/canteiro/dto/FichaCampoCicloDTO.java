package com.gestao.uep.domain.canteiro.dto;

import com.gestao.uep.domain.canteiro.FichaCampoCiclo;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public record FichaCampoCicloDTO(
        UUID id,
        String canteiroId,
        Integer cicloProducao,
        String grupo,
        String turma,
        String canteiroCodigo,
        String cultura,
        String dataPlantio,
        String espacamento,
        String plantasPorCanteiro,
        String previsaoColheita,
        String adubacao,
        String controlePragas,
        String limpaCapina,
        String obs,
        BigDecimal areaCanteiroM2,
        BigDecimal plantasPorCanteiroValor,
        BigDecimal previsaoColheitaKg,
        String statusEntrega,
        String dataEntrega,
        boolean vistoAssinado,
        String dataVisto,
        String parecer,
        String produzidoPor,
        String entreguePor,
        String aprovadoPor,
        String responsaveisSnapshot,
        String reabertoPor,
        String dataReabertura,
        String justificativaReabertura,
        Instant arquivadoEm
) {
    public static FichaCampoCicloDTO from(FichaCampoCiclo ciclo) {
        return new FichaCampoCicloDTO(
                ciclo.getId(),
                ciclo.getCanteiro().getId(),
                ciclo.getCicloProducao(),
                ciclo.getGrupo(),
                ciclo.getTurma(),
                ciclo.getCanteiroCodigo(),
                ciclo.getCultura(),
                ciclo.getDataPlantio(),
                ciclo.getEspacamento(),
                ciclo.getPlantasPorCanteiro(),
                ciclo.getPrevisaoColheita(),
                ciclo.getAdubacao(),
                ciclo.getControlePragas(),
                ciclo.getLimpaCapina(),
                ciclo.getObs(),
                ciclo.getAreaCanteiroM2(),
                ciclo.getPlantasPorCanteiroValor(),
                ciclo.getPrevisaoColheitaKg(),
                ciclo.getStatusEntrega(),
                ciclo.getDataEntrega(),
                ciclo.isVistoAssinado(),
                ciclo.getDataVisto(),
                ciclo.getParecer(),
                ciclo.getProduzidoPor() == null ? null : ciclo.getProduzidoPor().getEmail(),
                ciclo.getEntreguePor() == null ? null : ciclo.getEntreguePor().getEmail(),
                ciclo.getAprovadoPor() == null ? null : ciclo.getAprovadoPor().getEmail(),
                ciclo.getResponsaveisSnapshot(),
                ciclo.getReabertoPor() == null ? null : ciclo.getReabertoPor().getEmail(),
                ciclo.getDataReabertura(),
                ciclo.getJustificativaReabertura(),
                ciclo.getArquivadoEm()
        );
    }
}
