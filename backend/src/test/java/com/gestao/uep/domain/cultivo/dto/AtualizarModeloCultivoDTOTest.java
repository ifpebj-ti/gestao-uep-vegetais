package com.gestao.uep.domain.cultivo.dto;

import com.gestao.uep.domain.cultivo.UnidadeProducao;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

class AtualizarModeloCultivoDTOTest {

    private final Validator validator = Validation.buildDefaultValidatorFactory().getValidator();

    @Test
    void aceitaValoresValidosNosLimitesMinimoEMaximo() {
        AtualizarModeloCultivoDTO minimo = new AtualizarModeloCultivoDTO(
                "Alface", "Lisa", "Hortaliças Folhosas", 40,
                new BigDecimal("0.0001"), new BigDecimal("0.0001"),
                new BigDecimal("0.0001"), new BigDecimal("0.0001"), new BigDecimal("0.0001"),
                UnidadeProducao.KG, new BigDecimal("0.0001"), true, "olericultura", null
        );
        AtualizarModeloCultivoDTO maximo = new AtualizarModeloCultivoDTO(
                "Manga", "Tommy", "Fruteiras", 365,
                new BigDecimal("100.0000"), new BigDecimal("100.0000"),
                new BigDecimal("1000.0000"), new BigDecimal("1000.0000"), new BigDecimal("1000.0000"),
                UnidadeProducao.KG, new BigDecimal("1.0000"), true, "fruticultura", 0L
        );

        assertThat(validator.validate(minimo)).isEmpty();
        assertThat(validator.validate(maximo)).isEmpty();
    }

    @Test
    void rejeitaValoresAbaixoDoMinimoNosCincoCamposNumericos() {
        assertViolacaoNoCampo(dtoCom("0.0000", "0.30", "0.20", "0.20", "0.20"), "espacamentoLinhasM");
        assertViolacaoNoCampo(dtoCom("0.30", "-0.01", "0.20", "0.20", "0.20"), "espacamentoPlantasM");
        assertViolacaoNoCampo(dtoCom("0.30", "0.30", "0.0000", "0.20", "0.20"), "produtividadeKgPorPlanta");
        assertViolacaoNoCampo(dtoCom("0.30", "0.30", "0.20", "-1.00", "0.20"), "pesoMedioKgPorUnidade");
        assertViolacaoNoCampo(dtoCom("0.30", "0.30", "0.20", "0.20", "0.0000"), "pesoMedioKgPorPlanta");
    }

    @Test
    void rejeitaValoresAcimaDoMaximoNosCincoCamposNumericos() {
        assertViolacaoNoCampo(dtoCom("100.0001", "0.30", "0.20", "0.20", "0.20"), "espacamentoLinhasM");
        assertViolacaoNoCampo(dtoCom("0.30", "100.0001", "0.20", "0.20", "0.20"), "espacamentoPlantasM");
        assertViolacaoNoCampo(dtoCom("0.30", "0.30", "1000.0001", "0.20", "0.20"), "produtividadeKgPorPlanta");
        assertViolacaoNoCampo(dtoCom("0.30", "0.30", "0.20", "1000.0001", "0.20"), "pesoMedioKgPorUnidade");
        assertViolacaoNoCampo(dtoCom("0.30", "0.30", "0.20", "0.20", "1000.0001"), "pesoMedioKgPorPlanta");
    }

    @Test
    void rejeitaValoresExtremosQueCausariamOverflowDePersistenciaOuCalculo() {
        BigDecimal extremo = new BigDecimal("1E+500");
        AtualizarModeloCultivoDTO payloadExtremo = new AtualizarModeloCultivoDTO(
                "Alface", "Lisa", "Hortaliças Folhosas", 40,
                extremo, extremo, extremo, extremo, extremo,
                UnidadeProducao.KG, BigDecimal.ONE, true, "olericultura", null
        );

        Set<ConstraintViolation<AtualizarModeloCultivoDTO>> violacoes = validator.validate(payloadExtremo);
        assertThat(violacoes)
                .extracting(v -> v.getPropertyPath().toString())
                .containsExactlyInAnyOrder(
                        "espacamentoLinhasM",
                        "espacamentoPlantasM",
                        "produtividadeKgPorPlanta",
                        "pesoMedioKgPorUnidade",
                        "pesoMedioKgPorPlanta"
                );
    }

    private void assertViolacaoNoCampo(AtualizarModeloCultivoDTO dto, String campoEsperado) {
        Set<ConstraintViolation<AtualizarModeloCultivoDTO>> violacoes = validator.validate(dto);
        assertThat(violacoes)
                .extracting(v -> v.getPropertyPath().toString())
                .contains(campoEsperado);
    }

    private AtualizarModeloCultivoDTO dtoCom(
            String espLinhas,
            String espPlantas,
            String produtividade,
            String pesoUnidade,
            String pesoPlanta
    ) {
        return new AtualizarModeloCultivoDTO(
                "Alface", "Lisa", "Hortaliças Folhosas", 40,
                new BigDecimal(espLinhas),
                new BigDecimal(espPlantas),
                new BigDecimal(produtividade),
                new BigDecimal(pesoUnidade),
                new BigDecimal(pesoPlanta),
                UnidadeProducao.KG,
                BigDecimal.ONE,
                true,
                "olericultura",
                null
        );
    }
}
