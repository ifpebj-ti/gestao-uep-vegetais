package com.gestao.uep.domain.canteiro;

import java.util.Arrays;
import java.util.Locale;

public enum StatusFichaCampo {
    PENDENTE("pendente"),
    EM_ANDAMENTO("em_andamento"),
    ENTREGUE("entregue"),
    DEVOLVIDA("devolvida"),
    APROVADO("aprovado");

    private final String valor;

    StatusFichaCampo(String valor) {
        this.valor = valor;
    }

    public String valor() {
        return valor;
    }

    public boolean podeEditarProducao() {
        return this == PENDENTE || this == EM_ANDAMENTO || this == DEVOLVIDA;
    }

    public boolean podeEntregar() {
        return this == PENDENTE || this == EM_ANDAMENTO || this == DEVOLVIDA;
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
