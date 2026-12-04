package com.gestao.uep.domain.fruticultura;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;

public enum TipoManejoPomar {
    PODA("poda"),
    IRRIGACAO("irrigacao"),
    ADUBACAO("adubacao"),
    COLHEITA("colheita"),
    CONTROLE_PRAGAS("controle_pragas"),
    OUTRO("outro");

    private final String valor;

    TipoManejoPomar(String valor) {
        this.valor = valor;
    }

    @JsonValue
    public String valor() {
        return valor;
    }

    @JsonCreator
    public static TipoManejoPomar from(String valor) {
        if (valor == null) return null;
        for (TipoManejoPomar item : values()) {
            if (item.valor.equalsIgnoreCase(valor.trim())) return item;
        }
        throw new IllegalArgumentException("Tipo de manejo invalido");
    }
}
