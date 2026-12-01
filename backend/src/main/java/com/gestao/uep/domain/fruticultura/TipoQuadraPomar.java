package com.gestao.uep.domain.fruticultura;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;

import java.util.Locale;

public enum TipoQuadraPomar {
    FRUTEIRA("fruteira"),
    VIDEIRA("videira"),
    EQUIPAMENTO("equipamento");

    private final String valor;

    TipoQuadraPomar(String valor) {
        this.valor = valor;
    }

    @JsonValue
    public String valor() {
        return valor;
    }

    @JsonCreator
    public static TipoQuadraPomar from(String valor) {
        if (valor == null) return null;
        String normalizado = valor.trim().toLowerCase(Locale.ROOT);
        for (TipoQuadraPomar item : values()) {
            if (item.valor.equals(normalizado)) return item;
        }
        throw new IllegalArgumentException("Tipo de quadra invalido");
    }
}
