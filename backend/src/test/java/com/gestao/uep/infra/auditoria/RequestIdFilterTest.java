package com.gestao.uep.infra.auditoria;

import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import jakarta.servlet.ServletException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.slf4j.event.KeyValuePair;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.web.servlet.HandlerMapping;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class RequestIdFilterTest {

    private static final String REQUEST_ID = "3CB6C76F-A91D-41BD-A0E9-0F38D723EE5E";
    private final RequestIdFilter filter = new RequestIdFilter();

    @Test
    void propagaUuidDuranteARequisicaoEDevolveNoCabecalho() throws Exception {
        var request = new MockHttpServletRequest("GET", "/api/contas");
        request.addHeader(RequestId.HEADER, REQUEST_ID);
        var response = new MockHttpServletResponse();

        filter.doFilter(request, response, (req, res) -> {
            assertThat(MDC.get(RequestId.MDC_KEY)).isEqualTo(REQUEST_ID);
            assertThat(response.getHeader(RequestId.HEADER)).isEqualTo(REQUEST_ID);
        });

        assertThat(response.getHeader(RequestId.HEADER)).isEqualTo(REQUEST_ID);
        assertThat(MDC.get(RequestId.MDC_KEY)).isNull();
    }

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = {"invalido", "1-2-3-4-5", " 3CB6C76F-A91D-41BD-A0E9-0F38D723EE5E "})
    void geraUuidParaIdInvalidoOuAusente(String idRecebido) throws Exception {
        var request = new MockHttpServletRequest("GET", "/api/contas");
        if (idRecebido != null) {
            request.addHeader(RequestId.HEADER, idRecebido);
        }
        var response = new MockHttpServletResponse();

        filter.doFilter(request, response, (req, res) -> {
            String idGerado = response.getHeader(RequestId.HEADER);
            assertThat(UUID.fromString(idGerado).toString()).isEqualTo(idGerado);
            assertThat(MDC.get(RequestId.MDC_KEY)).isEqualTo(idGerado);
        });

        assertThat(MDC.get(RequestId.MDC_KEY)).isNull();
    }

    @Test
    void limpaMdcQuandoCadeiaLancaExcecao() {
        var request = new MockHttpServletRequest("GET", "/api/contas");
        var response = new MockHttpServletResponse();
        var falha = new ServletException("Falha de teste");

        assertThatThrownBy(() -> filter.doFilter(request, response, (req, res) -> {
            assertThat(MDC.get(RequestId.MDC_KEY)).isEqualTo(response.getHeader(RequestId.HEADER));
            throw falha;
        })).isSameAs(falha);

        assertThat(response.getHeader(RequestId.HEADER)).isNotBlank();
        assertThat(MDC.get(RequestId.MDC_KEY)).isNull();
    }

    @Test
    void registraMetodoRotaStatusEDuracaoSemDadosDaRequisicao() throws Exception {
        var request = new MockHttpServletRequest("POST", "/api/contas/identificador-privado");
        request.setQueryString("token=token-privado");
        request.addHeader("Authorization", "Bearer autenticacao-privada");
        var response = new MockHttpServletResponse();
        Logger logger = (Logger) LoggerFactory.getLogger(RequestIdFilter.class);
        var appender = new ListAppender<ILoggingEvent>();
        appender.start();
        logger.addAppender(appender);
        try {
            filter.doFilter(request, response, (req, res) -> {
                req.setAttribute(HandlerMapping.BEST_MATCHING_PATTERN_ATTRIBUTE, "/api/contas/{id}");
                response.setStatus(204);
            });
        } finally {
            logger.detachAppender(appender);
            appender.stop();
        }

        assertThat(appender.list).singleElement().satisfies(evento -> {
            assertThat(evento.getKeyValuePairs()).extracting(campo -> campo.key)
                    .containsExactly("method", "route", "status", "durationMs");
            assertThat(evento.getKeyValuePairs()).extracting(campo -> campo.value)
                    .contains("POST", "/api/contas/{id}", 204);
            assertThat(evento.getKeyValuePairs()).extracting(KeyValuePair::toString)
                    .noneMatch(campo -> campo.contains("privad"));
        });
    }
}
