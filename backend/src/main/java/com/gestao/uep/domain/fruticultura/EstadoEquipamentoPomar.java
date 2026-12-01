package com.gestao.uep.domain.fruticultura;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;

public enum EstadoEquipamentoPomar {
    EXCELENTE("excelente"),
    BOM("bom"),
    NECESSITA_MANUTENCAO("necessita_manutencao");

    private final String valor;

    EstadoEquipamentoPomar(String valor) {
        this.valor = valor;
    }

    @JsonValue
    public String valor() {
        return valor;
    }

    @JsonCreator
    public static EstadoEquipamentoPomar from(String valor) {
        if (valor == null) return null;
        for (EstadoEquipamentoPomar item : values()) {
            if (item.valor.equalsIgnoreCase(valor.trim())) return item;
        }
        throw new IllegalArgumentException("Estado de equipamento invalido");
    }
}
