package com.gestao.uep.domain.canteiro.dto;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.exc.UnrecognizedPropertyException;
import com.gestao.uep.domain.canteiro.StatusFichaCampo;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class AtualizarFichaCampoDTOTest {

    private final ObjectMapper objectMapper = new ObjectMapper();

    @Test
    void aceitaStatusSemDiferenciarCaixa() throws Exception {
        StatusFichaCampo status = objectMapper.readValue("\"ENTREGUE\"", StatusFichaCampo.class);

        assertThat(status).isEqualTo(StatusFichaCampo.ENTREGUE);
    }

    @Test
    void ignoraPrevisaoEnviadaPeloClienteERejeitaStatusNoDtoDeProducao() throws Exception {
        AtualizarFichaCampoDTO dados = objectMapper.readValue("""
                {"cultura":"Alface","previsaoColheita":"2099-12-31"}
                """, AtualizarFichaCampoDTO.class);

        assertThat(dados.cultura()).isEqualTo("Alface");
        assertThat(dados.previsaoColheita()).isNull();

        assertThatThrownBy(() -> objectMapper.readValue("""
                {"cultura":"Alface","statusEntrega":"ENTREGUE"}
                """, AtualizarFichaCampoDTO.class))
                .isInstanceOf(UnrecognizedPropertyException.class);
    }
}
