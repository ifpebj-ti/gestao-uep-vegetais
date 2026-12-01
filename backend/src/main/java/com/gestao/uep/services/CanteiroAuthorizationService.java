package com.gestao.uep.services;

import com.gestao.uep.domain.canteiro.Canteiro;
import com.gestao.uep.domain.canteiro.CanteiroResponsavelRepository;
import com.gestao.uep.domain.cultivo.ModeloCultivo;
import com.gestao.uep.domain.usuario.Usuario;
import com.gestao.uep.domain.usuario.UsuarioRole;
import com.gestao.uep.domain.usuario.Uep;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class CanteiroAuthorizationService {

    private final CanteiroResponsavelRepository responsavelRepository;

    public CanteiroAuthorizationService(CanteiroResponsavelRepository responsavelRepository) {
        this.responsavelRepository = responsavelRepository;
    }

    public boolean eAdmin(Usuario usuario) {
        return usuario != null && usuario.getRole() == UsuarioRole.ADMIN;
    }

    public boolean eProfessor(Usuario usuario) {
        return usuario != null
                && (usuario.getRole() == UsuarioRole.PROFESSOR || eAdmin(usuario));
    }

    public boolean podeEditar(Canteiro canteiro, Usuario usuario) {
        return podeLer(canteiro, usuario)
                && (eAdmin(usuario)
                || (eProfessor(usuario) && mesmaUep(canteiro.getUep(), usuario.getUep()))
                || responsavelDoCanteiro(canteiro, usuario));
    }

    public boolean podeLer(Canteiro canteiro, Usuario usuario) {
        if (canteiro == null || usuario == null) return false;
        if (eAdmin(usuario)) return true;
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

    public void exigirEdicao(Canteiro canteiro, Usuario usuario) {
        if (!podeEditar(canteiro, usuario)) {
            throw new AccessDeniedException("Usuario nao possui permissao para editar este canteiro");
        }
    }

    public void exigirAdministracao(Canteiro canteiro, Usuario usuario) {
        if (!eAdmin(usuario)
                && (usuario == null || usuario.getRole() != UsuarioRole.PROFESSOR
                || !mesmaUep(canteiro == null ? null : canteiro.getUep(), usuario.getUep()))) {
            throw new AccessDeniedException("Usuario nao possui permissao administrativa para este canteiro");
        }
    }

    public boolean podeVincularAluno(Canteiro canteiro, Usuario aluno, Usuario operador) {
        if (aluno == null || aluno.getRole() != UsuarioRole.ALUNO || aluno.getId() == null) {
            return false;
        }
        if (eAdmin(operador)) return true;
        if (operador == null || operador.getRole() != UsuarioRole.PROFESSOR
                || !mesmaUep(canteiro == null ? null : canteiro.getUep(), operador.getUep())) {
            return false;
        }
        return !responsavelRepository.existsByUsuarioId(aluno.getId())
                || responsavelRepository.existsByUsuarioIdAndUep(aluno.getId(), canteiro.getUep());
    }

    public void exigirModelo(ModeloCultivo modelo, Usuario usuario) {
        if (modelo == null || usuario == null
                || (!eAdmin(usuario) && (usuario.getRole() != UsuarioRole.PROFESSOR
                || !mesmaUep(modelo.getUep(), usuario.getUep())))) {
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
        if (eAdmin(usuario)) {
            return Uep.exigirValida(uepInformada);
        }
        if (!Uep.valida(usuario.getUep())) {
            throw new AccessDeniedException("Professor sem UEP persistida");
        }
        return usuario.getUep();
    }

    public List<String> uepsDoAluno(Usuario usuario) {
        if (usuario == null || usuario.getRole() != UsuarioRole.ALUNO || usuario.getId() == null) {
            return List.of();
        }
        return responsavelRepository.findUepsByUsuarioId(usuario.getId());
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
