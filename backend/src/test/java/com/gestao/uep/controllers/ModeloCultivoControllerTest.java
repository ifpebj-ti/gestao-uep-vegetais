package com.gestao.uep.controllers;

import com.gestao.uep.domain.cultivo.UnidadeProducao;
import com.gestao.uep.domain.cultivo.dto.AtualizarModeloCultivoDTO;
import com.gestao.uep.domain.cultivo.dto.ModeloCultivoDTO;
import com.gestao.uep.services.ModeloCultivoService;
import com.gestao.uep.domain.usuario.Usuario;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.MediaType;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.math.BigDecimal;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class ModeloCultivoControllerTest {

    @Mock
    private ModeloCultivoService service;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.standaloneSetup(new ModeloCultivoController(service))
                .setControllerAdvice(new ApiExceptionHandler())
                .build();
    }

    @Test
    void propaga403QuandoServicoRecusaAcessoAosModelos() throws Exception {
        when(service.listarAtivos(any(Usuario.class)))
                .thenThrow(new AccessDeniedException("negado"));

        mockMvc.perform(get("/api/modelos-cultivo"))
                .andExpect(status().isForbidden());
    }

    @Test
    void listaModelosAtivosComContratoSerializado() throws Exception {
        UUID id = UUID.fromString("ac8e0b55-e91d-4b15-bf77-5a3b7a9f7f61");
        when(service.listarAtivos(any(Usuario.class)))
                .thenReturn(java.util.List.of(modelo(id)));

        mockMvc.perform(get("/api/modelos-cultivo"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(id.toString()))
                .andExpect(jsonPath("$[0].cultura").value("Alface"));

        verify(service).listarAtivos(any(Usuario.class));
    }

    @Test
    void aceitaModeloValidoDentroDosLimitesNoPost() throws Exception {
        UUID id = UUID.randomUUID();
        when(service.criar(any(AtualizarModeloCultivoDTO.class), any()))
                .thenReturn(modelo(id));

        mockMvc.perform(post("/api/modelos-cultivo")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payloadModelo("100.0000", "100.0000", "1000.0000", "1000.0000", "1000.0000")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.cultura").value("Alface"));
        verify(service).criar(any(AtualizarModeloCultivoDTO.class), any());
    }

    @Test
    void aceitaAtualizacaoValidaNoPut() throws Exception {
        UUID id = UUID.fromString("ac8e0b55-e91d-4b15-bf77-5a3b7a9f7f61");
        when(service.atualizar(any(UUID.class), any(AtualizarModeloCultivoDTO.class), any()))
                .thenReturn(modelo(id));

        mockMvc.perform(put("/api/modelos-cultivo/{id}", id)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payloadModelo("100.0000", "100.0000", "1000.0000", "1000.0000", "1000.0000")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(id.toString()))
                .andExpect(jsonPath("$.ativo").value(true));

        verify(service).atualizar(any(UUID.class), any(AtualizarModeloCultivoDTO.class), any());
    }

    @Test
    void converteFalhaDeRegraDoServicoEm400() throws Exception {
        when(service.criar(any(AtualizarModeloCultivoDTO.class), any()))
                .thenThrow(new IllegalArgumentException("modelo inválido"));

        mockMvc.perform(post("/api/modelos-cultivo")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payloadModelo("100.0000", "100.0000", "1000.0000", "1000.0000", "1000.0000")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.codigo").value("DADOS_INVALIDOS"));
    }

    @Test
    void retorna400QuandoCamposNumericosExcedemLimiteSuperiorOuInferior() throws Exception {
        mockMvc.perform(post("/api/modelos-cultivo")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payloadModelo("100.0001", "0.30", "0.20", "0.20", "0.20")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.codigo").value("DADOS_INVALIDOS"));

        mockMvc.perform(post("/api/modelos-cultivo")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payloadModelo("0.30", "0.30", "1000.0001", "0.20", "0.20")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.codigo").value("DADOS_INVALIDOS"));

        mockMvc.perform(post("/api/modelos-cultivo")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payloadModelo("0.0000", "0.30", "0.20", "0.20", "0.20")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.codigo").value("DADOS_INVALIDOS"));

        verifyNoInteractions(service);
    }

    @Test
    void retorna400ParaValorExtremoNoPutSemInvocarServico() throws Exception {
        mockMvc.perform(put("/api/modelos-cultivo/{id}", UUID.randomUUID())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payloadModelo("1e500", "0.30", "0.20", "0.20", "1e500")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.codigo").value("DADOS_INVALIDOS"));

        verifyNoInteractions(service);
    }

    private String payloadModelo(
            String espLinhas,
            String espPlantas,
            String produtividade,
            String pesoUnidade,
            String pesoPlanta
    ) {
        return """
                {
                  "cultura": "Alface",
                  "variedade": "Lisa",
                  "categoria": "Hortaliças Folhosas",
                  "cicloDias": 40,
                  "espacamentoLinhasM": %s,
                  "espacamentoPlantasM": %s,
                  "produtividadeKgPorPlanta": %s,
                  "pesoMedioKgPorUnidade": %s,
                  "pesoMedioKgPorPlanta": %s,
                  "unidadeProducao": "KG",
                  "fatorAproveitamento": 1.0000,
                  "ativo": true,
                  "uep": "olericultura"
                }
                """.formatted(espLinhas, espPlantas, produtividade, pesoUnidade, pesoPlanta);
    }

    private ModeloCultivoDTO modelo(UUID id) {
        return new ModeloCultivoDTO(
                id, "olericultura", "Alface", "Lisa", "Hortaliças Folhosas", 40,
                new BigDecimal("100.0000"), new BigDecimal("100.0000"),
                new BigDecimal("1000.0000"), new BigDecimal("1000.0000"), new BigDecimal("1000.0000"),
                UnidadeProducao.KG, BigDecimal.ONE, true, 0L);
    }
}
