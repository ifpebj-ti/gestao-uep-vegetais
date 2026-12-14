package com.gestao.uep.controllers;

import com.gestao.uep.domain.canteiro.dto.AlunoResumoDTO;
import com.gestao.uep.domain.usuario.Usuario;
import com.gestao.uep.services.CanteiroService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.util.List;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class AlunoControllerTest {

    @Mock
    private CanteiroService service;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.standaloneSetup(new AlunoController(service))
                .setControllerAdvice(new ApiExceptionHandler())
                .build();
    }

    @Test
    void listaAlunosComContratoSerializado() throws Exception {
        UUID id = UUID.fromString("8e4f4c3f-8d9e-4e4d-9d31-9f49f4656d10");
        when(service.listarAlunos(any(Usuario.class)))
                .thenReturn(List.of(new AlunoResumoDTO(id, "Ana", "ana@uep.br")));

        mockMvc.perform(get("/api/usuarios/alunos"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(id.toString()))
                .andExpect(jsonPath("$[0].nome").value("Ana"))
                .andExpect(jsonPath("$[0].email").value("ana@uep.br"));

        verify(service).listarAlunos(any(Usuario.class));
    }

    @Test
    void retorna403QuandoServicoRecusaListagemDeAlunos() throws Exception {
        when(service.listarAlunos(any(Usuario.class)))
                .thenThrow(new AccessDeniedException("negado"));

        mockMvc.perform(get("/api/usuarios/alunos"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.codigo").value("ACESSO_NEGADO"));
    }
}
