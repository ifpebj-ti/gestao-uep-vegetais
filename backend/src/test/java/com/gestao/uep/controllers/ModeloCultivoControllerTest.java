package com.gestao.uep.controllers;

import com.gestao.uep.services.ModeloCultivoService;
import com.gestao.uep.domain.usuario.Usuario;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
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
}
