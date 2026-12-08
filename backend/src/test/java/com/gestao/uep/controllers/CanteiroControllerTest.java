package com.gestao.uep.controllers;

import com.gestao.uep.domain.canteiro.Canteiro;
import com.gestao.uep.domain.canteiro.TerrenoUep;
import com.gestao.uep.domain.canteiro.TipoCanteiro;
import com.gestao.uep.domain.canteiro.TipoFormatoTerreno;
import com.gestao.uep.domain.canteiro.dto.AlteracaoFichaCampoDTO;
import com.gestao.uep.domain.canteiro.dto.CanteiroResumoDTO;
import com.gestao.uep.domain.canteiro.dto.HistoricoFichaCampoDTO;
import com.gestao.uep.domain.canteiro.dto.TerrenoUepDTO;
import com.gestao.uep.services.CanteiroConflictException;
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

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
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
        mockMvc = MockMvcBuilders.standaloneSetup(
                        new CanteiroController(service),
                        new OlericulturaTerrenoController(service)
                )
                .setControllerAdvice(new ApiExceptionHandler())
                .build();
    }

    @Test
    void retornaHistoricoNoEndpointAutorizado() throws Exception {
        when(service.buscarHistorico(eq("c-01"), any()))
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
        verify(service).buscarHistorico(eq("c-01"),
                any(com.gestao.uep.domain.usuario.Usuario.class));
    }

    @Test
    void criaAtualizaEDesativaCanteiroComCodigosHttpEsperados() throws Exception {
        Canteiro entidade = new Canteiro("c-25", "C25", "Canteiro 25", "olericultura", TipoCanteiro.HORTALICA,
                "Folhosas", new BigDecimal("5.00"), new BigDecimal("19.50"),
                new BigDecimal("5.20"), new BigDecimal("1.60"), BigDecimal.ZERO, null);
        CanteiroResumoDTO resumo = CanteiroResumoDTO.from(entidade, null, List.of(), LocalDate.of(2026, 12, 6));
        when(service.criar(any(), any())).thenReturn(resumo);
        when(service.atualizar(eq("c-25"), any(), any())).thenReturn(resumo);

        String payloadCriacao = """
                {
                  "codigo": "C25",
                  "nome": "Canteiro 25",
                  "tipo": "HORTALICA",
                  "setor": "Folhosas",
                  "posicao": { "x": 5.0, "z": 19.5, "largura": 5.2, "comprimento": 1.6, "rotacao": 0.0 }
                }
                """;
        mockMvc.perform(post("/api/canteiros")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payloadCriacao))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value("c-25"))
                .andExpect(jsonPath("$.codigo").value("C25"))
                .andExpect(jsonPath("$.posicao.x").value(5.0))
                .andExpect(jsonPath("$.areaM2").value(8.32));

        String payloadAtualizacao = """
                {
                  "codigo": "C25",
                  "nome": "Canteiro 25",
                  "tipo": "HORTALICA",
                  "setor": "Folhosas",
                  "posicao": { "x": 5.5, "z": 19.5, "largura": 5.2, "comprimento": 1.6, "rotacao": 1.5708 },
                  "versao": 0
                }
                """;
        mockMvc.perform(put("/api/canteiros/c-25")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payloadAtualizacao))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.codigo").value("C25"));

        mockMvc.perform(delete("/api/canteiros/c-25").param("versao", "0"))
                .andExpect(status().isNoContent());
        verify(service).desativar(eq("c-25"), eq(0L), any());
    }

    @Test
    void retorna400AoDesativarSemVersao() throws Exception {
        doThrow(new IllegalArgumentException("Informe a versao atual do canteiro para desativa-lo."))
                .when(service).desativar(eq("c-25"), eq(null), any());

        mockMvc.perform(delete("/api/canteiros/c-25"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.codigo").value("DADOS_INVALIDOS"));
    }

    @Test
    void listaResponsaveisDoCanteiro() throws Exception {
        when(service.listarResponsaveis(eq("c-01"), any())).thenReturn(List.of());

        mockMvc.perform(get("/api/canteiros/c-01/responsaveis"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$").isArray());
        verify(service).listarResponsaveis(eq("c-01"), any());
    }

    @Test
    void retorna409ComCodigoConsistenteEmConflitoDeVersao() throws Exception {
        when(service.atualizar(eq("c-01"), any(), any()))
                .thenThrow(CanteiroConflictException.versao("Versao desatualizada"));

        String payload = """
                {
                  "codigo": "C01",
                  "nome": "Canteiro 01",
                  "tipo": "HORTALICA",
                  "posicao": { "x": 5.0, "z": -16.5, "largura": 5.2, "comprimento": 1.6, "rotacao": 0.0 },
                  "versao": 0
                }
                """;
        mockMvc.perform(put("/api/canteiros/c-01")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.codigo").value("CONFLITO_VERSAO"));
    }

    @Test
    void retorna400QuandoBeanValidationFalha() throws Exception {
        String payloadInvalido = """
                {
                  "codigo": "",
                  "nome": "",
                  "tipo": "HORTALICA",
                  "posicao": { "x": 5.0, "z": -16.5, "largura": 0.1, "comprimento": 1.6 }
                }
                """;
        mockMvc.perform(post("/api/canteiros")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payloadInvalido))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.codigo").value("DADOS_INVALIDOS"));
    }

    @Test
    void consultaEAtualizaTerrenoDeOlericultura() throws Exception {
        TerrenoUep terreno = new TerrenoUep(
                "olericultura", "UEP Olericultura", new BigDecimal("35.00"), new BigDecimal("65.00"),
                new BigDecimal("-14.50"), new BigDecimal("-19.00"), new BigDecimal("0.50"),
                TipoFormatoTerreno.RETANGULAR
        );
        when(service.buscarTerrenoOlericultura(any())).thenReturn(TerrenoUepDTO.from(terreno));
        when(service.atualizarTerrenoOlericultura(any(), any())).thenReturn(TerrenoUepDTO.from(terreno));

        mockMvc.perform(get("/api/olericultura/terreno"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.uep").value("olericultura"))
                .andExpect(jsonPath("$.largura").value(35.0))
                .andExpect(jsonPath("$.comprimento").value(65.0));

        String payloadTerreno = """
                {
                  "nomeArea": "UEP Olericultura",
                  "largura": 35.0,
                  "comprimento": 65.0,
                  "espacamentoGrade": 0.5,
                  "tipoFormato": "RETANGULAR",
                  "versao": 0
                }
                """;
        mockMvc.perform(put("/api/olericultura/terreno")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payloadTerreno))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.areaTotalM2").value(2275.0));
    }

    @Test
    void retorna403ParaAlunoNaoResponsavel() throws Exception {
        when(service.buscarHistorico(eq("c-01"), any()))
                .thenThrow(new AccessDeniedException("negado"));

        mockMvc.perform(get("/api/canteiros/c-01/historico").accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isForbidden());
    }

    @Test
    void retorna404ParaCanteiroInexistente() throws Exception {
        when(service.buscarHistorico(eq("ausente"), any()))
                .thenThrow(new CanteiroNotFoundException("ausente"));

        mockMvc.perform(get("/api/canteiros/ausente/historico"))
                .andExpect(status().isNotFound());
    }
}
