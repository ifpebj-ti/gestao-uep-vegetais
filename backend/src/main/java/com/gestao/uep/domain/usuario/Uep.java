package com.gestao.uep.domain.usuario;

import java.util.Set;

public final class Uep {

    public static final String OLERICULTURA = "olericultura";
    public static final String FRUTICULTURA = "fruticultura";
    public static final Set<String> VALORES = Set.of(OLERICULTURA, FRUTICULTURA);

    private Uep() {
    }

    public static boolean valida(String valor) {
        return valor != null && VALORES.contains(valor);
    }

    public static String exigirValida(String valor) {
        if (!valida(valor)) {
            throw new IllegalArgumentException("UEP invalida");
        }
        return valor;
    }
}
