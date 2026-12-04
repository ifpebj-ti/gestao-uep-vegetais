package com.gestao.uep.domain.fruticultura;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;

public enum EstadoPlantaPomar {
    ATIVA("ativa"),
    INATIVA("inativa"),
    REMOVIDA("removida");

    private final String valor;

    EstadoPlantaPomar(String valor) {
        this.valor = valor;
    }

    @JsonValue
    public String valor() {
        return valor;
    }

    @JsonCreator
    public static EstadoPlantaPomar from(String valor) {
        if (valor == null) return null;
        for (EstadoPlantaPomar item : values()) {
            if (item.valor.equalsIgnoreCase(valor.trim())) return item;
        }
        throw new IllegalArgumentException("Estado de planta invalido");
    }
}
