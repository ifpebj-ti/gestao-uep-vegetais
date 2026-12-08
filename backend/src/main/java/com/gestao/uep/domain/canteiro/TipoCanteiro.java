package com.gestao.uep.domain.canteiro;

public enum TipoCanteiro {
    HORTALICA,
    MEDICINAL,
    COMPOSTEIRA,
    AGUA,
    MINHOCARIO,
    RECEPCAO;

    public boolean eInfraestrutura() {
        return this == COMPOSTEIRA || this == AGUA || this == MINHOCARIO || this == RECEPCAO;
    }
}
