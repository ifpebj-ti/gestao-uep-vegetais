package com.gestao.uep.infra.auditoria;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.servlet.HandlerMapping;

import java.io.IOException;
import java.util.concurrent.TimeUnit;

@Component
// Executa apos ServerHttpObservationFilter (HIGHEST_PRECEDENCE + 1) para registrar traceId/spanId no MDC.
@Order(Ordered.HIGHEST_PRECEDENCE + 2)
public class RequestIdFilter extends OncePerRequestFilter {

    private static final Logger log = LoggerFactory.getLogger(RequestIdFilter.class);

    @Override
    protected void doFilterInternal(
            HttpServletRequest request, HttpServletResponse response, FilterChain filterChain
    ) throws ServletException, IOException {
        String requestId = RequestId.validarOuGerar(request.getHeader(RequestId.HEADER));
        long inicio = System.nanoTime();
        MDC.put(RequestId.MDC_KEY, requestId);

        boolean completou = false;
        try {
            response.setHeader(RequestId.HEADER, requestId);
            filterChain.doFilter(request, response);
            completou = true;
        } finally {
            try {
                int status = response.getStatus();
                if (!completou && !response.isCommitted() && status < 400) {
                    status = HttpServletResponse.SC_INTERNAL_SERVER_ERROR;
                }
                log.atInfo()
                        .addKeyValue("method", request.getMethod())
                        .addKeyValue("route", rota(request))
                        .addKeyValue("status", status)
                        .addKeyValue("durationMs", TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - inicio))
                        .log("Requisição HTTP concluída");
            } finally {
                MDC.remove(RequestId.MDC_KEY);
            }
        }
    }

    private String rota(HttpServletRequest request) {
        // O padrão do controller omite parâmetros do caminho e conteúdo da requisição.
        Object padrao = request.getAttribute(HandlerMapping.BEST_MATCHING_PATTERN_ATTRIBUTE);
        return padrao == null ? "UNMAPPED" : padrao.toString();
    }
}
