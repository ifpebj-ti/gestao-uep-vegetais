package com.gestao.uep.domain.canteiro.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

import java.math.BigDecimal;
import java.util.UUID;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Size;

@JsonIgnoreProperties(ignoreUnknown = false)
public record AtualizarFichaCampoDTO(
        @Size(max = 120) String grupo,
        @Size(max = 180) String turma,
        @Size(max = 32) String canteiroCodigo,
        @Size(max = 120) String cultura,
        @Size(max = 10) String dataPlantio,
        @Size(max = 120) String espacamento,
        @Size(max = 120) String plantasPorCanteiro,
        @JsonProperty(access = JsonProperty.Access.READ_ONLY) String previsaoColheita,
        @Size(max = 4000) String adubacao,
        @Size(max = 4000) String controlePragas,
        @Size(max = 4000) String limpaCapina,
        @Size(max = 4000) String obs,
        UUID modeloCultivoId,
        @DecimalMin(value = "0.01") @DecimalMax(value = "100000.00") BigDecimal areaCanteiroM2,
        @JsonProperty(access = JsonProperty.Access.READ_ONLY)
        @DecimalMin(value = "0.00") @DecimalMax(value = "100000000.00") BigDecimal plantasPorCanteiroValor
) {
    /**
     * Compatibilidade de compilação para testes e integrações legadas.
     * Os campos de avaliação não fazem parte do payload aceito pela API atual.
     */
    public AtualizarFichaCampoDTO(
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
            String statusEntrega,
            String dataEntrega,
            Boolean vistoAssinado,
            String dataVisto,
            String parecer,
            UUID modeloCultivoId,
            BigDecimal areaCanteiroM2,
            BigDecimal plantasPorCanteiroValor
    ) {
        this(grupo, turma, canteiroCodigo, cultura, dataPlantio, espacamento,
                plantasPorCanteiro, previsaoColheita, adubacao, controlePragas,
                limpaCapina, obs, modeloCultivoId, areaCanteiroM2,
                plantasPorCanteiroValor);
    }

    public boolean estaVazio() {
        return grupo == null
                && turma == null
                && canteiroCodigo == null
                && cultura == null
                && dataPlantio == null
                && espacamento == null
                && plantasPorCanteiro == null
                && previsaoColheita == null
                && adubacao == null
                && controlePragas == null
                && limpaCapina == null
                && obs == null
                && modeloCultivoId == null
                && areaCanteiroM2 == null
                && plantasPorCanteiroValor == null;
    }

    /**
     * Mantém compatibilidade binária com a implementação legada do serviço.
     * Esses campos continuam fora do payload de atualização: os fluxos de
     * entrega, devolução e aprovação usam endpoints específicos e protegidos.
     */
    public String statusEntrega() {
        return null;
    }

    public String dataEntrega() {
        return null;
    }

    public Boolean vistoAssinado() {
        return null;
    }

    public String dataVisto() {
        return null;
    }

    public String parecer() {
        return null;
    }
}
