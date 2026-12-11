package com.gestao.uep.controllers;

import com.gestao.uep.domain.canteiro.dto.AlteracaoFichaCampoDTO;
import com.gestao.uep.domain.canteiro.dto.HistoricoFichaCampoDTO;
import com.gestao.uep.services.CanteiroNotFoundException;
import com.gestao.uep.services.CanteiroService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.MediaType;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class CanteiroControllerTest {

    @Mock private CanteiroService service;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.standaloneSetup(new CanteiroController(service))
                .setControllerAdvice(new ApiExceptionHandler())
                .setMessageConverters(
                        com.gestao.uep.infra.web.StrictFichaJsonConfiguration.strictConverter(),
                        new org.springframework.http.converter.json.JacksonJsonHttpMessageConverter()
                )
                .build();
    }

    @Test
    void retornaHistoricoNoEndpointAutorizado() throws Exception {
        when(service.buscarHistorico(org.mockito.ArgumentMatchers.eq("c-01"), any()))
                .thenReturn(List.of(new HistoricoFichaCampoDTO(UUID.fromString("d2719d68-9d14-4bdb-8f6a-7db28573ee71"),
                        Instant.parse("2026-01-02T10:00:00Z"),
                        "Ana", "PROFESSOR", List.of(new AlteracaoFichaCampoDTO("cultura", "Alface", "Batata")))));

        mockMvc.perform(get("/api/canteiros/c-01/historico"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value("d2719d68-9d14-4bdb-8f6a-7db28573ee71"))
                .andExpect(jsonPath("$[0].dataHora").value("2026-01-02T10:00:00Z"))
                .andExpect(jsonPath("$[0].autorNome").value("Ana"))
                .andExpect(jsonPath("$[0].autorPapel").value("PROFESSOR"))
                .andExpect(jsonPath("$[0].alteracoes[0].campo").value("cultura"))
                .andExpect(jsonPath("$[0].alteracoes[0].valorAnterior").value("Alface"))
                .andExpect(jsonPath("$[0].alteracoes[0].valorNovo").value("Batata"));
        verify(service).buscarHistorico(org.mockito.ArgumentMatchers.eq("c-01"),
                org.mockito.ArgumentMatchers.any(com.gestao.uep.domain.usuario.Usuario.class));
    }

    @Test
    void retorna403ParaAlunoNaoResponsavel() throws Exception {
        when(service.buscarHistorico(org.mockito.ArgumentMatchers.eq("c-01"), any()))
                .thenThrow(new AccessDeniedException("negado"));

        mockMvc.perform(get("/api/canteiros/c-01/historico").accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isForbidden());
    }

    @Test
    void retorna404ParaCanteiroInexistente() throws Exception {
        when(service.buscarHistorico(org.mockito.ArgumentMatchers.eq("ausente"), any()))
                .thenThrow(new CanteiroNotFoundException("ausente"));

        mockMvc.perform(get("/api/canteiros/ausente/historico"))
                .andExpect(status().isNotFound());
    }

    @Test
    void aprovaFichaPorEndpointSeparado() throws Exception {
        when(service.aprovarFicha(org.mockito.ArgumentMatchers.eq("c-01"), any(), any()))
                .thenReturn(null);

        mockMvc.perform(post("/api/canteiros/c-01/ficha/aprovacao")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"parecer\":\"Boa condução\"}"))
                .andExpect(status().isOk());

        verify(service).aprovarFicha(org.mockito.ArgumentMatchers.eq("c-01"),
                org.mockito.ArgumentMatchers.any(com.gestao.uep.domain.canteiro.dto.AprovarFichaCampoDTO.class),
                org.mockito.ArgumentMatchers.any(com.gestao.uep.domain.usuario.Usuario.class));
    }

    @Test
    void rejeitaAprovacaoSemParecer() throws Exception {
        mockMvc.perform(post("/api/canteiros/c-01/ficha/aprovacao")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"parecer\":\" \"}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void entregaFichaPorEndpointSeparado() throws Exception {
        when(service.entregarFicha(org.mockito.ArgumentMatchers.eq("c-01"), any()))
                .thenReturn(null);

        mockMvc.perform(post("/api/canteiros/c-01/ficha/entrega"))
                .andExpect(status().isOk());

        verify(service).entregarFicha(org.mockito.ArgumentMatchers.eq("c-01"),
                org.mockito.ArgumentMatchers.any(com.gestao.uep.domain.usuario.Usuario.class));
    }

    @Test
    void rejeitaCamposDeAprovacaoNoEndpointDeProducaoNaDesserializacao() throws Exception {
        for (String payload : List.of(
                "{\"cultura\":\"Alface\",\"parecer\":\"Forjado\"}",
                "{\"cultura\":\"Alface\",\"vistoAssinado\":true}",
                "{\"cultura\":\"Alface\",\"dataVisto\":\"2026-12-05\"}",
                "{\"cultura\":\"Alface\",\"dataEntrega\":\"2026-12-05\"}",
                "{\"cultura\":\"Alface\",\"statusEntrega\":\"aprovado\"}"
        )) {
            mockMvc.perform(put("/api/canteiros/c-01/ficha")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(payload))
                    .andExpect(status().isBadRequest());
        }
    }

    @Test
    void rejeitaCamposExtrasEChavesDuplicadasNosContratosSensiveis() throws Exception {
        mockMvc.perform(post("/api/canteiros/c-01/ficha/aprovacao")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"parecer\":\"Ok\",\"vistoAssinado\":true}"))
                .andExpect(status().isBadRequest());

        mockMvc.perform(put("/api/canteiros/c-01/ficha")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"cultura\":\"Alface\",\"cultura\":\"Cenoura\"}"))
                .andExpect(status().isBadRequest());

        mockMvc.perform(post("/api/canteiros/c-01/ficha/devolucao")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"justificativa\":\"Falta adubacao\",\"extra\":true}"))
                .andExpect(status().isBadRequest());

        mockMvc.perform(post("/api/canteiros/c-01/ficha/reabertura")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"justificativa\":\"Novo plantio\",\"cicloProducao\":99}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void devolveEReabreFichaPorEndpointsSeparados() throws Exception {
        when(service.devolverFicha(org.mockito.ArgumentMatchers.eq("c-01"), any(), any())).thenReturn(null);
        when(service.reabrirFicha(org.mockito.ArgumentMatchers.eq("c-01"), any(), any())).thenReturn(null);

        mockMvc.perform(post("/api/canteiros/c-01/ficha/devolucao")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"justificativa\":\"Corrigir espacamento\"}"))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/canteiros/c-01/ficha/reabertura")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"justificativa\":\"Inicio do ciclo 2\"}"))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/canteiros/c-01/ficha/devolucao")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"justificativa\":\"   \"}"))
                .andExpect(status().isBadRequest());

        mockMvc.perform(post("/api/canteiros/c-01/ficha/reabertura")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"justificativa\":\"   \"}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void listaCiclosArquivadosNoEndpointAutorizado() throws Exception {
        when(service.listarCiclos(org.mockito.ArgumentMatchers.eq("c-01"), any())).thenReturn(List.of());

        mockMvc.perform(get("/api/canteiros/c-01/ciclos"))
                .andExpect(status().isOk());

        verify(service).listarCiclos(org.mockito.ArgumentMatchers.eq("c-01"), any());
    }
}
