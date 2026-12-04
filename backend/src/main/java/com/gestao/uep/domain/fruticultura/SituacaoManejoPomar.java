package com.gestao.uep.domain.fruticultura;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;

public enum SituacaoManejoPomar {
    PLANEJADO("planejado"),
    CONCLUIDO("concluido"),
    CANCELADO("cancelado");

    private final String valor;

    SituacaoManejoPomar(String valor) {
        this.valor = valor;
    }

    @JsonValue
    public String valor() {
        return valor;
    }

    @JsonCreator
    public static SituacaoManejoPomar from(String valor) {
        if (valor == null) return null;
        for (SituacaoManejoPomar item : values()) {
            if (item.valor.equalsIgnoreCase(valor.trim())) return item;
        }
        throw new IllegalArgumentException("Situacao de manejo invalida");
    }
}
