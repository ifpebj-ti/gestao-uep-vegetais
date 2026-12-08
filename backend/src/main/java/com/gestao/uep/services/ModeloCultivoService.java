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

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class ModeloCultivoService {

    private static final int ESCALA_DECIMAL_MODELO = 4;

    private final ModeloCultivoRepository repository;
    private final CanteiroAuthorizationService authorizationService;
    private final AuditoriaService auditoria;

    public ModeloCultivoService(
            ModeloCultivoRepository repository,
            CanteiroAuthorizationService authorizationService,
            AuditoriaService auditoria
    ) {
        this.repository = repository;
        this.authorizationService = authorizationService;
        this.auditoria = auditoria;
    }

    @Transactional(readOnly = true)
    public List<ModeloCultivoDTO> listarAtivos(Usuario usuario) {
        if (authorizationService.eAdmin(usuario)) {
            return listar(repository.findAllByAtivoTrueOrderByCulturaAscVariedadeAsc());
        }

        if (usuario != null && usuario.getRole() == UsuarioRole.PROFESSOR) {
            if (!Uep.valida(usuario.getUep())) return List.of();
            return listar(repository.findAllByUepInAndAtivoTrueOrderByCulturaAscVariedadeAsc(
                    List.of(usuario.getUep())));
        }

        if (usuario != null && usuario.getRole() == UsuarioRole.ALUNO) {
            List<String> ueps = authorizationService.uepsDoAluno(usuario);
            return ueps.isEmpty()
                    ? List.of()
                    : listar(repository.findAllByUepInAndAtivoTrueOrderByCulturaAscVariedadeAsc(ueps));
        }
        return List.of();
    }

    @Transactional
    public ModeloCultivoDTO criar(AtualizarModeloCultivoDTO dados, Usuario usuario) {
        String uep = authorizationService.uepParaCriacao(usuario, dados.uep());
        exigirCategoriaECiclo(dados);
        if (dados.versao() != null) {
            throw new IllegalArgumentException("Não informe uma versão ao criar um modelo de cultivo");
        }
        repository.bloquearCriacaoPorIdentidade(uep, dados.cultura(), dados.variedade());
        ModeloCultivo existente = repository.findByIdentidade(uep, dados.cultura(), dados.variedade()).orElse(null);
        if (existente != null) {
            if (mesmosDadosDeCriacao(existente, dados, uep)) return ModeloCultivoDTO.from(existente);
            throw conflito("Já existe um modelo de cultivo com esta cultura e variedade");
        }
        ModeloCultivo modelo = new ModeloCultivo();
        preencher(modelo, dados, usuario);
        modelo.setUep(uep);
        ModeloCultivo salvo = repository.save(modelo);
        auditoria.registrar(usuario, "modelo_cultivo.criado", "modelo_cultivo", salvo.getId().toString(),
                null, estadoModelo(salvo), "SUCESSO");
        return ModeloCultivoDTO.from(salvo);
    }

    @Transactional
    public ModeloCultivoDTO atualizar(UUID id, AtualizarModeloCultivoDTO dados, Usuario usuario) {
        authorizationService.exigirProfessor(usuario);
        if (!authorizationService.eAdmin(usuario)
                && (usuario == null || !Uep.valida(usuario.getUep()))) {
            throw new AccessDeniedException("Professor sem UEP persistida");
        }
        ModeloCultivo modelo = repository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Modelo de cultivo nao encontrado"));
        authorizationService.exigirModelo(modelo, usuario);
        if (dados.versao() == null) {
            throw new IllegalArgumentException("Informe a versão atual do modelo de cultivo");
        }
        if (!dados.versao().equals(modelo.getVersao())) {
            throw conflito("O modelo de cultivo foi alterado por outra sessão; recarregue os dados antes de salvar");
        }
        exigirCategoriaECiclo(dados);
        Map<String, Object> antes = estadoModelo(modelo);
        preencher(modelo, dados, usuario);
        ModeloCultivo salvo = repository.save(modelo);
        Map<String, Object> depois = estadoModelo(salvo);
        if (!antes.equals(depois)) {
            auditoria.registrar(usuario, "modelo_cultivo.atualizado", "modelo_cultivo", id.toString(),
                    antes, depois, "SUCESSO");
        }
        return ModeloCultivoDTO.from(salvo);
    }

    private Map<String, Object> estadoModelo(ModeloCultivo modelo) {
        Map<String, Object> estado = new LinkedHashMap<>();
        estado.put("uep", modelo.getUep());
        estado.put("cultura", modelo.getCultura());
        estado.put("variedade", modelo.getVariedade());
        estado.put("categoria", modelo.getCategoria());
        estado.put("cicloDias", modelo.getCicloDias());
        estado.put("espacamentoLinhasM", decimalParaAuditoria(modelo.getEspacamentoLinhasM()));
        estado.put("espacamentoPlantasM", decimalParaAuditoria(modelo.getEspacamentoPlantasM()));
        estado.put("produtividadeKgPorPlanta", decimalParaAuditoria(modelo.getProdutividadeKgPorPlanta()));
        estado.put("pesoMedioKgPorUnidade", decimalParaAuditoria(modelo.getPesoMedioKgPorUnidade()));
        estado.put("pesoMedioKgPorPlanta", decimalParaAuditoria(modelo.getPesoMedioKgPorPlanta()));
        estado.put("unidadeProducao", modelo.getUnidadeProducao());
        estado.put("fatorAproveitamento", decimalParaAuditoria(modelo.getFatorAproveitamento()));
        estado.put("ativo", modelo.isAtivo());
        return estado;
    }

    private BigDecimal decimalParaAuditoria(BigDecimal valor) {
        return valor == null ? null : valor.setScale(ESCALA_DECIMAL_MODELO, RoundingMode.HALF_UP);
    }

    private boolean mesmosDadosDeCriacao(ModeloCultivo existente, AtualizarModeloCultivoDTO dados, String uep) {
        return existente.getUep().equals(uep)
                && normalizar(existente.getCultura()).equals(normalizar(dados.cultura()))
                && normalizar(existente.getVariedade()).equals(normalizar(dados.variedade()))
                && existente.getCategoria().equals(dados.categoria().trim())
                && existente.getCicloDias().equals(dados.cicloDias())
                && mesmoDecimal(existente.getEspacamentoLinhasM(), dados.espacamentoLinhasM())
                && mesmoDecimal(existente.getEspacamentoPlantasM(), dados.espacamentoPlantasM())
                && mesmoDecimal(existente.getProdutividadeKgPorPlanta(), dados.produtividadeKgPorPlanta())
                && mesmoDecimal(existente.getPesoMedioKgPorUnidade(), dados.pesoMedioKgPorUnidade())
                && mesmoDecimal(existente.getPesoMedioKgPorPlanta(), dados.pesoMedioKgPorPlanta())
                && existente.getUnidadeProducao() == dados.unidadeProducao()
                && mesmoDecimal(existente.getFatorAproveitamento(), dados.fatorAproveitamento())
                && existente.isAtivo() == (dados.ativo() == null || dados.ativo());
    }

    private String normalizar(String valor) {
        return valor == null ? "" : apararEspacosAscii(valor).toLowerCase(java.util.Locale.ROOT);
    }

    private String apararEspacosAscii(String valor) {
        int inicio = 0;
        int fim = valor.length();
        while (inicio < fim && espacoAscii(valor.charAt(inicio))) inicio++;
        while (fim > inicio && espacoAscii(valor.charAt(fim - 1))) fim--;
        return valor.substring(inicio, fim);
    }

    private boolean espacoAscii(char caractere) {
        return caractere == ' ' || caractere >= '\t' && caractere <= '\r';
    }

    private boolean mesmoDecimal(BigDecimal atual, BigDecimal informado) {
        return atual == null ? informado == null : informado != null && atual.compareTo(informado) == 0;
    }

    private org.springframework.web.server.ResponseStatusException conflito(String mensagem) {
        return new org.springframework.web.server.ResponseStatusException(
                org.springframework.http.HttpStatus.CONFLICT, mensagem);
    }

    private List<ModeloCultivoDTO> listar(List<ModeloCultivo> modelos) {
        return modelos.stream().map(ModeloCultivoDTO::from).toList();
    }

    private void preencher(ModeloCultivo modelo, AtualizarModeloCultivoDTO dados, Usuario usuario) {
        modelo.setCultura(apararEspacosAscii(dados.cultura()));
        modelo.setVariedade(dados.variedade() == null ? null : apararEspacosAscii(dados.variedade()));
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
