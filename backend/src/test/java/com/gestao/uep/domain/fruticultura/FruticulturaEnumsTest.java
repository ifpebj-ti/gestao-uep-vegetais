package com.gestao.uep.domain.fruticultura;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class FruticulturaEnumsTest {

    @Test
    void converteTodosOsEnumsComCaseInsensitiveENullERejeitaInvalido() {
        assertThat(TipoQuadraPomar.from(" FRUTEIRA ")).isEqualTo(TipoQuadraPomar.FRUTEIRA);
        assertThat(TipoQuadraPomar.from(null)).isNull();
        assertThat(TipoQuadraPomar.VIDEIRA.valor()).isEqualTo("videira");
        assertThatThrownBy(() -> TipoQuadraPomar.from("x")).isInstanceOf(IllegalArgumentException.class);

        assertThat(TipoFruteira.from(" GOIABA ")).isEqualTo(TipoFruteira.GOIABA);
        assertThat(TipoFruteira.from(null)).isNull();
        assertThat(TipoFruteira.PITAYA.valor()).isEqualTo("pitaya");
        assertThatThrownBy(() -> TipoFruteira.from("x")).isInstanceOf(IllegalArgumentException.class);

        assertThat(EstadoPlantaPomar.from("ATIVA")).isEqualTo(EstadoPlantaPomar.ATIVA);
        assertThat(EstadoPlantaPomar.from(null)).isNull();
        assertThat(EstadoPlantaPomar.REMOVIDA.valor()).isEqualTo("removida");
        assertThatThrownBy(() -> EstadoPlantaPomar.from("x")).isInstanceOf(IllegalArgumentException.class);

        assertThat(TipoManejoPomar.from("controle_pragas")).isEqualTo(TipoManejoPomar.CONTROLE_PRAGAS);
        assertThat(TipoManejoPomar.from(null)).isNull();
        assertThat(TipoManejoPomar.ADUBACAO.valor()).isEqualTo("adubacao");
        assertThatThrownBy(() -> TipoManejoPomar.from("x")).isInstanceOf(IllegalArgumentException.class);

        assertThat(SituacaoManejoPomar.from("CONCLUIDO")).isEqualTo(SituacaoManejoPomar.CONCLUIDO);
        assertThat(SituacaoManejoPomar.from(null)).isNull();
        assertThat(SituacaoManejoPomar.CANCELADO.valor()).isEqualTo("cancelado");
        assertThatThrownBy(() -> SituacaoManejoPomar.from("x")).isInstanceOf(IllegalArgumentException.class);

        assertThat(CategoriaEquipamentoPomar.from("IRRIGACAO")).isEqualTo(CategoriaEquipamentoPomar.IRRIGACAO);
        assertThat(CategoriaEquipamentoPomar.from(null)).isNull();
        assertThat(CategoriaEquipamentoPomar.EPI.valor()).isEqualTo("epi");
        assertThatThrownBy(() -> CategoriaEquipamentoPomar.from("x")).isInstanceOf(IllegalArgumentException.class);

        assertThat(EstadoEquipamentoPomar.from("NECESSITA_MANUTENCAO"))
                .isEqualTo(EstadoEquipamentoPomar.NECESSITA_MANUTENCAO);
        assertThat(EstadoEquipamentoPomar.from(null)).isNull();
        assertThat(EstadoEquipamentoPomar.BOM.valor()).isEqualTo("bom");
        assertThatThrownBy(() -> EstadoEquipamentoPomar.from("x")).isInstanceOf(IllegalArgumentException.class);
    }
}
