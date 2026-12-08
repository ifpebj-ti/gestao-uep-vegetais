package com.gestao.uep.services;

import com.gestao.uep.domain.cultivo.ModeloCultivo;
import com.gestao.uep.domain.cultivo.ModeloCultivoRepository;
import com.gestao.uep.domain.cultivo.dto.AtualizarModeloCultivoDTO;
import com.gestao.uep.domain.cultivo.dto.ModeloCultivoDTO;
import com.gestao.uep.domain.usuario.Usuario;
import com.gestao.uep.domain.usuario.UsuarioRole;
import com.gestao.uep.domain.usuario.Uep;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

@Service
public class ModeloCultivoService {

    private final ModeloCultivoRepository repository;
    private final CanteiroAuthorizationService authorizationService;

    public ModeloCultivoService(
            ModeloCultivoRepository repository,
            CanteiroAuthorizationService authorizationService
    ) {
        this.repository = repository;
        this.authorizationService = authorizationService;
    }

    @Transactional(readOnly = true)
    public List<ModeloCultivoDTO> listarAtivos(Usuario usuario) {
        if (usuario == null || !usuario.isEnabled() || usuario.getRole() == UsuarioRole.ADMIN) {
            throw new AccessDeniedException("Usuario nao possui acesso aos modelos de cultivo das UEPs");
        }

        if (usuario.getRole() == UsuarioRole.PROFESSOR) {
            if (!Uep.valida(usuario.getUep())) {
                return List.of();
            }
            return listar(repository.findAllByUepInAndAtivoTrueOrderByCulturaAscVariedadeAsc(
                    List.of(usuario.getUep())));
        }

        if (usuario.getRole() == UsuarioRole.ALUNO) {
            List<String> ueps = authorizationService.uepsDoAluno(usuario);
            return ueps.isEmpty()
                    ? List.of()
                    : listar(repository.findAllByUepInAndAtivoTrueOrderByCulturaAscVariedadeAsc(ueps));
        }
        throw new AccessDeniedException("Usuario nao possui acesso aos modelos de cultivo das UEPs");
    }

    @Transactional
    public ModeloCultivoDTO criar(AtualizarModeloCultivoDTO dados, Usuario usuario) {
        String uep = authorizationService.uepParaCriacao(usuario, dados.uep());
        exigirCategoriaECiclo(dados);
        ModeloCultivo modelo = new ModeloCultivo();
        preencher(modelo, dados, usuario);
        modelo.setUep(uep);
        return ModeloCultivoDTO.from(repository.save(modelo));
    }

    @Transactional
    public ModeloCultivoDTO atualizar(UUID id, AtualizarModeloCultivoDTO dados, Usuario usuario) {
        authorizationService.exigirProfessor(usuario);
        if (usuario == null || !Uep.valida(usuario.getUep())) {
            throw new AccessDeniedException("Professor sem UEP persistida");
        }
        ModeloCultivo modelo = repository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Modelo de cultivo nao encontrado"));
        authorizationService.exigirModelo(modelo, usuario);
        exigirCategoriaECiclo(dados);
        preencher(modelo, dados, usuario);
        return ModeloCultivoDTO.from(repository.save(modelo));
    }

    private List<ModeloCultivoDTO> listar(List<ModeloCultivo> modelos) {
        return modelos.stream().map(ModeloCultivoDTO::from).toList();
    }

    private void preencher(ModeloCultivo modelo, AtualizarModeloCultivoDTO dados, Usuario usuario) {
        modelo.setCultura(dados.cultura().trim());
        modelo.setVariedade(dados.variedade() == null ? null : dados.variedade().trim());
        if (dados.categoria() != null) {
            if (dados.categoria().isBlank()) {
                throw new IllegalArgumentException("A categoria da cultura e obrigatoria");
            }
            modelo.setCategoria(dados.categoria().trim());
        }
        if (dados.cicloDias() != null) {
            modelo.setCicloDias(dados.cicloDias());
        }
        exigirCategoriaECiclo(modelo);
        modelo.setEspacamentoLinhasM(dados.espacamentoLinhasM());
        modelo.setEspacamentoPlantasM(dados.espacamentoPlantasM());
        modelo.setProdutividadeKgPorPlanta(dados.produtividadeKgPorPlanta());
        modelo.setPesoMedioKgPorUnidade(dados.pesoMedioKgPorUnidade());
        modelo.setPesoMedioKgPorPlanta(dados.pesoMedioKgPorPlanta());
        modelo.setUnidadeProducao(dados.unidadeProducao());
        modelo.setFatorAproveitamento(dados.fatorAproveitamento());
        modelo.setAtivo(dados.ativo() == null || dados.ativo());
        modelo.setAtualizadoPor(usuario);
    }

    private void exigirCategoriaECiclo(AtualizarModeloCultivoDTO dados) {
        if (dados.categoria() == null || dados.categoria().isBlank()) {
            throw new IllegalArgumentException("A categoria da cultura e obrigatoria");
        }
        if (dados.cicloDias() == null || dados.cicloDias() < 1 || dados.cicloDias() > 730) {
            throw new IllegalArgumentException("O ciclo da cultura deve estar entre 1 e 730 dias");
        }
    }

    private void exigirCategoriaECiclo(ModeloCultivo modelo) {
        if (modelo.getCategoria() == null || modelo.getCategoria().isBlank()) {
            throw new IllegalArgumentException("A categoria da cultura e obrigatoria");
        }
        if (modelo.getCicloDias() == null || modelo.getCicloDias() < 1 || modelo.getCicloDias() > 730) {
            throw new IllegalArgumentException("O ciclo da cultura deve estar entre 1 e 730 dias");
        }
    }
}
