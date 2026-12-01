package com.gestao.uep.domain.fruticultura;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;

public enum CategoriaEquipamentoPomar {
    FERRAMENTA("ferramenta"),
    INSUMO("insumo"),
    EPI("epi"),
    IRRIGACAO("irrigacao"),
    COLHEITA("colheita");

    private final String valor;

    CategoriaEquipamentoPomar(String valor) {
        this.valor = valor;
    }

    @JsonValue
    public String valor() {
        return valor;
    }

    @JsonCreator
    public static CategoriaEquipamentoPomar from(String valor) {
        if (valor == null) return null;
        for (CategoriaEquipamentoPomar item : values()) {
            if (item.valor.equalsIgnoreCase(valor.trim())) return item;
        }
        throw new IllegalArgumentException("Categoria de equipamento invalida");
    }
}
