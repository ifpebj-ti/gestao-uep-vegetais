package com.gestao.uep.services;

public class CanteiroConflictException extends RuntimeException {

    public static final String CODIGO_CONFLITO_VERSAO = "CONFLITO_VERSAO";
    public static final String CODIGO_DUPLICADO = "CODIGO_DUPLICADO";

    private final String codigo;

    public CanteiroConflictException(String codigo, String message) {
        super(message);
        this.codigo = codigo;
    }

    public static CanteiroConflictException versao(String message) {
        return new CanteiroConflictException(CODIGO_CONFLITO_VERSAO, message);
    }

    public static CanteiroConflictException duplicidade(String message) {
        return new CanteiroConflictException(CODIGO_DUPLICADO, message);
    }

    public String getCodigo() {
        return codigo;
    }
}
