package com.gestao.uep.services;

import com.gestao.uep.domain.canteiro.Canteiro;
import com.gestao.uep.domain.canteiro.CanteiroResponsavelRepository;
import com.gestao.uep.domain.cultivo.ModeloCultivo;
import com.gestao.uep.domain.usuario.Uep;
import com.gestao.uep.domain.usuario.Usuario;
import com.gestao.uep.domain.usuario.UsuarioRole;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;

import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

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
        return usuario != null && usuario.isEnabled() && usuario.getRole() == UsuarioRole.ADMIN;
    }

    /**
     * Apenas professores ativos possuem perfil docente.
     * ADMIN nao possui acesso transversal as UEPs.
     */
    public boolean eProfessor(Usuario usuario) {
        return usuario != null
                && usuario.isEnabled()
                && usuario.getRole() == UsuarioRole.PROFESSOR;
    }

    /**
     * Verifica se o usuario autenticado e um professor ativo formalmente vinculado a UEP informada.
     */
    public boolean eProfessorDaUep(Usuario usuario, String uep) {
        return eProfessor(usuario)
                && Uep.valida(uep)
                && uep.equals(usuario.getUep());
    }

    public boolean eProfessorOlericultura(Usuario usuario) {
        return eProfessorDaUep(usuario, Uep.OLERICULTURA);
    }

    public boolean eAlunoOlericultura(Usuario usuario) {
        if (usuario == null || !usuario.isEnabled()
                || usuario.getRole() != UsuarioRole.ALUNO
                || usuario.getId() == null) {
            return false;
        }
        if (Uep.FRUTICULTURA.equals(usuario.getUep())) {
            return false;
        }
        if (Uep.OLERICULTURA.equals(usuario.getUep())) {
            return true;
        }
        return responsavelRepository.existsByUsuarioIdAndUep(usuario.getId(), Uep.OLERICULTURA);
    }

    /**
     * Valida acesso de leitura ao modulo da UEP Olericultura ANTES de consultar recursos,
     * permitindo exclusivamente professores ativos da Olericultura e alunos da Olericultura.
     * Professores de Fruticultura, ADMIN e contas desabilitadas recebem 403.
     */
    public void exigirLeituraOlericultura(Usuario usuario) {
        if (!eProfessorOlericultura(usuario) && !eAlunoOlericultura(usuario)) {
            throw new AccessDeniedException("Usuario nao possui acesso a UEP Olericultura");
        }
    }

    /**
     * Valida permissao de gestao do layout, terreno e responsaveis da UEP Olericultura
     * ANTES de consultar recursos. Exclusivo de professores ativos vinculados a Olericultura.
     */
    public void exigirGestaoOlericultura(Usuario usuario) {
        if (!eProfessorOlericultura(usuario)) {
            throw new AccessDeniedException(
                    "Somente professores ativos vinculados a UEP Olericultura podem gerenciar este recurso");
        }
    }

    /**
     * Valida acesso a ficha/historico de um canteiro por ID ANTES da busca de existencia,
     * impedindo enumeracao de IDs por perfis nao autorizados ou alunos nao vinculados.
     */
    public void exigirAcessoFichaPorId(String canteiroId, Usuario usuario) {
        exigirLeituraOlericultura(usuario);
        if (eProfessorOlericultura(usuario)) {
            return;
        }
        if (canteiroId == null || canteiroId.isBlank()
                || !responsavelRepository.existsByCanteiroIdAndUsuarioIdAndCanteiroAtivoTrueAndUep(
                        canteiroId, usuario.getId(), Uep.OLERICULTURA)) {
            throw new AccessDeniedException("Usuario nao possui acesso a este canteiro");
        }
    }

    public boolean podeEditar(Canteiro canteiro, Usuario usuario) {
        return podeLer(canteiro, usuario)
                && (eProfessorDaUep(usuario, canteiro.getUep())
                || responsavelDoCanteiro(canteiro, usuario));
    }

    public boolean podeLer(Canteiro canteiro, Usuario usuario) {
        if (canteiro == null || !canteiro.isAtivo() || usuario == null || !usuario.isEnabled()) {
            return false;
        }
        if (usuario.getRole() == UsuarioRole.PROFESSOR) {
            return eProfessorDaUep(usuario, canteiro.getUep());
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
        if (canteiro == null || !canteiro.isAtivo()
                || !eProfessorDaUep(usuario, canteiro.getUep())) {
            throw new AccessDeniedException("Usuario nao possui permissao administrativa para este canteiro");
        }
    }

    public boolean podeVincularAluno(Canteiro canteiro, Usuario aluno, Usuario operador) {
        if (canteiro == null || !canteiro.isAtivo() || !Uep.valida(canteiro.getUep())
                || aluno == null || aluno.getRole() != UsuarioRole.ALUNO
                || aluno.getId() == null || !aluno.isEnabled()) {
            return false;
        }
        if (!eProfessorDaUep(operador, canteiro.getUep())) {
            return false;
        }
        if (aluno.getUep() != null && !canteiro.getUep().equals(aluno.getUep())) {
            return false;
        }
        return vinculoService.possuiVinculoCompativelComUep(aluno.getId(), canteiro.getUep());
    }

    public void exigirModelo(ModeloCultivo modelo, Usuario usuario) {
        if (modelo == null || !eProfessorDaUep(usuario, modelo.getUep())) {
            throw new AccessDeniedException("Usuario nao possui acesso a este modelo de cultivo");
        }
    }

    public void exigirProfessor(Usuario usuario) {
        if (!eProfessorDaUep(usuario, usuario != null ? usuario.getUep() : null)) {
            throw new AccessDeniedException(
                    "Somente professores ativos vinculados a UEP podem realizar esta operacao");
        }
    }

    public String uepParaCriacao(Usuario usuario, String uepInformada) {
        exigirProfessor(usuario);
        return usuario.getUep();
    }

    public List<String> uepsDoAluno(Usuario usuario) {
        if (usuario == null || !usuario.isEnabled()
                || usuario.getRole() != UsuarioRole.ALUNO
                || usuario.getId() == null) {
            return List.of();
        }
        Set<String> ueps = new LinkedHashSet<>();
        if (Uep.valida(usuario.getUep())) {
            ueps.add(usuario.getUep());
        }
        ueps.addAll(vinculoService.uepsDoAluno(usuario.getId()));
        return List.copyOf(ueps);
    }

    private boolean responsavelDoCanteiro(Canteiro canteiro, Usuario usuario) {
        return usuario.isEnabled()
                && usuario.getRole() == UsuarioRole.ALUNO
                && usuario.getId() != null
                && responsavelRepository.existsByCanteiroIdAndUsuarioIdAndCanteiroAtivoTrue(
                        canteiro.getId(), usuario.getId());
    }
}
