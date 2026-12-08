package com.gestao.uep.controllers;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class AuthExceptionHandlerTest {

    @Test
    void deveOcultarSeContaEstaOuNaoConfirmada() {
        var response = new AuthExceptionHandler()
                .contaNaoVerificada();

        assertThat(response.getStatusCode().value()).isEqualTo(401);
        assertThat(response.getBody()).containsEntry("erro", "E-mail ou senha incorretos");
    }
}
