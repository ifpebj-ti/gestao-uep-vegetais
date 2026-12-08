package com.gestao.uep.services;

import com.gestao.uep.domain.canteiro.Canteiro;
import com.gestao.uep.domain.canteiro.CanteiroRepository;
import com.gestao.uep.domain.canteiro.CanteiroResponsavel;
import com.gestao.uep.domain.canteiro.CanteiroResponsavelRepository;
import com.gestao.uep.domain.canteiro.AlteracaoFichaCampo;
import com.gestao.uep.domain.canteiro.FichaCampo;
import com.gestao.uep.domain.canteiro.FichaCampoRepository;
import com.gestao.uep.domain.canteiro.HistoricoFichaCampo;
import com.gestao.uep.domain.canteiro.HistoricoFichaCampoRepository;
import com.gestao.uep.domain.canteiro.TerrenoUep;
import com.gestao.uep.domain.canteiro.TerrenoUepRepository;
import com.gestao.uep.domain.canteiro.TipoCanteiro;
import com.gestao.uep.domain.canteiro.TipoFormatoTerreno;
import com.gestao.uep.domain.canteiro.dto.AlunoResumoDTO;
import com.gestao.uep.domain.canteiro.dto.AtualizarCanteiroDTO;
import com.gestao.uep.domain.canteiro.dto.AtualizarFichaCampoDTO;
import com.gestao.uep.domain.canteiro.dto.AtualizarTerrenoUepDTO;
import com.gestao.uep.domain.canteiro.dto.CriarCanteiroDTO;
import com.gestao.uep.domain.canteiro.dto.HistoricoFichaCampoDTO;
import com.gestao.uep.domain.canteiro.dto.PosicaoCanteiroDTO;
import com.gestao.uep.domain.canteiro.dto.ResponsaveisDTO;
import com.gestao.uep.domain.usuario.Usuario;
import com.gestao.uep.domain.usuario.UsuarioRepository;
import com.gestao.uep.domain.usuario.UsuarioRole;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InOrder;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.aop.framework.ProxyFactory;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionStatus;
import org.springframework.transaction.annotation.AnnotationTransactionAttributeSource;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.interceptor.TransactionInterceptor;
import org.springframework.transaction.support.SimpleTransactionStatus;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class CanteiroServiceTest {

    @Mock private CanteiroRepository canteiroRepository;
    @Mock private CanteiroResponsavelRepository responsavelRepository;
    @Mock private FichaCampoRepository fichaRepository;
    @Mock private UsuarioRepository usuarioRepository;
    @Mock private CanteiroAuthorizationService authorizationService;
    @Mock private PrevisaoColheitaService previsaoColheitaService;
    @Mock private FichaCampoHistoricoService historicoService;
    @Mock private HistoricoFichaCampoRepository historicoRepository;
    @Mock private TerrenoUepRepository terrenoRepository;

    private Canteiro canteiro;
    private TerrenoUep terrenoPadrao;
    private CanteiroService service;

    @BeforeEach
    void setUp() {
        canteiro = new Canteiro("canteiro-01", "C01", "Canteiro 01");
        terrenoPadrao = new TerrenoUep(
                "olericultura",
                "UEP Vegetais - Olericultura",
                new BigDecimal("32.00"),
                new BigDecimal("60.00"),
                new BigDecimal("-14.50"),
                new BigDecimal("-19.00"),
                new BigDecimal("0.50"),
                TipoFormatoTerreno.RETANGULAR
        );
        service = new CanteiroService(canteiroRepository, responsavelRepository, fichaRepository,
                usuarioRepository, authorizationService, previsaoColheitaService,
                historicoService, historicoRepository, terrenoRepository);
        lenient().when(canteiroRepository.findById("canteiro-01")).thenReturn(Optional.of(canteiro));
        lenient().when(terrenoRepository.findById("olericultura")).thenReturn(Optional.of(terrenoPadrao));
    }

    @Test
    void atualizacaoCapturaSnapshotPersistidoAntesDaMutacaoESalvaHistoricoDepoisDaFicha() {
        FichaCampo persistida = new FichaCampo(canteiro);
        persistida.setCultura("Alface");
        when(fichaRepository.findByCanteiroId("canteiro-01")).thenReturn(Optional.of(persistida));
        when(fichaRepository.save(any(FichaCampo.class))).thenAnswer(call -> call.getArgument(0));
        when(historicoService.snapshot(persistida)).thenReturn(java.util.Map.of("cultura", "Alface"));
        Usuario autora = professor();
        AtualizarFichaCampoDTO dados = dados("Batata");

        service.atualizarFicha("canteiro-01", dados, autora);

        InOrder ordem = inOrder(historicoService, fichaRepository);
        ordem.verify(historicoService).snapshot(persistida);
        ordem.verify(fichaRepository).save(persistida);
        ordem.verify(historicoService).registrarDiferencas(
                java.util.Map.of("cultura", "Alface"), persistida, autora);
        assertThat(persistida.getCultura()).isEqualTo("Batata");
    }

    @Test
    void alunoResponsavelNaoPodeForjarAprovacaoOuParecerDocente() {
        FichaCampo persistida = new FichaCampo(canteiro);
        persistida.setStatusEntrega("entregue");
        when(fichaRepository.findByCanteiroId("canteiro-01")).thenReturn(Optional.of(persistida));
        Usuario aluno = new Usuario("Aluno", "aluno@discente.ifpe.edu.br", "hash", UsuarioRole.ALUNO);
        AtualizarFichaCampoDTO tentativa = new AtualizarFichaCampoDTO(
                null, null, null, "Conteudo alterado", null, null, null, null,
                null, null, null, null, "aprovado", "2026-12-05", true,
                "2026-12-05", "Parecer forjado", null, null, null);

        assertThatThrownBy(() -> service.atualizarFicha("canteiro-01", tentativa, aluno))
                .isInstanceOf(AccessDeniedException.class)
                .hasMessage("O payload altera a data de entrega ou campos de avaliação fora das permissões do aluno");

        assertThat(persistida.getCultura()).isNull();
        assertThat(persistida.getStatusEntrega()).isEqualTo("entregue");
        assertThat(persistida.isVistoAssinado()).isFalse();
        assertThat(persistida.getDataVisto()).isNull();
        assertThat(persistida.getParecer()).isNull();
        verify(fichaRepository, never()).save(any(FichaCampo.class));
        verify(historicoRepository, never()).save(any(HistoricoFichaCampo.class));
    }

    @Test
    void edicaoDeConteudoDoAlunoInvalidaVistoAnteriorSemPermitirForjarOutro() {
        FichaCampo persistida = new FichaCampo(canteiro);
        persistida.setCultura("Cultura antiga");
        persistida.setStatusEntrega("aprovado");
        persistida.setVistoAssinado(true);
        persistida.setDataVisto("2026-12-01");
        persistida.setParecer("Aprovado pelo professor");
        when(fichaRepository.findByCanteiroId("canteiro-01")).thenReturn(Optional.of(persistida));
        when(fichaRepository.save(any(FichaCampo.class))).thenAnswer(call -> call.getArgument(0));
        when(historicoService.snapshot(persistida)).thenAnswer(call -> java.util.Map.of(
                "cultura", persistida.getCultura(),
                "statusEntrega", persistida.getStatusEntrega(),
                "vistoAssinado", persistida.isVistoAssinado(),
                "dataVisto", persistida.getDataVisto(),
                "parecer", persistida.getParecer()));
        Usuario aluno = new Usuario("Aluno", "aluno@discente.ifpe.edu.br", "hash", UsuarioRole.ALUNO);
        AtualizarFichaCampoDTO dados = new AtualizarFichaCampoDTO(
                null, null, null, "Cultura corrigida", null, null, null, null,
                null, null, null, null, "aprovado", null, true,
                "2026-12-01", "Aprovado pelo professor", null, null, null);

        service.atualizarFicha("canteiro-01", dados, aluno);

        assertThat(persistida.getCultura()).isEqualTo("Cultura corrigida");
        assertThat(persistida.getStatusEntrega()).isEqualTo("entregue");
        assertThat(persistida.isVistoAssinado()).isFalse();
        assertThat(persistida.getDataVisto()).isNull();
        assertThat(persistida.getParecer()).isNull();
        verify(fichaRepository).save(persistida);
    }

    @Test
    void alunoNaoPodeEnviarAprovadoComEspacosOuStatusArbitrario() {
        FichaCampo persistida = new FichaCampo(canteiro);
        persistida.setCultura("Alface");
        persistida.setStatusEntrega("entregue");
        when(fichaRepository.findByCanteiroId("canteiro-01")).thenReturn(Optional.of(persistida));
        Usuario aluno = new Usuario("Aluno", "aluno@discente.ifpe.edu.br", "hash", UsuarioRole.ALUNO);

        for (String statusInvalido : List.of(" aprovado ", "APROVADO", "forjado", "   ")) {
            AtualizarFichaCampoDTO tentativa = new AtualizarFichaCampoDTO(
                    null, null, null, "Alteracao rejeitada", null, null, null, null,
                    null, null, null, null, statusInvalido, null, null,
                    null, null, null, null, null);

            assertThatThrownBy(() -> service.atualizarFicha("canteiro-01", tentativa, aluno))
                    .isInstanceOf(AccessDeniedException.class);
        }

        assertThat(persistida.getCultura()).isEqualTo("Alface");
        assertThat(persistida.getStatusEntrega()).isEqualTo("entregue");
        verify(fichaRepository, never()).save(any(FichaCampo.class));
        verify(historicoRepository, never()).save(any(HistoricoFichaCampo.class));
    }

    @Test
    void alunoPodeEnviarStatusPermitidoComNormalizacaoEPreservarAprovacaoSemAlterarConteudo() {
        FichaCampo persistida = new FichaCampo(canteiro);
        persistida.setCultura("Alface");
        persistida.setStatusEntrega("pendente");
        when(fichaRepository.findByCanteiroId("canteiro-01")).thenReturn(Optional.of(persistida));
        when(fichaRepository.save(any(FichaCampo.class))).thenAnswer(call -> call.getArgument(0));
        when(historicoService.snapshot(persistida)).thenAnswer(call -> java.util.Map.of(
                "cultura", persistida.getCultura(),
                "statusEntrega", persistida.getStatusEntrega()));
        Usuario aluno = new Usuario("Aluno", "aluno@discente.ifpe.edu.br", "hash", UsuarioRole.ALUNO);

        AtualizarFichaCampoDTO entrega = new AtualizarFichaCampoDTO(
                null, null, null, "Alface", null, null, null, null,
                null, null, null, null, " ENTREGUE ", null, null,
                null, null, null, null, null);
        service.atualizarFicha("canteiro-01", entrega, aluno);
        assertThat(persistida.getStatusEntrega()).isEqualTo("entregue");

        persistida.setStatusEntrega("aprovado");
        persistida.setVistoAssinado(true);
        persistida.setDataVisto("2026-12-06");
        persistida.setParecer("Validado");
        AtualizarFichaCampoDTO semAlteracao = new AtualizarFichaCampoDTO(
                null, null, null, "Alface", null, null, null, null,
                null, null, null, null, "aprovado", null, true,
                "2026-12-06", "Validado", null, null, null);
        service.atualizarFicha("canteiro-01", semAlteracao, aluno);

        assertThat(persistida.getStatusEntrega()).isEqualTo("aprovado");
        assertThat(persistida.isVistoAssinado()).isTrue();
        assertThat(persistida.getDataVisto()).isEqualTo("2026-12-06");
        assertThat(persistida.getParecer()).isEqualTo("Validado");
    }

    @Test
    void professorRealizaAvaliacaoDocenteLegitimaEAdminEhNegado() {
        FichaCampo persistida = new FichaCampo(canteiro);
        persistida.setStatusEntrega("entregue");
        when(fichaRepository.findByCanteiroId("canteiro-01")).thenReturn(Optional.of(persistida));
        when(fichaRepository.save(any(FichaCampo.class))).thenAnswer(call -> call.getArgument(0));
        when(historicoService.snapshot(persistida)).thenReturn(java.util.Map.of("statusEntrega", "entregue"));

        AtualizarFichaCampoDTO avaliacaoProfessor = new AtualizarFichaCampoDTO(
                null, null, null, "Alface", null, null, null, null,
                null, null, null, null, "aprovado", "2026-12-05", true,
                "2026-12-06", "Aprovado pelo professor", null, null, null);
        service.atualizarFicha("canteiro-01", avaliacaoProfessor, professor());
        assertThat(persistida.getStatusEntrega()).isEqualTo("aprovado");
        assertThat(persistida.isVistoAssinado()).isTrue();
        assertThat(persistida.getParecer()).isEqualTo("Aprovado pelo professor");

        Usuario admin = new Usuario("Admin", "admin@belojardim.ifpe.edu.br", "hash", UsuarioRole.ADMIN);
        doThrow(new AccessDeniedException("ADMIN nao possui acesso as UEPs"))
                .when(authorizationService).exigirAcessoFichaPorId("canteiro-01", admin);
        AtualizarFichaCampoDTO avaliacaoAdmin = new AtualizarFichaCampoDTO(
                null, null, null, "Alface", null, null, null, null,
                null, null, null, null, "aprovado", "2026-12-05", true,
                "2026-12-06", "Revisado pelo admin", null, null, null);
        assertThatThrownBy(() -> service.atualizarFicha("canteiro-01", avaliacaoAdmin, admin))
                .isInstanceOf(AccessDeniedException.class);
    }

    @Test
    void fichaNovaUsaEstadoInicialComoBaselineEAutorDoPrincipal() {
        when(fichaRepository.findByCanteiroId("canteiro-01")).thenReturn(Optional.empty());
        when(fichaRepository.save(any(FichaCampo.class))).thenAnswer(call -> call.getArgument(0));
        when(historicoService.snapshot(any(FichaCampo.class))).thenAnswer(call -> {
            FichaCampo ficha = call.getArgument(0);
            return java.util.Map.of("statusEntrega", ficha.getStatusEntrega(),
                    "canteiroCodigo", ficha.getCanteiroCodigo());
        });
        Usuario autora = professor();

        service.atualizarFicha("canteiro-01", dados(null), autora);

        ArgumentCaptor<java.util.Map<String, Object>> snapshot = ArgumentCaptor.captor();
        verify(historicoService).registrarDiferencas(snapshot.capture(), any(FichaCampo.class),
                org.mockito.ArgumentMatchers.same(autora));
        assertThat(snapshot.getValue()).containsEntry("statusEntrega", "pendente")
                .containsEntry("canteiroCodigo", "C01");
    }

    @Test
    void falhaAoPersistirHistoricoPropagaEAtualizacaoPermaneceNaTransacao() throws NoSuchMethodException {
        FichaCampo ficha = new FichaCampo(canteiro);
        when(fichaRepository.findByCanteiroId("canteiro-01")).thenReturn(Optional.of(ficha));
        when(fichaRepository.save(any(FichaCampo.class))).thenReturn(ficha);
        org.mockito.Mockito.doThrow(new IllegalStateException("historico indisponivel"))
                .when(historicoService).registrarDiferencas(any(), any(), any());

        PlatformTransactionManager transactionManager = org.mockito.Mockito.mock(PlatformTransactionManager.class);
        TransactionStatus transactionStatus = new SimpleTransactionStatus();
        when(transactionManager.getTransaction(any())).thenReturn(transactionStatus);
        ProxyFactory proxyFactory = new ProxyFactory(service);
        proxyFactory.addAdvice(new TransactionInterceptor(
                (org.springframework.transaction.TransactionManager) transactionManager,
                new AnnotationTransactionAttributeSource()));
        CanteiroService transactionalService = (CanteiroService) proxyFactory.getProxy();

        assertThatThrownBy(() -> transactionalService.atualizarFicha("canteiro-01", dados("Alface"),
                professor()))
                .isInstanceOf(IllegalStateException.class)
                .hasMessage("historico indisponivel");
        verify(transactionManager).rollback(transactionStatus);
        assertThat(CanteiroService.class.getMethod("atualizarFicha", String.class,
                AtualizarFichaCampoDTO.class, Usuario.class).getAnnotation(Transactional.class))
                .isNotNull();
    }

    @Test
    void historicoEhConvertidoComAlteracoesEOrdemMaisRecentePrimeiro() {
        Instant anterior = Instant.parse("2026-01-01T10:00:00Z");
        Instant recente = Instant.parse("2026-01-02T10:00:00Z");
        HistoricoFichaCampo eventoAntigo = evento(anterior, "Alface");
        HistoricoFichaCampo eventoRecente = evento(recente, "Batata");
        when(canteiroRepository.findById("canteiro-01")).thenReturn(Optional.of(canteiro));
        when(historicoRepository.findAllByCanteiroIdOrderByDataHoraDesc("canteiro-01"))
                .thenReturn(List.of(eventoRecente, eventoAntigo));
        Usuario leitora = professor();

        List<HistoricoFichaCampoDTO> resultado = service.buscarHistorico("canteiro-01", leitora);

        assertThat(resultado).extracting(HistoricoFichaCampoDTO::dataHora)
                .containsExactly(recente, anterior);
        assertThat(resultado).extracting(HistoricoFichaCampoDTO::id)
                .containsExactly(eventoRecente.getId(), eventoAntigo.getId());
        assertThat(resultado.getFirst().alteracoes()).singleElement()
                .satisfies(alteracao -> {
                    assertThat(alteracao.campo()).isEqualTo("cultura");
                    assertThat(alteracao.valorAnterior()).isEqualTo("Alface");
                    assertThat(alteracao.valorNovo()).isEqualTo("Batata");
                });
        verify(authorizationService).exigirLeitura(canteiro, leitora);
        verify(historicoRepository).findAllByCanteiroIdOrderByDataHoraDesc("canteiro-01");
    }

    @Test
    void leituraNaoResponsavelEhDelegadaAoServicoDeAutorizacao() {
        when(canteiroRepository.findById("canteiro-01")).thenReturn(Optional.of(canteiro));
        Usuario aluno = new Usuario("Beto", "beto@uep.br", "hash", UsuarioRole.ALUNO);
        org.mockito.Mockito.doThrow(new AccessDeniedException("negado"))
                .when(authorizationService).exigirLeitura(canteiro, aluno);

        assertThatThrownBy(() -> service.buscarHistorico("canteiro-01", aluno))
                .isInstanceOf(AccessDeniedException.class);
        verify(historicoRepository, never()).findAllByCanteiroIdOrderByDataHoraDesc(any());
    }

    @Test
    void professorDeOutraUepNaoConsultaHistorico() {
        Usuario professor = professor();
        org.mockito.Mockito.doThrow(new AccessDeniedException("UEP oposta"))
                .when(authorizationService).exigirLeitura(canteiro, professor);

        assertThatThrownBy(() -> service.buscarHistorico("canteiro-01", professor))
                .isInstanceOf(AccessDeniedException.class);
        verify(historicoRepository, never()).findAllByCanteiroIdOrderByDataHoraDesc(any());
    }

    @Test
    void professorListaCanteirosAtivosComFichaEEquipeAusentes() {
        Usuario professor = professor();
        when(authorizationService.eProfessorOlericultura(professor)).thenReturn(true);
        when(canteiroRepository.findAllByUepAndAtivoTrueOrderByCodigoAsc("olericultura"))
                .thenReturn(List.of(canteiro));
        when(fichaRepository.findAllByCanteiroIdIn(List.of("canteiro-01"))).thenReturn(List.of());
        when(responsavelRepository.findAllByCanteiroIdsWithUsuarios(List.of("canteiro-01")))
                .thenReturn(List.of());

        var resultado = service.listar(professor);

        assertThat(resultado).singleElement()
                .satisfies(resumo -> {
                    assertThat(resumo.codigo()).isEqualTo("C01");
                    assertThat(resumo.statusCiclo()).isEqualTo("Vazio");
                    assertThat(resumo.responsaveis()).isEmpty();
                    assertThat(resumo.posicao()).isNotNull();
                    assertThat(resumo.ativo()).isTrue();
                });
        verify(authorizationService).exigirLeituraOlericultura(professor);
        verify(canteiroRepository).findAllByUepAndAtivoTrueOrderByCodigoAsc("olericultura");
    }

    @Test
    void alunoOlericulturaListaTodosCanteirosAtivosSemExporPiiDeOutrosAlunos() {
        Canteiro segundo = new Canteiro("canteiro-02", "C02", "Canteiro 02");
        UUID alunoId = UUID.randomUUID();
        Usuario aluno = new Usuario(alunoId, "Beto", "beto@uep.br", "hash", null,
                UsuarioRole.ALUNO, true);
        when(authorizationService.eProfessorOlericultura(aluno)).thenReturn(false);
        when(canteiroRepository.findAllByUepAndAtivoTrueOrderByCodigoAsc("olericultura"))
                .thenReturn(List.of(canteiro, segundo));
        when(fichaRepository.findAllByCanteiroIdIn(List.of("canteiro-01", "canteiro-02")))
                .thenReturn(List.of());
        when(responsavelRepository.findCanteiroIdsByUsuarioId(alunoId))
                .thenReturn(List.of("canteiro-01"));

        var resultado = service.listar(aluno);

        assertThat(resultado).extracting(resumo -> resumo.codigo())
                .containsExactly("C01", "C02");
        assertThat(resultado.get(0).responsaveis()).singleElement()
                .extracting(AlunoResumoDTO::id).isEqualTo(alunoId);
        assertThat(resultado.get(1).responsaveis()).isEmpty();
        verify(responsavelRepository, never()).findAllByCanteiroIdsWithUsuarios(any());
    }

    @Test
    void usuarioNaoAutorizadoRecebeExcecaoAntesDeConsultarCanteiros() {
        doThrow(new AccessDeniedException("negado")).when(authorizationService).exigirLeituraOlericultura(null);

        assertThatThrownBy(() -> service.listar(null))
                .isInstanceOf(AccessDeniedException.class);

        verify(canteiroRepository, never()).findAllByUepAndAtivoTrueOrderByCodigoAsc(any());
        verify(responsavelRepository, never()).findCanteiroIdsByUsuarioId(any());
    }

    @Test
    void professorCriaCanteiroValidoDentroDoTerreno() {
        Usuario professor = professor();
        when(canteiroRepository.existsByUepAndCodigoIgnoreCaseAndAtivoTrue("olericultura", "C25"))
                .thenReturn(false);
        when(canteiroRepository.saveAndFlush(any(Canteiro.class))).thenAnswer(call -> call.getArgument(0));

        CriarCanteiroDTO entrada = new CriarCanteiroDTO(
                " c25 ",
                "Canteiro 25",
                TipoCanteiro.HORTALICA,
                "Hortaliças Folhosas",
                new PosicaoCanteiroDTO(
                        new BigDecimal("5.00"),
                        new BigDecimal("19.50"),
                        new BigDecimal("5.20"),
                        new BigDecimal("1.60"),
                        BigDecimal.ZERO
                )
        );

        var criado = service.criar(entrada, professor);

        assertThat(criado.id()).startsWith("c-");
        assertThat(criado.codigo()).isEqualTo("C25");
        assertThat(criado.nome()).isEqualTo("Canteiro 25");
        assertThat(criado.tipo()).isEqualTo(TipoCanteiro.HORTALICA);
        assertThat(criado.areaM2()).isEqualByComparingTo("8.32");
        assertThat(criado.ativo()).isTrue();
        verify(authorizationService).exigirGestaoOlericultura(professor);
    }

    @Test
    void rejeitaCriacaoComCodigoDuplicadoOuForaDoTerrenoOuDimensaoInvalida() {
        Usuario professor = professor();
        when(canteiroRepository.existsByUepAndCodigoIgnoreCaseAndAtivoTrue("olericultura", "C01"))
                .thenReturn(true);

        CriarCanteiroDTO duplicado = new CriarCanteiroDTO(
                "C01", "Canteiro 01", TipoCanteiro.HORTALICA, null,
                new PosicaoCanteiroDTO(new BigDecimal("5.00"), new BigDecimal("0.00"),
                        new BigDecimal("5.20"), new BigDecimal("1.60"), BigDecimal.ZERO)
        );
        assertThatThrownBy(() -> service.criar(duplicado, professor))
                .isInstanceOf(CanteiroConflictException.class)
                .extracting("codigo").isEqualTo(CanteiroConflictException.CODIGO_DUPLICADO);

        CriarCanteiroDTO foraTerreno = new CriarCanteiroDTO(
                "C99", "Fora", TipoCanteiro.HORTALICA, null,
                new PosicaoCanteiroDTO(new BigDecimal("50.00"), new BigDecimal("0.00"),
                        new BigDecimal("5.20"), new BigDecimal("1.60"), BigDecimal.ZERO)
        );
        assertThatThrownBy(() -> service.criar(foraTerreno, professor))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("limites fisicos");

        CriarCanteiroDTO dimensaoInvalida = new CriarCanteiroDTO(
                "C98", "Invalido", TipoCanteiro.HORTALICA, null,
                new PosicaoCanteiroDTO(new BigDecimal("5.00"), new BigDecimal("0.00"),
                        new BigDecimal("0.10"), new BigDecimal("1.60"), BigDecimal.ZERO)
        );
        assertThatThrownBy(() -> service.criar(dimensaoInvalida, professor))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("largura");

        CriarCanteiroDTO infraestrutura = new CriarCanteiroDTO(
                "AG2", "Agua 2", TipoCanteiro.AGUA, null,
                new PosicaoCanteiroDTO(new BigDecimal("5.00"), new BigDecimal("0.00"),
                        new BigDecimal("2.00"), new BigDecimal("2.00"), BigDecimal.ZERO)
        );
        assertThatThrownBy(() -> service.criar(infraestrutura, professor))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("cultivo");
    }

    @Test
    void atualizacaoDeCodigoSincronizaFichaCampoAssociada() {
        Usuario professor = professor();
        FichaCampo ficha = new FichaCampo(canteiro);
        when(canteiroRepository.existsByUepAndCodigoIgnoreCaseAndAtivoTrueAndIdNot(
                "olericultura", "C01A", "canteiro-01")).thenReturn(false);
        when(canteiroRepository.saveAndFlush(any(Canteiro.class))).thenAnswer(call -> call.getArgument(0));
        when(fichaRepository.findByCanteiroId("canteiro-01")).thenReturn(Optional.of(ficha));
        when(fichaRepository.save(any(FichaCampo.class))).thenAnswer(call -> call.getArgument(0));
        when(responsavelRepository.findByCanteiroIdOrderByOrdem("canteiro-01")).thenReturn(List.of());

        AtualizarCanteiroDTO dados = new AtualizarCanteiroDTO(
                "C01A", "Canteiro 01 A", TipoCanteiro.HORTALICA, "Folhosas",
                new PosicaoCanteiroDTO(new BigDecimal("5.00"), new BigDecimal("0.00"),
                        new BigDecimal("5.20"), new BigDecimal("1.60"), BigDecimal.ZERO),
                0L
        );

        var atualizado = service.atualizar("canteiro-01", dados, professor);

        assertThat(atualizado.codigo()).isEqualTo("C01A");
        assertThat(ficha.getCanteiroCodigo()).isEqualTo("C01A");
        verify(fichaRepository).save(ficha);
    }

    @Test
    void desativacaoExigeVersaoObrigatoriaERejeitaVersaoObsoleta() {
        Usuario professor = professor();
        assertThatThrownBy(() -> service.desativar("canteiro-01", null, professor))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("versao");

        assertThatThrownBy(() -> service.desativar("canteiro-01", 9L, professor))
                .isInstanceOf(CanteiroConflictException.class)
                .extracting("codigo").isEqualTo(CanteiroConflictException.CODIGO_CONFLITO_VERSAO);
    }

    @Test
    void atualizacaoComVersaoDesatualizadaRetornaConflitoDeVersao() {
        Usuario professor = professor();
        AtualizarCanteiroDTO dadosObsoletos = new AtualizarCanteiroDTO(
                "C01", "Canteiro 01 Editado", TipoCanteiro.HORTALICA, "Folhosas",
                new PosicaoCanteiroDTO(new BigDecimal("6.00"), new BigDecimal("0.00"),
                        new BigDecimal("5.20"), new BigDecimal("1.60"), BigDecimal.ZERO),
                99L
        );

        assertThatThrownBy(() -> service.atualizar("canteiro-01", dadosObsoletos, professor))
                .isInstanceOf(CanteiroConflictException.class)
                .extracting("codigo").isEqualTo(CanteiroConflictException.CODIGO_CONFLITO_VERSAO);
        verify(canteiroRepository, never()).saveAndFlush(any());
    }

    @Test
    void desativacaoLogicaPreservaHistoricoEImpedeDesativacaoDeInfraestrutura() {
        Usuario professor = professor();
        when(canteiroRepository.saveAndFlush(any(Canteiro.class))).thenAnswer(call -> call.getArgument(0));

        service.desativar("canteiro-01", 0L, professor);

        assertThat(canteiro.isAtivo()).isFalse();
        assertThat(canteiro.getDesativadoEm()).isNotNull();
        assertThat(canteiro.getDesativadoPor()).isSameAs(professor);
        verify(canteiroRepository, never()).delete(any());
        verify(fichaRepository, never()).delete(any());
        verify(historicoRepository, never()).delete(any());
        verify(responsavelRepository, never()).deleteByCanteiroId(any());

        Canteiro agua = new Canteiro("agua", "AGUA", "Agua", "olericultura", TipoCanteiro.AGUA,
                null, new BigDecimal("-1.50"), new BigDecimal("-10.50"),
                new BigDecimal("4.80"), new BigDecimal("3.50"), BigDecimal.ZERO, null);
        when(canteiroRepository.findById("agua")).thenReturn(Optional.of(agua));

        assertThatThrownBy(() -> service.desativar("agua", 0L, professor))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("infraestrutura");
    }

    @Test
    void atualizacaoDoTerrenoRejeitaReducaoQueDeixaCanteiroAtivoForaDosLimitesEConflitoDeVersao() {
        Usuario professor = professor();
        Canteiro naBorda = new Canteiro("c-24", "C24", "Canteiro 24", "olericultura", TipoCanteiro.HORTALICA,
                null, new BigDecimal("12.00"), new BigDecimal("16.50"),
                new BigDecimal("5.20"), new BigDecimal("1.60"), BigDecimal.ZERO, null);
        when(canteiroRepository.findAllByUepAndAtivoTrueOrderByCodigoAsc("olericultura"))
                .thenReturn(List.of(naBorda));

        AtualizarTerrenoUepDTO reducaoIncompativel = new AtualizarTerrenoUepDTO(
                "UEP Olericultura", new BigDecimal("20.00"), new BigDecimal("30.00"),
                new BigDecimal("0.50"), TipoFormatoTerreno.RETANGULAR, 0L);

        assertThatThrownBy(() -> service.atualizarTerrenoOlericultura(reducaoIncompativel, professor))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("C24");
        verify(terrenoRepository, never()).saveAndFlush(any());

        AtualizarTerrenoUepDTO versaoObsoleta = new AtualizarTerrenoUepDTO(
                "UEP Olericultura", new BigDecimal("40.00"), new BigDecimal("70.00"),
                new BigDecimal("0.50"), TipoFormatoTerreno.RETANGULAR, 5L);

        assertThatThrownBy(() -> service.atualizarTerrenoOlericultura(versaoObsoleta, professor))
                .isInstanceOf(CanteiroConflictException.class)
                .extracting("codigo").isEqualTo(CanteiroConflictException.CODIGO_CONFLITO_VERSAO);
    }

    @Test
    void fichaAusenteRetornaContratoComValoresPadraoDoCanteiro() {
        Usuario professor = professor();
        when(fichaRepository.findByCanteiroId("canteiro-01")).thenReturn(Optional.empty());

        var ficha = service.buscarFicha("canteiro-01", professor);

        assertThat(ficha.canteiroCodigo()).isEqualTo("C01");
        assertThat(ficha.statusEntrega()).isEqualTo("pendente");
        assertThat(ficha.vistoAssinado()).isFalse();
        verify(authorizationService).exigirLeitura(canteiro, professor);
    }

    @Test
    void professorSubstituiResponsaveisValidandoPapelEOrdem() {
        UUID primeiroId = UUID.randomUUID();
        UUID segundoId = UUID.randomUUID();
        Usuario professor = professor();
        Usuario primeiro = new Usuario(primeiroId, "Beto", "beto@uep.br", "hash", null,
                UsuarioRole.ALUNO, true);
        Usuario segundo = new Usuario(segundoId, "Caio", "caio@uep.br", "hash", null,
                UsuarioRole.ALUNO, true);
        when(usuarioRepository.findAllByIdInForUpdate(any())).thenReturn(List.of(primeiro, segundo));
        when(authorizationService.podeVincularAluno(canteiro, primeiro, professor)).thenReturn(true);
        when(authorizationService.podeVincularAluno(canteiro, segundo, professor)).thenReturn(true);

        service.substituirResponsaveis("canteiro-01",
                new ResponsaveisDTO(List.of(primeiroId, segundoId)), professor);

        ArgumentCaptor<CanteiroResponsavel> captor = ArgumentCaptor.forClass(CanteiroResponsavel.class);
        verify(responsavelRepository, org.mockito.Mockito.times(2)).save(captor.capture());
        assertThat(captor.getAllValues()).extracting(CanteiroResponsavel::getUsuario)
                .containsExactly(primeiro, segundo);
        assertThat(captor.getAllValues()).extracting(CanteiroResponsavel::getOrdem)
                .containsExactly((short) 1, (short) 2);
        verify(responsavelRepository).deleteByCanteiroId("canteiro-01");
        verify(responsavelRepository).flush();
    }

    @Test
    void rejeitaMaisDeTresResponsaveisSemAlterarVinculos() {
        Usuario professor = professor();
        List<UUID> ids = List.of(UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID());

        assertThatThrownBy(() -> service.substituirResponsaveis("canteiro-01",
                new ResponsaveisDTO(ids), professor))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessage("Um canteiro deve possuir de zero a tres alunos sem duplicidade");

        verify(responsavelRepository, never()).deleteByCanteiroId(any());
    }

    @Test
    void rejeitaUsuarioQueNaoEAlunoComoResponsavel() {
        UUID professorId = UUID.randomUUID();
        Usuario professor = professor();
        Usuario outroProfessor = new Usuario(professorId, "Bruno", "bruno@uep.br", "hash", null,
                UsuarioRole.PROFESSOR, true);
        when(usuarioRepository.findAllByIdInForUpdate(List.of(professorId))).thenReturn(List.of(outroProfessor));

        assertThatThrownBy(() -> service.substituirResponsaveis("canteiro-01",
                new ResponsaveisDTO(List.of(professorId)), professor))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessage("Somente usuarios com papel ALUNO podem ser responsaveis");

        verify(responsavelRepository, never()).deleteByCanteiroId(any());
    }

    @Test
    void rejeitaAlunoDeOutraUepAntesDeApagarVinculos() {
        UUID alunoId = UUID.randomUUID();
        Usuario professor = professor();
        Usuario aluno = new Usuario(alunoId, "Beto", "beto@uep.br", "hash", null,
                UsuarioRole.ALUNO, true);
        when(usuarioRepository.findAllByIdInForUpdate(List.of(alunoId))).thenReturn(List.of(aluno));
        when(authorizationService.podeVincularAluno(canteiro, aluno, professor)).thenReturn(false);

        assertThatThrownBy(() -> service.substituirResponsaveis("canteiro-01",
                new ResponsaveisDTO(List.of(alunoId)), professor))
                .isInstanceOf(AccessDeniedException.class);

        verify(responsavelRepository, never()).deleteByCanteiroId(any());
    }

    @Test
    void listaAlunosExigeProfessorEMapeiaDadosPublicos() {
        UUID alunoId = UUID.randomUUID();
        Usuario professor = professor();
        Usuario aluno = new Usuario(alunoId, "Beto", "beto@uep.br", "hash", null,
                UsuarioRole.ALUNO, true);
        when(usuarioRepository.findAllDisponiveisParaUep(UsuarioRole.ALUNO, "olericultura"))
                .thenReturn(List.of(aluno));

        List<AlunoResumoDTO> resultado = service.listarAlunos(professor);

        assertThat(resultado).containsExactly(new AlunoResumoDTO(alunoId, "Beto", "beto@uep.br"));
        verify(authorizationService).exigirProfessor(professor);
    }

    private Usuario professor() {
        Usuario professor = new Usuario("Ana", "ana@uep.br", "hash", UsuarioRole.PROFESSOR);
        professor.alterarUep("olericultura");
        return professor;
    }

    private HistoricoFichaCampo evento(Instant instante, String valorNovo) {
        HistoricoFichaCampo evento = new HistoricoFichaCampo();
        evento.setId(UUID.nameUUIDFromBytes((instante.toString() + valorNovo).getBytes()));
        evento.setDataHora(instante);
        evento.setAutorNome("Ana");
        evento.setAutorPapel("PROFESSOR");
        evento.adicionarAlteracao(new AlteracaoFichaCampo("cultura", "Alface", valorNovo));
        return evento;
    }

    private AtualizarFichaCampoDTO dados(String cultura) {
        return new AtualizarFichaCampoDTO(null, null, null, cultura, null, null, null,
                null, null, null, null, null, null, null, null, null, null,
                null, null, null);
    }
}
