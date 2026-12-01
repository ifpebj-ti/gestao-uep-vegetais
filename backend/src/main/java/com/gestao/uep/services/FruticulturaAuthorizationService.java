package com.gestao.uep.services;

import com.gestao.uep.domain.fruticultura.QuadraPomar;
import com.gestao.uep.domain.fruticultura.QuadraPomarResponsavelRepository;
import com.gestao.uep.domain.usuario.Usuario;
import com.gestao.uep.domain.usuario.UsuarioRole;
import com.gestao.uep.domain.usuario.Uep;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class FruticulturaAuthorizationService {

    private final QuadraPomarResponsavelRepository responsavelRepository;

    public FruticulturaAuthorizationService(QuadraPomarResponsavelRepository responsavelRepository) {
        this.responsavelRepository = responsavelRepository;
    }

    public boolean eAdmin(Usuario usuario) {
        return usuario != null && usuario.getRole() == UsuarioRole.ADMIN;
    }

    public boolean eProfessorFruticultura(Usuario usuario) {
        return usuario != null
                && usuario.getRole() == UsuarioRole.PROFESSOR
                && Uep.FRUTICULTURA.equals(usuario.getUep());
    }

    public boolean eUsuarioFruticultura(Usuario usuario) {
        return eAdmin(usuario) || (usuario != null && Uep.FRUTICULTURA.equals(usuario.getUep()));
    }

    public boolean podeLer(QuadraPomar quadra, Usuario usuario) {
        if (quadra == null || !quadra.isAtivo() || usuario == null) return false;
        if (eAdmin(usuario)) return true;
        if (!Uep.FRUTICULTURA.equals(usuario.getUep())) return false;
        if (usuario.getRole() == UsuarioRole.PROFESSOR) return true;
        return usuario.getRole() == UsuarioRole.ALUNO
                && usuario.getId() != null
                && responsavelRepository.existsByQuadraIdAndUsuarioId(quadra.getId(), usuario.getId());
    }

    public boolean podeEditar(QuadraPomar quadra, Usuario usuario) {
        return quadra != null && quadra.isAtivo() && (eAdmin(usuario) || eProfessorFruticultura(usuario));
    }

    public void exigirLeitura(QuadraPomar quadra, Usuario usuario) {
        if (!podeLer(quadra, usuario)) {
            throw new AccessDeniedException("Usuario nao possui acesso a esta quadra de Fruticultura");
        }
    }

    public void exigirEdicao(QuadraPomar quadra, Usuario usuario) {
        if (!podeEditar(quadra, usuario)) {
            throw new AccessDeniedException("Usuario nao possui permissao para editar o Pomar");
        }
    }

    public void exigirLeituraFruticultura(Usuario usuario) {
        if (!eUsuarioFruticultura(usuario)) {
            throw new AccessDeniedException("Usuario nao possui acesso a UEP Fruticultura");
        }
    }

    public void exigirEdicaoFruticultura(Usuario usuario) {
        if (!eAdmin(usuario) && !eProfessorFruticultura(usuario)) {
            throw new AccessDeniedException("Somente professores de Fruticultura ou ADMIN podem editar este recurso");
        }
    }

    public List<String> quadraIdsDoAluno(Usuario usuario) {
        if (usuario == null || usuario.getRole() != UsuarioRole.ALUNO || usuario.getId() == null) {
            return List.of();
        }
        return responsavelRepository.findQuadraIdsByUsuarioId(usuario.getId());
    }
}
