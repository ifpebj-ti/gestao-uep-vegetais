package com.gestao.uep.domain.canteiro;

import java.util.Arrays;
import java.util.Locale;

public enum StatusFichaCampo {
    PENDENTE("pendente"),
    ENTREGUE("entregue"),
    APROVADO("aprovado");

    private final String valor;

    StatusFichaCampo(String valor) {
        this.valor = valor;
    }

    public String valor() {
        return valor;
    }

    public static StatusFichaCampo from(String valor) {
        if (valor == null) return null;
        String normalizado = valor.trim().toLowerCase(Locale.ROOT);
        return Arrays.stream(values())
                .filter(status -> status.valor.equals(normalizado))
                .findFirst()
                .orElseThrow(() -> new IllegalArgumentException("Status de ficha inválido"));
    }
}
