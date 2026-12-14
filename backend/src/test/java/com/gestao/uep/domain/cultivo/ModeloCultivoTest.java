package com.gestao.uep.domain.cultivo;

import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThat;

class ModeloCultivoTest {

    @Test
    void iniciaComEstadoAtivoEFatorDeAproveitamentoPadrao() {
        ModeloCultivo modelo = new ModeloCultivo();

        assertThat(modelo.isAtivo()).isTrue();
        assertThat(modelo.getFatorAproveitamento()).isEqualByComparingTo(BigDecimal.ONE);
    }

    @Test
    void prePersistDefineOsDoisTimestamps() {
        ModeloCultivo modelo = new ModeloCultivo();

        ReflectionTestUtils.invokeMethod(modelo, "aoCriar");

        assertThat(modelo.getCriadoEm()).isNotNull();
        assertThat(modelo.getAtualizadoEm()).isEqualTo(modelo.getCriadoEm());
    }

    @Test
    void preUpdateAtualizaTimestampSemAlterarDataDeCriacao() {
        ModeloCultivo modelo = new ModeloCultivo();
        Instant criadoEm = Instant.parse("2026-01-01T00:00:00Z");
        Instant atualizadoAnterior = Instant.parse("2026-01-02T00:00:00Z");
        modelo.setCriadoEm(criadoEm);
        modelo.setAtualizadoEm(atualizadoAnterior);

        ReflectionTestUtils.invokeMethod(modelo, "aoAtualizar");

        assertThat(modelo.getCriadoEm()).isEqualTo(criadoEm);
        assertThat(modelo.getAtualizadoEm()).isAfter(atualizadoAnterior);
    }
}
