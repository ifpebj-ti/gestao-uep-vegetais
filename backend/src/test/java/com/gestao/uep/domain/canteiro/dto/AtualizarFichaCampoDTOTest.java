package com.gestao.uep.domain.canteiro.dto;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.gestao.uep.domain.canteiro.StatusFichaCampo;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class AtualizarFichaCampoDTOTest {

    private final ObjectMapper objectMapper = new ObjectMapper();

    @Test
    void aceitaStatusSemDiferenciarCaixaEIgnoraPrevisaoEnviadaPeloCliente() throws Exception {
        AtualizarFichaCampoDTO dados = objectMapper.readValue("""
                {"statusEntrega":"ENTREGUE","previsaoColheita":"2099-12-31"}
                """, AtualizarFichaCampoDTO.class);

        assertThat(dados.statusEntrega()).isEqualTo(StatusFichaCampo.ENTREGUE);
        assertThat(dados.previsaoColheita()).isNull();
    }
}
