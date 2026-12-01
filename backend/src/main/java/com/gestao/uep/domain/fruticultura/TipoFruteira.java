package com.gestao.uep.domain.fruticultura;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;

import java.util.Locale;

public enum TipoFruteira {
    GOIABA("goiaba"),
    BANANA("banana"),
    MANGA("manga"),
    COCO("coco"),
    UVA("uva"),
    CITROS("citros"),
    GRAVIOLA("graviola"),
    PITAYA("pitaya"),
    EQUIPAMENTO("equipamento");

    private final String valor;

    TipoFruteira(String valor) {
        this.valor = valor;
    }

    @JsonValue
    public String valor() {
        return valor;
    }

    @JsonCreator
    public static TipoFruteira from(String valor) {
        if (valor == null) return null;
        String normalizado = valor.trim().toLowerCase(Locale.ROOT);
        for (TipoFruteira item : values()) {
            if (item.valor.equals(normalizado)) return item;
        }
        throw new IllegalArgumentException("Tipo de fruteira invalido");
    }
}
