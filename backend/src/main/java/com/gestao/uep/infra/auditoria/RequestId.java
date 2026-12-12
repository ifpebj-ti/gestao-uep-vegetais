package com.gestao.uep.infra.auditoria;

import java.util.UUID;
import java.util.regex.Pattern;

public final class RequestId {

    public static final String HEADER = "X-Request-Id";
    public static final String MDC_KEY = "requestId";

    private static final Pattern UUID_PATTERN =
            Pattern.compile("[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}", Pattern.CASE_INSENSITIVE);

    private RequestId() {
    }

    public static String validarOuGerar(String valor) {
        return valor != null && UUID_PATTERN.matcher(valor).matches()
                ? valor
                : UUID.randomUUID().toString();
    }
}
