package com.gestao.uep.controllers;

import com.gestao.uep.infra.auditoria.RequestId;
import org.slf4j.MDC;

public record ApiErrorResponse(String codigo, String erro, String requestId) {

    public static ApiErrorResponse of(String codigo, String erro) {
        return new ApiErrorResponse(codigo, erro, MDC.get(RequestId.MDC_KEY));
    }
}
