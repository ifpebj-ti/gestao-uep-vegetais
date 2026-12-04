package com.gestao.uep.controllers;

import com.gestao.uep.domain.turma.dto.TurmaDTO;
import com.gestao.uep.services.TurmaService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.time.Instant;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class TurmaControllerTest {
    @Mock private TurmaService service;
    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.standaloneSetup(new TurmaController(service))
                .setControllerAdvice(new ApiExceptionHandler()).build();
    }

    @Test
    void aceitaCodigoDeEntradaSemDiferenciarMaiusculas() throws Exception {
        when(service.entrar(any(), any())).thenReturn(new TurmaDTO(
                UUID.fromString("60000000-0000-0000-0000-000000000003"), "ABC12345", "Fruticultura",
                UUID.fromString("60000000-0000-0000-0000-000000000002"), "Professora", "fruticultura",
                "2026.2", 1, Instant.parse("2026-12-02T10:00:00Z")));

        mockMvc.perform(post("/api/turmas/entrar").contentType("application/json")
                        .content("{\"codigo\":\"abc12345\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.codigo").value("ABC12345"));
    }
}
