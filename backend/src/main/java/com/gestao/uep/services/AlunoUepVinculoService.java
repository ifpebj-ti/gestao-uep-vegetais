package com.gestao.uep.services;

import com.gestao.uep.domain.canteiro.CanteiroResponsavelRepository;
import com.gestao.uep.domain.fruticultura.QuadraPomarResponsavelRepository;
import com.gestao.uep.domain.turma.TurmaRepository;
import com.gestao.uep.domain.usuario.Uep;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/**
 * Politica centralizada de vinculos persistidos de alunos entre UEPs
 * (Olericultura/canteiros e Fruticultura/quadras do pomar).
 */
@Service
public class AlunoUepVinculoService {

    private final CanteiroResponsavelRepository canteiroResponsavelRepository;
    private final QuadraPomarResponsavelRepository quadraResponsavelRepository;
    private final TurmaRepository turmaRepository;

    public AlunoUepVinculoService(
            CanteiroResponsavelRepository canteiroResponsavelRepository,
            QuadraPomarResponsavelRepository quadraResponsavelRepository
    ) {
        this(canteiroResponsavelRepository, quadraResponsavelRepository, null);
    }

    @Autowired
    public AlunoUepVinculoService(
            CanteiroResponsavelRepository canteiroResponsavelRepository,
            QuadraPomarResponsavelRepository quadraResponsavelRepository,
            TurmaRepository turmaRepository
    ) {
        this.canteiroResponsavelRepository = canteiroResponsavelRepository;
        this.quadraResponsavelRepository = quadraResponsavelRepository;
        this.turmaRepository = turmaRepository;
    }

    public boolean possuiVinculoCompativelComUep(UUID alunoId, String uepDestino) {
        if (alunoId == null || !Uep.valida(uepDestino)) {
            return false;
        }
        return !possuiVinculoEmOutraUep(alunoId, uepDestino);
    }

    public boolean possuiVinculoEmOutraUep(UUID alunoId, String uepDestino) {
        if (alunoId == null || !Uep.valida(uepDestino)) {
            return true;
        }
        if (canteiroResponsavelRepository.existsByUsuarioIdAndUepNot(alunoId, uepDestino)) {
            return true;
        }
        if (!Uep.FRUTICULTURA.equals(uepDestino)
                && quadraResponsavelRepository != null
                && quadraResponsavelRepository.existsByUsuarioIdAndQuadraAtivoTrue(alunoId)) {
            return true;
        }
        return false;
    }

    public List<String> uepsDoAluno(UUID alunoId) {
        if (alunoId == null) {
            return List.of();
        }
        Set<String> ueps = new LinkedHashSet<>(canteiroResponsavelRepository.findUepsByUsuarioId(alunoId));
        if (quadraResponsavelRepository != null
                && quadraResponsavelRepository.existsByUsuarioIdAndQuadraAtivoTrue(alunoId)) {
            ueps.add(Uep.FRUTICULTURA);
        }
        if (turmaRepository != null) {
            for (String uepTurma : turmaRepository.findUepsByAlunoId(alunoId)) {
                if (Uep.valida(uepTurma)) {
                    ueps.add(uepTurma);
                }
            }
        }
        return List.copyOf(ueps);
    }
}
