package com.gestao.uep.domain.usuario.dto;

import com.gestao.uep.domain.usuario.UsuarioRole;

/** Contrato comum das respostas de login com e sem desafio MFA. */
public interface RespostaAutenticacaoDTO {

    default String token() {
        return null;
    }

    default UsuarioRole role() {
        return null;
    }
}
