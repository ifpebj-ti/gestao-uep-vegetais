package com.gestao.uep.services;

import com.gestao.uep.domain.canteiro.Canteiro;
import com.gestao.uep.domain.canteiro.CanteiroResponsavelRepository;
import com.gestao.uep.domain.cultivo.ModeloCultivo;
import com.gestao.uep.domain.usuario.Usuario;
import com.gestao.uep.domain.usuario.UsuarioRole;
import com.gestao.uep.domain.usuario.Uep;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class CanteiroAuthorizationService {

    private final CanteiroResponsavelRepository responsavelRepository;
    private final AlunoUepVinculoService vinculoService;

    @Autowired
    public CanteiroAuthorizationService(
            CanteiroResponsavelRepository responsavelRepository,
            AlunoUepVinculoService vinculoService
    ) {
        this.responsavelRepository = responsavelRepository;
        this.vinculoService = vinculoService;
    }

    public CanteiroAuthorizationService(CanteiroResponsavelRepository responsavelRepository) {
        this(responsavelRepository, new AlunoUepVinculoService(responsavelRepository, null));
    }

    public boolean eAdmin(Usuario usuario) {
        return usuario != null && usuario.getRole() == UsuarioRole.ADMIN;
    }

    public boolean eProfessor(Usuario usuario) {
        return usuario != null && usuario.getRole() == UsuarioRole.PROFESSOR;
    }

    public boolean podeEditar(Canteiro canteiro, Usuario usuario) {
        return podeLer(canteiro, usuario)
                && ((eProfessor(usuario) && mesmaUep(canteiro.getUep(), usuario.getUep()))
                || responsavelDoCanteiro(canteiro, usuario));
    }

    public boolean podeLer(Canteiro canteiro, Usuario usuario) {
        if (canteiro == null || usuario == null || eAdmin(usuario)) return false;
        if (usuario.getRole() == UsuarioRole.PROFESSOR) {
            return mesmaUep(canteiro.getUep(), usuario.getUep());
        }
        return responsavelDoCanteiro(canteiro, usuario);
    }

    public void exigirLeitura(Canteiro canteiro, Usuario usuario) {
        if (!podeLer(canteiro, usuario)) {
            throw new AccessDeniedException("Usuario nao possui acesso a este canteiro");
        }
    }

    public boolean eProfessorOlericultura(Usuario usuario) {
        return eProfessor(usuario) && Uep.OLERICULTURA.equals(usuario.getUep()) && usuario.isEnabled();
    }

    public void exigirLeituraOlericultura(Usuario usuario) {
        boolean professor = eProfessorOlericultura(usuario);
        boolean aluno = usuario != null
                && usuario.getRole() == UsuarioRole.ALUNO
                && usuario.isEnabled()
                && (Uep.OLERICULTURA.equals(usuario.getUep())
                || uepsDoAluno(usuario).contains(Uep.OLERICULTURA));
        if (!professor && !aluno) {
            throw new AccessDeniedException("Usuario nao possui acesso a UEP Olericultura");
        }
    }

    public boolean podeVisualizarLayout(Usuario usuario) {
        if (usuario == null || !usuario.isEnabled() || usuario.getRole() != UsuarioRole.ALUNO) {
            return false;
        }
        List<String> ueps = uepsDoAluno(usuario);
        return Uep.OLERICULTURA.equals(usuario.getUep())
                || (ueps != null && ueps.contains(Uep.OLERICULTURA));
    }

    public boolean podeVisualizarLayout(Canteiro canteiro, Usuario usuario) {
        return canteiro != null
                && Uep.OLERICULTURA.equals(canteiro.getUep())
                && podeVisualizarLayout(usuario);
    }

    public void exigirGestaoOlericultura(Usuario usuario) {
        if (!eProfessorOlericultura(usuario)) {
            throw new AccessDeniedException(
                    "Somente professores ativos vinculados a UEP Olericultura podem gerenciar este recurso");
        }
    }

    public void exigirEdicao(Canteiro canteiro, Usuario usuario) {
        if (!podeEditar(canteiro, usuario)) {
            throw new AccessDeniedException("Usuario nao possui permissao para editar este canteiro");
        }
    }

    public boolean podeEntregar(Canteiro canteiro, Usuario usuario) {
        return canteiro != null
                && usuario != null
                && usuario.isEnabled()
                && responsavelDoCanteiro(canteiro, usuario);
    }

    public void exigirEntrega(Canteiro canteiro, Usuario usuario) {
        if (!podeEntregar(canteiro, usuario)) {
            throw new AccessDeniedException("Somente aluno responsavel pode entregar a ficha");
        }
    }

    /**
     * Aprovação pedagógica de fichas de campo é restrita exclusivamente a PROFESSOR
     * autorizado na UEP do canteiro. ADMIN não possui acesso pedagógico nem pode aprovar fichas.
     */
    public boolean podeAprovarDocente(Canteiro canteiro, Usuario usuario) {
        return canteiro != null
                && usuario != null
                && usuario.isEnabled()
                && usuario.getId() != null
                && usuario.getRole() == UsuarioRole.PROFESSOR
                && mesmaUep(canteiro.getUep(), usuario.getUep());
    }

    public void exigirAprovacaoDocente(Canteiro canteiro, Usuario usuario) {
        if (!podeAprovarDocente(canteiro, usuario)) {
            throw new AccessDeniedException("Somente professor autorizado da UEP pode aprovar a ficha");
        }
    }

    public void exigirAdministracao(Canteiro canteiro, Usuario usuario) {
        if (usuario == null || usuario.getRole() != UsuarioRole.PROFESSOR
                || !mesmaUep(canteiro == null ? null : canteiro.getUep(), usuario.getUep())) {
            throw new AccessDeniedException("Usuario nao possui permissao administrativa para este canteiro");
        }
    }

    public boolean podeVincularAluno(Canteiro canteiro, Usuario aluno, Usuario operador) {
        if (canteiro == null || !Uep.valida(canteiro.getUep())
                || aluno == null || aluno.getRole() != UsuarioRole.ALUNO
                || aluno.getId() == null || !aluno.isEnabled()) {
            return false;
        }
        if (operador == null || operador.getRole() != UsuarioRole.PROFESSOR
                || !mesmaUep(canteiro.getUep(), operador.getUep())) {
            return false;
        }
        return vinculoService.possuiVinculoCompativelComUep(aluno.getId(), canteiro.getUep());
    }

    public void exigirModelo(ModeloCultivo modelo, Usuario usuario) {
        if (modelo == null || usuario == null
                || usuario.getRole() != UsuarioRole.PROFESSOR
                || !mesmaUep(modelo.getUep(), usuario.getUep())) {
            throw new AccessDeniedException("Usuario nao possui acesso a este modelo de cultivo");
        }
    }

    public void exigirProfessor(Usuario usuario) {
        if (!eProfessor(usuario)) {
            throw new AccessDeniedException("Somente professores podem administrar equipes de canteiros");
        }
    }

    public String uepParaCriacao(Usuario usuario, String uepInformada) {
        exigirProfessor(usuario);
        if (!Uep.valida(usuario.getUep())) {
            throw new AccessDeniedException("Professor sem UEP persistida");
        }
        return usuario.getUep();
    }

    public List<String> uepsDoAluno(Usuario usuario) {
        if (usuario == null || usuario.getRole() != UsuarioRole.ALUNO || usuario.getId() == null) {
            return List.of();
        }
        return vinculoService.uepsDoAluno(usuario.getId());
    }

    private boolean responsavelDoCanteiro(Canteiro canteiro, Usuario usuario) {
        return usuario.getRole() == UsuarioRole.ALUNO
                && usuario.getId() != null
                && responsavelRepository.existsByCanteiroIdAndUsuarioId(canteiro.getId(), usuario.getId());
    }

    private boolean mesmaUep(String recursoUep, String usuarioUep) {
        return Uep.valida(recursoUep) && recursoUep.equals(usuarioUep);
    }
}
