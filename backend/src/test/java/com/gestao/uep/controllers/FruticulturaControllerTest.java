package com.gestao.uep.controllers;

import com.gestao.uep.domain.fruticultura.TipoFruteira;
import com.gestao.uep.domain.fruticultura.TipoQuadraPomar;
import com.gestao.uep.domain.fruticultura.dto.QuadraPomarDTO;
import com.gestao.uep.services.FruticulturaConflictException;
import com.gestao.uep.services.FruticulturaService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.math.BigDecimal;
import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class FruticulturaControllerTest {

    @Mock private FruticulturaService service;
    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.standaloneSetup(new FruticulturaController(service))
                .setControllerAdvice(new ApiExceptionHandler())
                .build();
    }

    @Test
    void listaQuadrasComContratoTipado() throws Exception {
        QuadraPomarDTO dto = new QuadraPomarDTO(
                "banana", "BA", "Banana", "fruticultura", TipoQuadraPomar.FRUTEIRA, TipoFruteira.BANANA,
                List.of("Banana"), 1, 1, 4, 2, BigDecimal.ONE, BigDecimal.ONE,
                BigDecimal.ONE, BigDecimal.ONE, BigDecimal.ZERO, true, 0, null, null,
                List.of(), List.of(), true
        );
        when(service.listarQuadras(any())).thenReturn(List.of(dto));

        mockMvc.perform(get("/api/fruticultura/quadras"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value("banana"))
                .andExpect(jsonPath("$[0].uep").value("fruticultura"))
                .andExpect(jsonPath("$[0].podeEditar").value(true));
    }

    @Test
    void traduzConflitoComo409() throws Exception {
        when(service.buscarQuadra(eq("banana"), any()))
                .thenThrow(new FruticulturaConflictException("versao antiga"));

        mockMvc.perform(get("/api/fruticultura/quadras/banana"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.codigo").value("CONFLITO_VERSAO"));
    }
}
