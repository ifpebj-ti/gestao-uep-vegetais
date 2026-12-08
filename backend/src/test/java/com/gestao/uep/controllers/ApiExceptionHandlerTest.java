package com.gestao.uep.controllers;

import com.gestao.uep.infra.auditoria.RequestId;
import com.gestao.uep.infra.auditoria.RequestIdFilter;
import com.gestao.uep.services.RecursoNaoEncontradoException;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.slf4j.MDC;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.BindingResult;
import org.springframework.validation.FieldError;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.sql.SQLException;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.http.MediaType.APPLICATION_JSON;
import static org.springframework.http.MediaType.TEXT_PLAIN;
import static org.springframework.test.json.JsonCompareMode.STRICT;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class ApiExceptionHandlerTest {

    private final ApiExceptionHandler handler = new ApiExceptionHandler();
    private final JsonMapper mapper = new JsonMapper();

    @BeforeEach
    void definirRequestId() {
        MDC.put(RequestId.MDC_KEY, "req-245");
    }

    @AfterEach
    void limparRequestId() {
        MDC.remove(RequestId.MDC_KEY);
    }

    @Test
    void retornaMensagemEstaticaParaValidacaoERecursoAusente() {
        var exception = mock(MethodArgumentNotValidException.class);
        var bindingResult = mock(BindingResult.class);
        when(exception.getBindingResult()).thenReturn(bindingResult);
        when(bindingResult.getFieldErrors()).thenReturn(List.of(
                new FieldError("dados", "token", "detalhe privado")));

        assertResposta(handler.dadosInvalidos(exception), 400, "DADOS_INVALIDOS", "Revise os dados enviados");
        assertResposta(handler.recursoNaoEncontrado(new RecursoNaoEncontradoException("detalhe privado")),
                404, "RECURSO_NAO_ENCONTRADO", "Recurso não encontrado");
        assertResposta(handler.argumentoInvalido(new MissingServletRequestParameterException("token", "String")),
                400, "DADOS_INVALIDOS", "Revise os dados enviados");
    }

    @Test
    void retorna405ComAllowQuandoMetodoNaoESuportado() throws Exception {
        var mvc = MockMvcBuilders.standaloneSetup(new ControllerDeTeste()).setControllerAdvice(handler).build();

        mvc.perform(get("/validar"))
                .andExpect(status().isMethodNotAllowed())
                .andExpect(header().string("Allow", "POST"))
                .andExpect(content().contentTypeCompatibleWith(APPLICATION_JSON))
                .andExpect(content().json(envelope("METODO_NAO_SUPORTADO", "Método HTTP não suportado"), STRICT));
    }

    @Test
    void retorna415QuandoTipoDeMidiaNaoESuportado() throws Exception {
        var mvc = MockMvcBuilders.standaloneSetup(new ControllerDeTeste()).setControllerAdvice(handler).build();

        mvc.perform(post("/validar").contentType(TEXT_PLAIN).content("detalhe privado"))
                .andExpect(status().isUnsupportedMediaType())
                .andExpect(header().string("Accept", "application/json"))
                .andExpect(content().contentTypeCompatibleWith(APPLICATION_JSON))
                .andExpect(content().json(envelope("TIPO_MIDIA_NAO_SUPORTADO", "Tipo de mídia não suportado"), STRICT));
    }

    @Test
    void mapeiaStatusDeRegraDeNegocioSemUsarDetalhesDaExcecao() throws Exception {
        var mvc = MockMvcBuilders.standaloneSetup(new ControllerDeTeste()).setControllerAdvice(handler).build();

        mvc.perform(get("/regra"))
                .andExpect(status().isUnprocessableContent())
                .andExpect(content().contentTypeCompatibleWith(APPLICATION_JSON))
                .andExpect(content().json(envelope("REGRA_NEGOCIO", "A operação viola uma regra de negócio"), STRICT));
    }

    @Test
    void converteExcecoesNaoPrevistasEmErroInternoSeguroERastreavel() throws Exception {
        String requestId = "00000000-0000-0000-0000-000000000245";
        var mvc = MockMvcBuilders.standaloneSetup(new ControllerDeTeste())
                .setControllerAdvice(handler)
                .addFilters(new RequestIdFilter())
                .build();

        mvc.perform(get("/erro-interno").header(RequestId.HEADER, requestId))
                .andExpect(status().isInternalServerError())
                .andExpect(header().string(RequestId.HEADER, requestId))
                .andExpect(content().contentTypeCompatibleWith(APPLICATION_JSON))
                .andExpect(content().json("""
                        {"codigo":"ERRO_INTERNO","erro":"Não foi possível concluir a operação","requestId":"%s"}
                        """.formatted(requestId), STRICT));
    }

    @Test
    void classificaIntegridadeNaoUnicaEUnicidadeDesconhecidaComoConflitoGenerico() {
        for (String sqlState : List.of("23503", "23505")) {
            var exception = new DataIntegrityViolationException("detalhe privado",
                    new SQLException("violação de restrição desconhecida com valor posicao", sqlState));
            assertResposta(handler.violacaoIntegridade(exception), 409, "CONFLITO_INTEGRIDADE",
                    "Os dados informados violam uma restrição de integridade");
        }
    }

    @Test
    void preservaCodigoDePosicaoParaRestricaoConhecida() {
        var exception = new DataIntegrityViolationException("detalhe privado", new SQLException(
                "duplicate key violates unique constraint \"uk_plantas_pomar_quadra_posicao_ativa\"", "23505"));
        assertResposta(handler.violacaoIntegridade(exception), 409, "POSICAO_OCUPADA",
                "Já existe uma planta cadastrada nesta posição da quadra");
    }

    private void assertResposta(ResponseEntity<?> response, int status, String codigo, String erro) {
        assertThat(response.getStatusCode().value()).isEqualTo(status);
        JsonNode corpo = mapper.valueToTree(response.getBody());
        assertThat(corpo).isEqualTo(mapper.readTree(envelope(codigo, erro)));
    }

    private String envelope(String codigo, String erro) {
        return """
                {"codigo":"%s","erro":"%s","requestId":"req-245"}
                """.formatted(codigo, erro);
    }

    @RestController
    static class ControllerDeTeste {
        @PostMapping(path = "/validar", consumes = "application/json")
        void validar() {
        }

        @GetMapping("/regra")
        void regra() {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_CONTENT, "detalhe privado",
                    new IllegalStateException("causa privada"));
        }

        @GetMapping("/erro-interno")
        void erroInterno() {
            throw new IllegalStateException("detalhe privado");
        }
    }
}
