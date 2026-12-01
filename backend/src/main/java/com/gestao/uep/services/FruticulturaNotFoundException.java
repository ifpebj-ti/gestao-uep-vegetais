package com.gestao.uep.services;

public class FruticulturaNotFoundException extends RuntimeException {

    public FruticulturaNotFoundException(String recurso, Object id) {
        super(recurso + " nao encontrado: " + id);
    }
}
