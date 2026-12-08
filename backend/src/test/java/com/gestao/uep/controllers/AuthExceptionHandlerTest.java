package com.gestao.uep.controllers;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class AuthExceptionHandlerTest {

    @Test
    void deveOcultarSeContaEstaDesativadaOuCredenciaisSaoInvalidas() {
        var handler = new AuthExceptionHandler();
        var desativada = handler.contaNaoVerificada();
        var credenciaisInvalidas = handler.credenciaisInvalidas();

        assertThat(desativada.getStatusCode().value()).isEqualTo(401);
        assertThat(desativada.getBody()).containsEntry("erro", "E-mail ou senha incorretos");
        assertThat(desativada).isEqualTo(credenciaisInvalidas);
    }
}
