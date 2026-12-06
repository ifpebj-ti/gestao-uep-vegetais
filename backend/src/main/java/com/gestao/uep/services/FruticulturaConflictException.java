package com.gestao.uep.services;

public class FruticulturaConflictException extends RuntimeException {

    public static final String CODIGO_CONFLITO_VERSAO = "CONFLITO_VERSAO";
    public static final String CODIGO_DUPLICADO = "CODIGO_DUPLICADO";
    public static final String CODIGO_POSICAO_OCUPADA = "POSICAO_OCUPADA";

    private final String codigo;

    public FruticulturaConflictException(String message) {
        this(CODIGO_CONFLITO_VERSAO, message);
    }

    public FruticulturaConflictException(String codigo, String message) {
        super(message);
        this.codigo = codigo == null || codigo.isBlank() ? CODIGO_CONFLITO_VERSAO : codigo;
    }

    public String getCodigo() {
        return codigo;
    }

    public static FruticulturaConflictException versao(String message) {
        return new FruticulturaConflictException(CODIGO_CONFLITO_VERSAO, message);
    }

    public static FruticulturaConflictException duplicidade(String message) {
        return new FruticulturaConflictException(CODIGO_DUPLICADO, message);
    }

    public static FruticulturaConflictException posicaoOcupada(String message) {
        return new FruticulturaConflictException(CODIGO_POSICAO_OCUPADA, message);
    }
}
