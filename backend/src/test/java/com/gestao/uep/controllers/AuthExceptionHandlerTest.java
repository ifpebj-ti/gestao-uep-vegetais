package com.gestao.uep.controllers;

import com.gestao.uep.infra.auditoria.RequestId;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.slf4j.MDC;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import static org.assertj.core.api.Assertions.assertThat;

class AuthExceptionHandlerTest {

    @AfterEach
    void limparRequestId() {
        MDC.remove(RequestId.MDC_KEY);
    }

    @Test
    void deveOcultarSeContaEstaDesativadaOuCredenciaisSaoInvalidas() {
        MDC.put(RequestId.MDC_KEY, "req-245");
        var handler = new AuthExceptionHandler();
        var desativada = handler.contaNaoVerificada();
        var credenciaisInvalidas = handler.credenciaisInvalidas();

        assertThat(desativada.getStatusCode().value()).isEqualTo(401);
        var mapper = new JsonMapper();
        JsonNode corpo = mapper.valueToTree(desativada.getBody());
        assertThat(corpo).isEqualTo(mapper.readTree("""
                {"codigo":"CREDENCIAIS_INVALIDAS","erro":"E-mail ou senha incorretos","requestId":"req-245"}
                """));
        assertThat(desativada).isEqualTo(credenciaisInvalidas);
    }
}
