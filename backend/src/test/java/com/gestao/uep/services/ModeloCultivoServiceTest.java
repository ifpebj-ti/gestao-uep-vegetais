package com.gestao.uep.services;

import com.gestao.uep.domain.cultivo.ModeloCultivo;
import com.gestao.uep.domain.cultivo.ModeloCultivoRepository;
import com.gestao.uep.domain.cultivo.UnidadeProducao;
import com.gestao.uep.domain.cultivo.dto.AtualizarModeloCultivoDTO;
import com.gestao.uep.domain.usuario.Usuario;
import com.gestao.uep.domain.usuario.UsuarioRole;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ModeloCultivoServiceTest {

    @Mock
    private ModeloCultivoRepository repository;

    @Mock
    private CanteiroAuthorizationService authorizationService;

    @Mock
    private AuditoriaService auditoria;

    @Test
    void listaModelosSomenteDaUepDoProfessor() {
        ModeloCultivo modelo = modelo();
        when(repository.findAllByUepInAndAtivoTrueOrderByCulturaAscVariedadeAsc(List.of("olericultura")))
                .thenReturn(List.of(modelo));

        List<?> resultado = service().listarAtivos(professor());

        assertThat(resultado).hasSize(1);
        verify(repository).findAllByUepInAndAtivoTrueOrderByCulturaAscVariedadeAsc(List.of("olericultura"));
    }

    @Test
    void adminListaModelosDasDuasUeps() {
        Usuario admin = new Usuario("Admin", "admin@ifpe.edu.br", "hash", UsuarioRole.ADMIN);
        when(authorizationService.eAdmin(admin)).thenReturn(true);
        when(repository.findAllByAtivoTrueOrderByCulturaAscVariedadeAsc()).thenReturn(List.of(modelo()));

        assertThat(service().listarAtivos(admin)).hasSize(1);
        verify(repository).findAllByAtivoTrueOrderByCulturaAscVariedadeAsc();
    }

    @Test
    void criaModeloValido() {
        Usuario professor = professor();
        when(authorizationService.uepParaCriacao(professor, null)).thenReturn("olericultura");
        when(repository.save(any(ModeloCultivo.class))).thenAnswer(invocation -> {
            ModeloCultivo modelo = invocation.getArgument(0);
            modelo.setId(UUID.randomUUID());
            return modelo;
        });

        var resultado = service().criar(dadosCriacao("Alface", "Folhosa", 45), professor);

        assertThat(resultado.cultura()).isEqualTo("Alface");
        assertThat(resultado.categoria()).isEqualTo("Folhosa");
        assertThat(resultado.cicloDias()).isEqualTo(45);
        assertThat(resultado.ativo()).isTrue();
        verify(authorizationService).uepParaCriacao(professor, null);
        var ordem = inOrder(repository);
        ordem.verify(repository).bloquearCriacaoPorIdentidade("olericultura", "Alface", "Lisa");
        ordem.verify(repository).findByIdentidade("olericultura", "Alface", "Lisa");
        verify(auditoria).registrar(professor, "modelo_cultivo.criado", "modelo_cultivo", resultado.id().toString(),
                null, estadoEsperado("Alface", "Folhosa", 45, new BigDecimal("0.2000")), "SUCESSO");
    }

    @Test
    void adminCriaModeloComUepExplicitamenteInformada() {
        Usuario admin = new Usuario("Admin", "admin@ifpe.edu.br", "hash", UsuarioRole.ADMIN);
        when(authorizationService.uepParaCriacao(admin, "fruticultura")).thenReturn("fruticultura");
        when(repository.save(any(ModeloCultivo.class))).thenAnswer(invocation -> {
            ModeloCultivo modelo = invocation.getArgument(0);
            modelo.setId(UUID.randomUUID());
            return modelo;
        });

        var resultado = service().criar(dadosCriacao("Manga", "Fruta", 120, "fruticultura"), admin);

        assertThat(resultado.uep()).isEqualTo("fruticultura");
    }

    @Test
    void atualizaModeloExistente() {
        UUID id = UUID.randomUUID();
        ModeloCultivo modelo = modelo();
        Usuario professor = professor();
        when(repository.findById(id)).thenReturn(Optional.of(modelo));
        when(repository.save(modelo)).thenReturn(modelo);

        var resultado = service().atualizar(id, dados("Cenoura", "Raiz", 90), professor);

        assertThat(resultado.cultura()).isEqualTo("Cenoura");
        assertThat(modelo.getVariedade()).isEqualTo("Lisa");
        assertThat(modelo.getCicloDias()).isEqualTo(90);
        verify(authorizationService).exigirProfessor(professor);
        verify(authorizationService).exigirModelo(modelo, professor);
        verify(auditoria).registrar(professor, "modelo_cultivo.atualizado", "modelo_cultivo", id.toString(),
                estadoEsperado("Alface", "Folhosa", 30, null),
                estadoEsperado("Cenoura", "Raiz", 90, new BigDecimal("0.2000")), "SUCESSO");
    }

    @Test
    void atualizacaoIdenticaComOutraEscalaDecimalNaoGeraEvento() {
        UUID id = UUID.randomUUID();
        ModeloCultivo modelo = modelo();
        modelo.setProdutividadeKgPorPlanta(new BigDecimal("0.2000"));
        modelo.setEspacamentoLinhasM(new BigDecimal("0.3000"));
        when(repository.findById(id)).thenReturn(Optional.of(modelo));
        when(repository.save(modelo)).thenReturn(modelo);

        service().atualizar(id, dados(" Alface ", " Folhosa ", 30), professor());

        verify(repository).save(modelo);
        verifyNoInteractions(auditoria);
    }

    @Test
    void atualizacaoAuditaEspacamentoNaEscalaPersistida() {
        UUID id = UUID.randomUUID();
        Usuario professor = professor();
        ModeloCultivo modelo = modelo();
        modelo.setProdutividadeKgPorPlanta(new BigDecimal("0.2000"));
        when(repository.findById(id)).thenReturn(Optional.of(modelo));
        when(repository.save(modelo)).thenReturn(modelo);

        var abaixoDoLimite = service().atualizar(id, dadosComEspacamentoLinhas("0.300049"), professor);
        assertThat(abaixoDoLimite.espacamentoLinhasM()).isEqualTo(new BigDecimal("0.300049"));
        verifyNoInteractions(auditoria);

        var noLimite = service().atualizar(id, dadosComEspacamentoLinhas("0.30005"), professor);
        assertThat(noLimite.espacamentoLinhasM()).isEqualTo(new BigDecimal("0.30005"));
        Map<String, Object> antes = estadoEsperado("Alface", "Folhosa", 30, new BigDecimal("0.2000"));
        Map<String, Object> depois = new LinkedHashMap<>(antes);
        depois.put("espacamentoLinhasM", new BigDecimal("0.3001"));
        verify(auditoria).registrar(professor, "modelo_cultivo.atualizado", "modelo_cultivo", id.toString(),
                antes, depois, "SUCESSO");
    }

    @Test
    void repeticaoDeCriacaoComMesmoConteudoRetornaModeloExistente() {
        Usuario professor = professor();
        ModeloCultivo existente = modelo();
        existente.setCicloDias(45);
        existente.setProdutividadeKgPorPlanta(new BigDecimal("0.20"));
        when(authorizationService.uepParaCriacao(professor, null)).thenReturn("olericultura");
        when(repository.findByIdentidade("olericultura", "Alface", "Lisa"))
                .thenReturn(Optional.of(existente));

        var resultado = service().criar(dadosCriacao("Alface", "Folhosa", 45), professor);

        assertThat(resultado.id()).isEqualTo(existente.getId());
        var ordem = inOrder(repository);
        ordem.verify(repository).bloquearCriacaoPorIdentidade("olericultura", "Alface", "Lisa");
        ordem.verify(repository).findByIdentidade("olericultura", "Alface", "Lisa");
        verify(repository, never()).save(any(ModeloCultivo.class));
        verifyNoInteractions(auditoria);
    }

    @Test
    void edicaoComVersaoAntigaRetornaConflitoSemSalvar() {
        UUID id = UUID.randomUUID();
        ModeloCultivo existente = modelo();
        when(repository.findById(id)).thenReturn(Optional.of(existente));
        AtualizarModeloCultivoDTO antiga = new AtualizarModeloCultivoDTO(
                "Cenoura", "Lisa", "Raiz", 90, new BigDecimal("0.30"), new BigDecimal("0.30"),
                new BigDecimal("0.20"), null, new BigDecimal("0.20"), UnidadeProducao.KG,
                BigDecimal.ONE, true, null, 1L);

        assertThatThrownBy(() -> service().atualizar(id, antiga, professor()))
                .isInstanceOf(org.springframework.web.server.ResponseStatusException.class)
                .hasMessageContaining("alterado por outra sessão");
        verify(repository, never()).save(any(ModeloCultivo.class));
        verifyNoInteractions(auditoria);
    }

    @Test
    void adminAtualizaModeloDeQualquerUepSemUepPropria() {
        UUID id = UUID.randomUUID();
        ModeloCultivo modelo = modelo();
        modelo.setUep("fruticultura");
        Usuario admin = new Usuario("Admin", "admin@ifpe.edu.br", "hash", UsuarioRole.ADMIN);
        when(authorizationService.eAdmin(admin)).thenReturn(true);
        when(repository.findById(id)).thenReturn(Optional.of(modelo));
        when(repository.save(modelo)).thenReturn(modelo);

        var resultado = service().atualizar(id, dados("Manga", "Fruta", 120), admin);

        assertThat(resultado.cultura()).isEqualTo("Manga");
        assertThat(resultado.uep()).isEqualTo("fruticultura");
        verify(authorizationService).exigirProfessor(admin);
        verify(authorizationService).exigirModelo(modelo, admin);
    }

    @Test
    void alunoNaoConsultaRepositorioAoTentarAtualizarModelo() {
        UUID id = UUID.randomUUID();
        Usuario aluno = new Usuario("Aluno", "aluno@discente.ifpe.edu.br", "hash", UsuarioRole.ALUNO);
        doThrow(new org.springframework.security.access.AccessDeniedException("negado"))
                .when(authorizationService).exigirProfessor(aluno);

        assertThatThrownBy(() -> service().atualizar(id, dados("Alface", "Folhosa", 45), aluno))
                .isInstanceOf(org.springframework.security.access.AccessDeniedException.class);
        verify(repository, never()).findById(any());
        verify(repository, never()).save(any());
    }

    @Test
    void professorSemUepNaoConsultaRepositorioAoTentarAtualizarModelo() {
        UUID id = UUID.randomUUID();
        Usuario professorSemUep = new Usuario("Professor", "professor@ifpe.edu.br", "hash", UsuarioRole.PROFESSOR);

        assertThatThrownBy(() -> service().atualizar(id, dados("Alface", "Folhosa", 45), professorSemUep))
                .isInstanceOf(org.springframework.security.access.AccessDeniedException.class)
                .hasMessageContaining("UEP");
        verify(authorizationService).exigirProfessor(professorSemUep);
        verify(repository, never()).findById(any());
        verify(repository, never()).save(any());
    }

    @Test
    void alunoListaApenasModelosDasUepsVinculadas() {
        Usuario aluno = new Usuario("Aluno", "aluno@discente.ifpe.edu.br", "hash", UsuarioRole.ALUNO);
        when(authorizationService.uepsDoAluno(aluno)).thenReturn(List.of("olericultura"));
        when(repository.findAllByUepInAndAtivoTrueOrderByCulturaAscVariedadeAsc(List.of("olericultura")))
                .thenReturn(List.of(modelo()));

        assertThat(service().listarAtivos(aluno)).hasSize(1);
        verify(repository).findAllByUepInAndAtivoTrueOrderByCulturaAscVariedadeAsc(List.of("olericultura"));
    }

    @Test
    void alunoSemVinculosRecebeListaVaziaDeModelos() {
        Usuario aluno = new Usuario("Aluno", "aluno@discente.ifpe.edu.br", "hash", UsuarioRole.ALUNO);
        when(authorizationService.uepsDoAluno(aluno)).thenReturn(List.of());

        assertThat(service().listarAtivos(aluno)).isEmpty();
        verify(repository, never()).findAllByUepInAndAtivoTrueOrderByCulturaAscVariedadeAsc(any());
    }

    @Test
    void rejeitaCategoriaAusenteOuCicloInvalido() {
        assertThatThrownBy(() -> service().criar(dados("Alface", "", 45), professor()))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("categoria");
        assertThatThrownBy(() -> service().criar(dados("Alface", "Folhosa", 0), professor()))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("ciclo");
    }

    @Test
    void rejeitaModeloInexistente() {
        UUID id = UUID.randomUUID();
        when(repository.findById(id)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service().atualizar(id, dados("Alface", "Folhosa", 45), professor()))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("nao encontrado");
    }

    @Test
    void professorNaoAtualizaModeloDeOutraUep() {
        UUID id = UUID.randomUUID();
        ModeloCultivo modelo = modelo();
        modelo.setUep("fruticultura");
        Usuario professor = professor();
        when(repository.findById(id)).thenReturn(Optional.of(modelo));
        org.mockito.Mockito.doThrow(new org.springframework.security.access.AccessDeniedException("negado"))
                .when(authorizationService).exigirModelo(modelo, professor);

        assertThatThrownBy(() -> service().atualizar(id, dados("Alface", "Folhosa", 45), professor))
                .isInstanceOf(org.springframework.security.access.AccessDeniedException.class);
    }

    private ModeloCultivoService service() {
        return new ModeloCultivoService(repository, authorizationService, auditoria);
    }

    private Map<String, Object> estadoEsperado(String cultura, String categoria, int ciclo, BigDecimal produtividade) {
        Map<String, Object> estado = new LinkedHashMap<>(Map.of(
                "cultura", cultura, "variedade", "Lisa", "categoria", categoria, "uep", "olericultura",
                "cicloDias", ciclo, "espacamentoLinhasM", new BigDecimal("0.3000"),
                "espacamentoPlantasM", new BigDecimal("0.3000"), "pesoMedioKgPorPlanta", new BigDecimal("0.2000"),
                "unidadeProducao", UnidadeProducao.KG, "fatorAproveitamento", new BigDecimal("1.0000")
        ));
        estado.put("ativo", true);
        estado.put("produtividadeKgPorPlanta", produtividade);
        estado.put("pesoMedioKgPorUnidade", null);
        return estado;
    }

    private ModeloCultivo modelo() {
        ModeloCultivo modelo = new ModeloCultivo();
        modelo.setCultura("Alface");
        modelo.setVariedade("Lisa");
        modelo.setCategoria("Folhosa");
        modelo.setCicloDias(30);
        modelo.setEspacamentoLinhasM(new BigDecimal("0.30"));
        modelo.setEspacamentoPlantasM(new BigDecimal("0.30"));
        modelo.setPesoMedioKgPorPlanta(new BigDecimal("0.20"));
        modelo.setUnidadeProducao(UnidadeProducao.KG);
        modelo.setFatorAproveitamento(BigDecimal.ONE);
        modelo.setAtivo(true);
        modelo.setUep("olericultura");
        modelo.setVersao(0L);
        return modelo;
    }

    private AtualizarModeloCultivoDTO dados(String cultura, String categoria, int ciclo) {
        return dados(cultura, categoria, ciclo, null);
    }

    private AtualizarModeloCultivoDTO dados(String cultura, String categoria, int ciclo, String uep) {
        return new AtualizarModeloCultivoDTO(
                cultura, "Lisa", categoria, ciclo,
                new BigDecimal("0.30"), new BigDecimal("0.30"),
                new BigDecimal("0.20"), null, new BigDecimal("0.20"),
                UnidadeProducao.KG, BigDecimal.ONE, true, uep, 0L
        );
    }

    private AtualizarModeloCultivoDTO dadosComEspacamentoLinhas(String espacamento) {
        return new AtualizarModeloCultivoDTO(
                "Alface", "Lisa", "Folhosa", 30, new BigDecimal(espacamento), new BigDecimal("0.30"),
                new BigDecimal("0.20"), null, new BigDecimal("0.20"), UnidadeProducao.KG, BigDecimal.ONE, true, null, 0L
        );
    }

    private AtualizarModeloCultivoDTO dadosCriacao(String cultura, String categoria, int ciclo) {
        return dadosCriacao(cultura, categoria, ciclo, null);
    }

    private AtualizarModeloCultivoDTO dadosCriacao(String cultura, String categoria, int ciclo, String uep) {
        return new AtualizarModeloCultivoDTO(
                cultura, "Lisa", categoria, ciclo,
                new BigDecimal("0.30"), new BigDecimal("0.30"),
                new BigDecimal("0.20"), null, new BigDecimal("0.20"),
                UnidadeProducao.KG, BigDecimal.ONE, true, uep, null
        );
    }

    private Usuario professor() {
        Usuario professor = new Usuario("Professor", "professor@ifpe.edu.br", "hash", UsuarioRole.PROFESSOR);
        professor.alterarUep("olericultura");
        return professor;
    }
}
