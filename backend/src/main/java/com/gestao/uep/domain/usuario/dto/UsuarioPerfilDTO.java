package com.gestao.uep.domain.usuario.dto;

import com.gestao.uep.domain.usuario.Usuario;
import com.gestao.uep.domain.usuario.UsuarioRole;

import java.util.UUID;

/**
 * DTO que representa o perfil autoritativo do usuário retornado por GET /api/auth/me.
 * Retorna exclusivamente informações consolidadas da entidade persistida no banco.
 */
public record UsuarioPerfilDTO(
        UUID id,
        String nome,
        String email,
        UsuarioRole role,
        String uep,
        boolean trocaSenhaObrigatoria
) {
    public static UsuarioPerfilDTO from(Usuario usuario) {
        return new UsuarioPerfilDTO(
                usuario.getId(),
                usuario.getNome(),
                usuario.getEmail(),
                usuario.getRole(),
                usuario.getUep(),
                usuario.isTrocaSenhaObrigatoria()
        );
    }
}
