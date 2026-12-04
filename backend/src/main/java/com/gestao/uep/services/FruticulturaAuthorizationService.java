package com.gestao.uep.services;

import com.gestao.uep.domain.fruticultura.QuadraPomar;
import com.gestao.uep.domain.fruticultura.QuadraPomarResponsavelRepository;
import com.gestao.uep.domain.usuario.Uep;
import com.gestao.uep.domain.usuario.Usuario;
import com.gestao.uep.domain.usuario.UsuarioRole;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class FruticulturaAuthorizationService {

    private final QuadraPomarResponsavelRepository responsavelRepository;
    private final AlunoUepVinculoService vinculoService;

    public FruticulturaAuthorizationService(
            QuadraPomarResponsavelRepository responsavelRepository,
            AlunoUepVinculoService vinculoService
    ) {
        this.responsavelRepository = responsavelRepository;
        this.vinculoService = vinculoService;
    }

    public boolean eAdmin(Usuario usuario) {
        return usuario != null && usuario.isEnabled() && usuario.getRole() == UsuarioRole.ADMIN;
    }

    public boolean eProfessorFruticultura(Usuario usuario) {
        return usuario != null
                && usuario.isEnabled()
                && usuario.getRole() == UsuarioRole.PROFESSOR
                && Uep.FRUTICULTURA.equals(usuario.getUep());
    }

    public boolean eAlunoComVinculoFruticultura(Usuario usuario) {
        return usuario != null
                && usuario.isEnabled()
                && usuario.getRole() == UsuarioRole.ALUNO
                && usuario.getId() != null
                && responsavelRepository.existsByUsuarioIdAndQuadraAtivoTrue(usuario.getId());
    }

    public boolean podeAcessarPomar(Usuario usuario) {
        return eAdmin(usuario) || eProfessorFruticultura(usuario) || eAlunoComVinculoFruticultura(usuario);
    }

    public boolean podeLer(QuadraPomar quadra, Usuario usuario) {
        if (quadra == null || !quadra.isAtivo() || usuario == null || !usuario.isEnabled()) return false;
        if (eAdmin(usuario) || eProfessorFruticultura(usuario)) return true;
        return usuario.getRole() == UsuarioRole.ALUNO
                && usuario.getId() != null
                && responsavelRepository.existsByQuadraIdAndUsuarioIdAndQuadraAtivoTrue(
                        quadra.getId(), usuario.getId());
    }

    public boolean podeEditar(QuadraPomar quadra, Usuario usuario) {
        return quadra != null && quadra.isAtivo() && (eAdmin(usuario) || eProfessorFruticultura(usuario));
    }

    public boolean podeVincularAluno(Usuario aluno, Usuario operador) {
        if (!eAdmin(operador) && !eProfessorFruticultura(operador)) {
            return false;
        }
        if (aluno == null || aluno.getRole() != UsuarioRole.ALUNO
                || aluno.getId() == null || !aluno.isEnabled()) {
            return false;
        }
        return vinculoService.possuiVinculoCompativelComUep(aluno.getId(), Uep.FRUTICULTURA);
    }

    public void exigirAcessoLeituraPomar(Usuario usuario) {
        if (!podeAcessarPomar(usuario)) {
            throw new AccessDeniedException("Usuario nao possui acesso a UEP Fruticultura");
        }
    }

    /**
     * Valida acesso por quadraId ANTES de buscar a entidade no banco,
     * impedindo enumeracao de IDs por usuarios sem acesso ou alunos sem vinculo.
     */
    public void exigirAcessoQuadraPorId(String quadraId, Usuario usuario) {
        exigirAcessoLeituraPomar(usuario);
        if (eAdmin(usuario) || eProfessorFruticultura(usuario)) {
            return;
        }
        if (quadraId == null || quadraId.isBlank()
                || !responsavelRepository.existsByQuadraIdAndUsuarioIdAndQuadraAtivoTrue(
                        quadraId, usuario.getId())) {
            throw new AccessDeniedException("Usuario nao possui acesso a esta quadra de Fruticultura");
        }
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

    /**
     * Sala de Equipamentos: restrita explicitamente a Professor de Fruticultura e ADMIN.
     */
    public void exigirAcessoEquipamentos(Usuario usuario) {
        if (!eAdmin(usuario) && !eProfessorFruticultura(usuario)) {
            throw new AccessDeniedException(
                    "Somente professores de Fruticultura ou ADMIN podem acessar a Sala de Equipamentos");
        }
    }

    public void exigirEdicaoFruticultura(Usuario usuario) {
        if (!eAdmin(usuario) && !eProfessorFruticultura(usuario)) {
            throw new AccessDeniedException("Somente professores de Fruticultura ou ADMIN podem editar este recurso");
        }
    }

    public List<String> quadraIdsDoAluno(Usuario usuario) {
        if (usuario == null || !usuario.isEnabled()
                || usuario.getRole() != UsuarioRole.ALUNO || usuario.getId() == null) {
            return List.of();
        }
        return responsavelRepository.findQuadraIdsByUsuarioId(usuario.getId());
    }
}
