package com.gestao.uep.domain.usuario.dto;

/** Mantém a forma dos erros dos endpoints de autenticação. */
public record RespostaErroAutenticacaoDTO(String codigo, String erro) implements RespostaAutenticacaoDTO {
}
