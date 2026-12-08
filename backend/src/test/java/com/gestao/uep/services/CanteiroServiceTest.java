package com.gestao.uep.services;

import com.gestao.uep.domain.canteiro.Canteiro;
import com.gestao.uep.domain.canteiro.CanteiroRepository;
import com.gestao.uep.domain.canteiro.CanteiroResponsavel;
import com.gestao.uep.domain.canteiro.CanteiroResponsavelRepository;
import com.gestao.uep.domain.canteiro.AlteracaoFichaCampo;
import com.gestao.uep.domain.canteiro.FichaCampo;
import com.gestao.uep.domain.canteiro.StatusFichaCampo;
import com.gestao.uep.domain.canteiro.FichaCampoRepository;
import com.gestao.uep.domain.canteiro.HistoricoFichaCampo;
import com.gestao.uep.domain.canteiro.HistoricoFichaCampoRepository;
import com.gestao.uep.domain.canteiro.dto.AtualizarFichaCampoDTO;
import com.gestao.uep.domain.canteiro.dto.AlunoResumoDTO;
import com.gestao.uep.domain.canteiro.dto.HistoricoFichaCampoDTO;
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

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.verifyNoMoreInteractions;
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
    @Mock private AuditoriaService auditoria;

    private Canteiro canteiro;
    private CanteiroService service;

    @BeforeEach
    void setUp() {
        canteiro = new Canteiro("canteiro-01", "C01", "Canteiro 01");
        service = new CanteiroService(canteiroRepository, responsavelRepository, fichaRepository,
                usuarioRepository, authorizationService, previsaoColheitaService,
                historicoService, historicoRepository, auditoria);
        lenient().when(canteiroRepository.findById("canteiro-01")).thenReturn(Optional.of(canteiro));
        lenient().when(canteiroRepository.findByIdForUpdate("canteiro-01")).thenReturn(Optional.of(canteiro));
    }

    @Test
    void atualizacaoCapturaSnapshotPersistidoAntesDaMutacaoESalvaHistoricoDepoisDaFicha() {
        FichaCampo persistida = new FichaCampo(canteiro);
        persistida.setCultura("Alface");
        when(fichaRepository.findByCanteiroIdForUpdate("canteiro-01")).thenReturn(Optional.of(persistida));
        when(fichaRepository.save(any(FichaCampo.class))).thenAnswer(call -> call.getArgument(0));
        when(historicoService.snapshot(persistida)).thenReturn(java.util.Map.of("cultura", "Alface"));
        Usuario autora = professor();
        AtualizarFichaCampoDTO dados = dados("Batata");

        service.atualizarFicha("canteiro-01", dados, autora);

        InOrder ordem = inOrder(historicoService, fichaRepository);
        ordem.verify(historicoService, org.mockito.Mockito.times(2)).snapshot(persistida);
        ordem.verify(fichaRepository).save(persistida);
        ordem.verify(historicoService).registrarDiferencas(
                java.util.Map.of("cultura", "Alface"), persistida, autora);
        assertThat(persistida.getCultura()).isEqualTo("Batata");
    }

    @Test
    void alunoResponsavelNaoPodeForjarAprovacaoOuParecerDocente() {
        FichaCampo persistida = new FichaCampo(canteiro);
        persistida.setStatusEntrega("entregue");
        when(fichaRepository.findByCanteiroIdForUpdate("canteiro-01")).thenReturn(Optional.of(persistida));
        Usuario aluno = new Usuario("Aluno", "aluno@discente.ifpe.edu.br", "hash", UsuarioRole.ALUNO);
        AtualizarFichaCampoDTO tentativa = new AtualizarFichaCampoDTO(
                null, null, null, "Conteudo alterado", null, null, null, null,
                null, null, null, null, StatusFichaCampo.APROVADO, "2026-12-05", true,
                "2026-12-05", "Parecer forjado", null, null, null);

        assertThatThrownBy(() -> service.atualizarFicha("canteiro-01", tentativa, aluno))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessage("A data de entrega e os campos de avaliação são definidos pelo servidor");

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
        when(fichaRepository.findByCanteiroIdForUpdate("canteiro-01")).thenReturn(Optional.of(persistida));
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
                null, null, null, null, StatusFichaCampo.APROVADO, null, null,
                null, null, null, null, null);

        service.atualizarFicha("canteiro-01", dados, aluno);

        assertThat(persistida.getCultura()).isEqualTo("Cultura corrigida");
        assertThat(persistida.getStatusEntrega()).isEqualTo("entregue");
        assertThat(persistida.isVistoAssinado()).isFalse();
        assertThat(persistida.getDataVisto()).isNull();
        assertThat(persistida.getParecer()).isNull();
        verify(fichaRepository).save(persistida);
    }

    @Test
    void edicaoDeFichaAprovadaNaoPodeForcarTransicaoDeVoltaParaPendente() {
        FichaCampo persistida = new FichaCampo(canteiro);
        persistida.setCultura("Cultura antiga");
        persistida.setStatusEntrega("aprovado");
        persistida.setVistoAssinado(true);
        when(fichaRepository.findByCanteiroIdForUpdate("canteiro-01")).thenReturn(Optional.of(persistida));
        when(historicoService.snapshot(persistida)).thenAnswer(call -> java.util.Map.of(
                "cultura", persistida.getCultura(), "statusEntrega", persistida.getStatusEntrega()));
        Usuario aluno = new Usuario("Aluno", "aluno@discente.ifpe.edu.br", "hash", UsuarioRole.ALUNO);
        AtualizarFichaCampoDTO payload = new AtualizarFichaCampoDTO(
                null, null, null, "Cultura corrigida", null, null, null, null,
                null, null, null, null, StatusFichaCampo.PENDENTE, null, null,
                null, null, null, null, null);

        assertThatThrownBy(() -> service.atualizarFicha("canteiro-01", payload, aluno))
                .isInstanceOf(org.springframework.web.server.ResponseStatusException.class)
                .hasMessageContaining("Transição de status inválida");

        verify(fichaRepository, never()).save(any(FichaCampo.class));
    }

    @Test
    void statusFichaAceitaVariacaoDeCaixaMasRejeitaValoresDesconhecidos() {
        assertThat(StatusFichaCampo.from("APROVADO")).isEqualTo(StatusFichaCampo.APROVADO);
        assertThatThrownBy(() -> StatusFichaCampo.from("forjado"))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void alunoNaoPodeAprovarFichaPeloEndpointDeEdicao() {
        FichaCampo ficha = new FichaCampo(canteiro);
        when(fichaRepository.findByCanteiroIdForUpdate("canteiro-01")).thenReturn(Optional.of(ficha));
        AtualizarFichaCampoDTO dados = new AtualizarFichaCampoDTO(
                null, null, null, null, null, null, null, null,
                null, null, null, null, StatusFichaCampo.APROVADO, null, null, null, null, null, null, null);

        assertThatThrownBy(() -> service.atualizarFicha("canteiro-01", dados,
                new Usuario("Aluno", "aluno@discente.ifpe.edu.br", "hash", UsuarioRole.ALUNO)))
                .isInstanceOf(org.springframework.web.server.ResponseStatusException.class)
                .hasMessageContaining("endpoint de aprovação");
        verify(fichaRepository, never()).save(any(FichaCampo.class));
    }

    @Test
    void rejeitaDataDePlantioInvalidaAntesDePersistir() {
        AtualizarFichaCampoDTO dados = new AtualizarFichaCampoDTO(
                null, null, null, "Alface", "31/02/2026", null, null, null,
                null, null, null, null, null, null, null, null, null, null, null, null);

        assertThatThrownBy(() -> service.atualizarFicha("canteiro-01", dados, professor()))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("data de plantio");
        verify(fichaRepository, never()).save(any(FichaCampo.class));
    }

    @Test
    void alunoPodeEnviarStatusPermitidoComNormalizacaoEPreservarAprovacaoSemAlterarConteudo() {
        FichaCampo persistida = new FichaCampo(canteiro);
        persistida.setCultura("Alface");
        persistida.setStatusEntrega("pendente");
        when(fichaRepository.findByCanteiroIdForUpdate("canteiro-01")).thenReturn(Optional.of(persistida));
        when(fichaRepository.save(any(FichaCampo.class))).thenAnswer(call -> call.getArgument(0));
        when(historicoService.snapshot(persistida)).thenAnswer(call -> java.util.Map.of(
                "cultura", persistida.getCultura(),
                "statusEntrega", persistida.getStatusEntrega()));
        Usuario aluno = new Usuario("Aluno", "aluno@discente.ifpe.edu.br", "hash", UsuarioRole.ALUNO);

        AtualizarFichaCampoDTO entrega = new AtualizarFichaCampoDTO(
                null, null, null, "Alface", null, null, null, null,
                null, null, null, null, StatusFichaCampo.from(" ENTREGUE "), null, null,
                null, null, null, null, null);
        service.atualizarFicha("canteiro-01", entrega, aluno);
        assertThat(persistida.getStatusEntrega()).isEqualTo("entregue");
        assertThat(persistida.getDataEntrega()).isNotBlank();

        persistida.setStatusEntrega("aprovado");
        persistida.setVistoAssinado(true);
        persistida.setDataVisto("2026-12-06");
        persistida.setParecer("Validado");
        AtualizarFichaCampoDTO semAlteracao = new AtualizarFichaCampoDTO(
                null, null, null, "Alface", null, null, null, null,
                null, null, null, null, StatusFichaCampo.APROVADO, null, null,
                null, null, null, null, null);
        service.atualizarFicha("canteiro-01", semAlteracao, aluno);

        assertThat(persistida.getStatusEntrega()).isEqualTo("aprovado");
        assertThat(persistida.isVistoAssinado()).isTrue();
        assertThat(persistida.getDataVisto()).isEqualTo("2026-12-06");
        assertThat(persistida.getParecer()).isEqualTo("Validado");
    }

    @Test
    void professorEAdminAprovamApenasPeloFluxoDeAprovacao() {
        FichaCampo persistida = new FichaCampo(canteiro);
        persistida.setStatusEntrega("entregue");
        when(fichaRepository.findByCanteiroIdForUpdate("canteiro-01")).thenReturn(Optional.of(persistida));
        when(fichaRepository.save(any(FichaCampo.class))).thenAnswer(call -> call.getArgument(0));
        when(historicoService.snapshot(persistida)).thenReturn(java.util.Map.of("statusEntrega", "entregue"));

        service.aprovarFicha("canteiro-01",
                new com.gestao.uep.domain.canteiro.dto.AprovarFichaCampoDTO("Aprovado pelo professor"), professor());
        assertThat(persistida.getStatusEntrega()).isEqualTo("aprovado");
        assertThat(persistida.isVistoAssinado()).isTrue();
        assertThat(persistida.getParecer()).isEqualTo("Aprovado pelo professor");

        persistida.setStatusEntrega("entregue");
        Usuario admin = new Usuario("Admin", "admin@belojardim.ifpe.edu.br", "hash", UsuarioRole.ADMIN);
        service.aprovarFicha("canteiro-01",
                new com.gestao.uep.domain.canteiro.dto.AprovarFichaCampoDTO("Revisado pelo admin"), admin);
        assertThat(persistida.getStatusEntrega()).isEqualTo("aprovado");
        assertThat(persistida.isVistoAssinado()).isTrue();
        assertThat(persistida.getParecer()).isEqualTo("Revisado pelo admin");
    }

    @Test
    void autorDaProducaoNaoPodeAprovarSuaPropriaFicha() {
        Usuario autor = professor();
        org.springframework.test.util.ReflectionTestUtils.setField(autor, "id",
                UUID.fromString("21111111-1111-1111-1111-111111111111"));
        HistoricoFichaCampo evento = new HistoricoFichaCampo();
        evento.setUsuario(autor);
        evento.adicionarAlteracao(new AlteracaoFichaCampo("cultura", "Alface", "Batata"));
        FichaCampo persistida = new FichaCampo(canteiro);
        persistida.setStatusEntrega("entregue");
        when(fichaRepository.findByCanteiroIdForUpdate("canteiro-01")).thenReturn(Optional.of(persistida));
        when(historicoRepository.findAllByCanteiroIdOrderByDataHoraDesc("canteiro-01"))
                .thenReturn(List.of(evento));

        assertThatThrownBy(() -> service.aprovarFicha("canteiro-01",
                new com.gestao.uep.domain.canteiro.dto.AprovarFichaCampoDTO("Parecer"), autor))
                .isInstanceOf(AccessDeniedException.class)
                .hasMessage("A aprovação deve ser realizada por uma pessoa diferente de quem editou a ficha");

        verify(fichaRepository, never()).save(any(FichaCampo.class));
    }

    @Test
    void professorForaDaUepNaoPodeAprovar() {
        Usuario professorForaDaUep = professor();
        FichaCampo persistida = new FichaCampo(canteiro);
        persistida.setStatusEntrega("entregue");
        org.mockito.Mockito.doThrow(new AccessDeniedException("UEP oposta"))
                .when(authorizationService).exigirEdicao(any(Canteiro.class),
                        org.mockito.ArgumentMatchers.same(professorForaDaUep));

        assertThatThrownBy(() -> service.aprovarFicha("canteiro-01",
                new com.gestao.uep.domain.canteiro.dto.AprovarFichaCampoDTO("Parecer"), professorForaDaUep))
                .isInstanceOf(AccessDeniedException.class);

        verify(authorizationService).exigirEdicao(canteiro, professorForaDaUep);
        verify(fichaRepository, never()).save(any(FichaCampo.class));
    }

    @Test
    void fichaInformaQuandoProfessorDeOutraAutoriaPodeAprovar() {
        Usuario professor = professor();
        org.springframework.test.util.ReflectionTestUtils.setField(professor, "id",
                UUID.fromString("31111111-1111-1111-1111-111111111111"));
        Usuario alunoAutor = new Usuario("Aluno", "aluno@discente.ifpe.edu.br", "hash", UsuarioRole.ALUNO);
        org.springframework.test.util.ReflectionTestUtils.setField(alunoAutor, "id",
                UUID.fromString("32222222-2222-2222-2222-222222222222"));
        HistoricoFichaCampo evento = new HistoricoFichaCampo();
        evento.setUsuario(alunoAutor);
        evento.adicionarAlteracao(new AlteracaoFichaCampo("cultura", null, "Alface"));
        FichaCampo ficha = new FichaCampo(canteiro);
        ficha.setStatusEntrega("entregue");
        when(fichaRepository.findByCanteiroId("canteiro-01")).thenReturn(Optional.of(ficha));
        when(historicoRepository.findAllByCanteiroIdOrderByDataHoraDesc("canteiro-01"))
                .thenReturn(List.of(evento));
        when(authorizationService.podeEditar(canteiro, professor)).thenReturn(true);

        assertThat(service.buscarFicha("canteiro-01", professor).podeAprovar()).isTrue();
    }

    @Test
    void fichaOcultaAcaoDeAprovacaoParaQuemParticipouDaProducao() {
        Usuario professor = professor();
        org.springframework.test.util.ReflectionTestUtils.setField(professor, "id",
                UUID.fromString("41111111-1111-1111-1111-111111111111"));
        HistoricoFichaCampo evento = new HistoricoFichaCampo();
        evento.setUsuario(professor);
        evento.adicionarAlteracao(new AlteracaoFichaCampo("cultura", null, "Alface"));
        FichaCampo ficha = new FichaCampo(canteiro);
        ficha.setStatusEntrega("entregue");
        when(fichaRepository.findByCanteiroId("canteiro-01")).thenReturn(Optional.of(ficha));
        when(historicoRepository.findAllByCanteiroIdOrderByDataHoraDesc("canteiro-01"))
                .thenReturn(List.of(evento));
        when(authorizationService.podeEditar(canteiro, professor)).thenReturn(true);

        assertThat(service.buscarFicha("canteiro-01", professor).podeAprovar()).isFalse();
    }

    @Test
    void fichaPendenteNaoPodeSaltarDiretoParaAprovada() {
        FichaCampo persistida = new FichaCampo(canteiro);
        when(fichaRepository.findByCanteiroIdForUpdate("canteiro-01")).thenReturn(Optional.of(persistida));

        assertThatThrownBy(() -> service.aprovarFicha("canteiro-01",
                new com.gestao.uep.domain.canteiro.dto.AprovarFichaCampoDTO("Parecer"), professor()))
                .isInstanceOf(org.springframework.web.server.ResponseStatusException.class)
                .hasMessageContaining("Somente fichas entregues");

        verify(fichaRepository, never()).save(any(FichaCampo.class));
    }

    @Test
    void professorNaoPodeAlterarStatusPeloEndpointDeProducao() {
        AtualizarFichaCampoDTO payload = new AtualizarFichaCampoDTO(
                null, null, null, "Alface", null, null, null, null,
                null, null, null, null, StatusFichaCampo.APROVADO, null, true,
                "2026-12-07", "Parecer forjado", null, null, null);

        assertThatThrownBy(() -> service.atualizarFicha("canteiro-01", payload, professor()))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessage("Use o endpoint de aprovação para alterar o status ou o parecer da ficha");

        verify(fichaRepository, never()).save(any(FichaCampo.class));
    }

    @Test
    void fichaEntregueNaoPodeVoltarParaPendentePeloPayload() {
        FichaCampo persistida = new FichaCampo(canteiro);
        persistida.setStatusEntrega("entregue");
        when(fichaRepository.findByCanteiroIdForUpdate("canteiro-01")).thenReturn(Optional.of(persistida));
        AtualizarFichaCampoDTO payload = new AtualizarFichaCampoDTO(
                null, null, null, null, null, null, null, null,
                null, null, null, null, StatusFichaCampo.PENDENTE, null, null,
                null, null, null, null, null);

        assertThatThrownBy(() -> service.atualizarFicha("canteiro-01", payload,
                new Usuario("Aluno", "aluno@discente.ifpe.edu.br", "hash", UsuarioRole.ALUNO)))
                .isInstanceOf(org.springframework.web.server.ResponseStatusException.class)
                .hasMessageContaining("Transição de status inválida");

        verify(fichaRepository, never()).save(any(FichaCampo.class));
    }

    @Test
    void fichaNovaUsaEstadoInicialComoBaselineEAutorDoPrincipal() {
        when(fichaRepository.findByCanteiroIdForUpdate("canteiro-01")).thenReturn(Optional.empty());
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
        when(fichaRepository.findByCanteiroIdForUpdate("canteiro-01")).thenReturn(Optional.of(ficha));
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
        when(historicoRepository.findTop100ByCanteiroIdOrderByDataHoraDesc("canteiro-01"))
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
        verify(historicoRepository).findTop100ByCanteiroIdOrderByDataHoraDesc("canteiro-01");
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
    void professorListaCanteirosComFichaEEquipeAusentes() {
        Usuario professor = professor();
        when(authorizationService.eAdmin(professor)).thenReturn(false);
        when(canteiroRepository.findAllByUepOrderByCodigoAsc("olericultura")).thenReturn(List.of(canteiro));
        when(fichaRepository.findAllByCanteiroIdIn(List.of("canteiro-01"))).thenReturn(List.of());
        when(responsavelRepository.findAllByCanteiroIdsWithUsuarios(List.of("canteiro-01")))
                .thenReturn(List.of());

        var resultado = service.listar(professor);

        assertThat(resultado).singleElement()
                .satisfies(resumo -> {
                    assertThat(resumo.codigo()).isEqualTo("C01");
                    assertThat(resumo.statusCiclo()).isEqualTo("Vazio");
                    assertThat(resumo.responsaveis()).isEmpty();
                });
        verify(canteiroRepository).findAllByUepOrderByCodigoAsc("olericultura");
    }

    @Test
    void alunoListaSomenteSeusCanteirosEmOrdemDeCodigo() {
        Canteiro segundo = new Canteiro("canteiro-02", "C02", "Canteiro 02");
        UUID alunoId = UUID.randomUUID();
        Usuario aluno = new Usuario(alunoId, "Beto", "beto@uep.br", "hash", null,
                UsuarioRole.ALUNO, true);
        when(responsavelRepository.findCanteiroIdsByUsuarioId(alunoId))
                .thenReturn(List.of("canteiro-02", "canteiro-01"));
        when(canteiroRepository.findAllById(List.of("canteiro-02", "canteiro-01")))
                .thenReturn(new java.util.ArrayList<>(List.of(segundo, canteiro)));
        when(fichaRepository.findAllByCanteiroIdIn(List.of("canteiro-01", "canteiro-02")))
                .thenReturn(List.of());
        when(responsavelRepository.findAllByCanteiroIdsWithUsuarios(List.of("canteiro-01", "canteiro-02")))
                .thenReturn(List.of());

        var resultado = service.listar(aluno);

        assertThat(resultado).extracting(resumo -> resumo.codigo())
                .containsExactly("C01", "C02");
        verify(responsavelRepository).findCanteiroIdsByUsuarioId(alunoId);
    }

    @Test
    void usuarioSemPerfilAdministrativoNaoRecebeCanteiros() {
        assertThat(service.listar(null)).isEmpty();

        verify(canteiroRepository, never()).findAllByOrderByCodigoAsc();
        verify(responsavelRepository, never()).findCanteiroIdsByUsuarioId(any());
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
                new ResponsaveisDTO(List.of(primeiroId, segundoId), 0L, false), professor);

        ArgumentCaptor<CanteiroResponsavel> captor = ArgumentCaptor.forClass(CanteiroResponsavel.class);
        verify(responsavelRepository, org.mockito.Mockito.times(2)).save(captor.capture());
        assertThat(captor.getAllValues()).extracting(CanteiroResponsavel::getUsuario)
                .containsExactly(primeiro, segundo);
        assertThat(captor.getAllValues()).extracting(CanteiroResponsavel::getOrdem)
                .containsExactly((short) 1, (short) 2);
        assertThat(canteiro.getResponsaveisVersao()).isEqualTo(1L);
        verify(responsavelRepository).deleteByCanteiroId("canteiro-01");
        verify(responsavelRepository).flush();
        verify(historicoService).registrarAlteracaoManual(canteiro, professor, "responsaveis", "",
                primeiroId + "," + segundoId);
        verify(auditoria).registrar(professor, "canteiro.responsaveis.alterados", "canteiro", canteiro.getId(),
                Map.of("alunoIds", List.of()), Map.of("alunoIds", List.of(primeiroId, segundoId)), "SUCESSO");
    }

    @Test
    void auditaReordenacaoMasNaoRepeticaoDaEquipe() {
        Usuario professor = professor();
        Usuario primeiro = new Usuario(UUID.randomUUID(), "Beto", "beto@uep.br", "hash", null, UsuarioRole.ALUNO, true);
        Usuario segundo = new Usuario(UUID.randomUUID(), "Caio", "caio@uep.br", "hash", null, UsuarioRole.ALUNO, true);
        List<CanteiroResponsavel> anteriores = List.of(new CanteiroResponsavel(canteiro, primeiro, (short) 1),
                new CanteiroResponsavel(canteiro, segundo, (short) 2));
        when(responsavelRepository.findByCanteiroIdOrderByOrdem(canteiro.getId())).thenReturn(anteriores);
        when(usuarioRepository.findAllByIdInForUpdate(any())).thenReturn(List.of(primeiro, segundo));
        when(authorizationService.podeVincularAluno(canteiro, primeiro, professor)).thenReturn(true);
        when(authorizationService.podeVincularAluno(canteiro, segundo, professor)).thenReturn(true);
        List<UUID> idsAnteriores = List.of(primeiro.getId(), segundo.getId());
        List<UUID> idsNovos = List.of(segundo.getId(), primeiro.getId());

        service.substituirResponsaveis(canteiro.getId(), new ResponsaveisDTO(idsAnteriores, 0L, false), professor);
        assertThat(canteiro.getResponsaveisVersao()).isZero();
        verifyNoInteractions(historicoService, auditoria);

        service.substituirResponsaveis(canteiro.getId(), new ResponsaveisDTO(idsNovos, 0L, false), professor);
        assertThat(canteiro.getResponsaveisVersao()).isEqualTo(1L);
        verify(auditoria).registrar(professor, "canteiro.responsaveis.alterados", "canteiro", canteiro.getId(),
                Map.of("alunoIds", idsAnteriores), Map.of("alunoIds", idsNovos), "SUCESSO");
        verifyNoMoreInteractions(auditoria);
    }

    @Test
    void rejeitaMaisDeTresResponsaveisSemAlterarVinculos() {
        Usuario professor = professor();
        List<UUID> ids = List.of(UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID());

        assertThatThrownBy(() -> service.substituirResponsaveis("canteiro-01",
                new ResponsaveisDTO(ids, 0L, false), professor))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessage("Um canteiro deve possuir de zero a tres alunos sem duplicidade");

        verify(responsavelRepository, never()).deleteByCanteiroId(any());
    }

    @Test
    void rejeitaVersaoDesatualizadaAntesDeAlterarResponsaveis() {
        canteiro.incrementarVersaoResponsaveis();

        assertThatThrownBy(() -> service.substituirResponsaveis("canteiro-01",
                new ResponsaveisDTO(List.of(), 0L, true), professor()))
                .isInstanceOf(org.springframework.web.server.ResponseStatusException.class)
                .hasMessageContaining("equipe foi alterada por outra sessão");

        verify(responsavelRepository, never()).deleteByCanteiroId(any());
        verifyNoInteractions(auditoria);
    }

    @Test
    void exigeConfirmacaoParaRemoverUnicoResponsavel() {
        UUID alunoId = UUID.randomUUID();
        Usuario aluno = new Usuario(alunoId, "Beto", "beto@uep.br", "hash", null,
                UsuarioRole.ALUNO, true);
        when(responsavelRepository.findByCanteiroIdOrderByOrdem("canteiro-01"))
                .thenReturn(List.of(new CanteiroResponsavel(canteiro, aluno, (short) 1)));

        assertThatThrownBy(() -> service.substituirResponsaveis("canteiro-01",
                new ResponsaveisDTO(List.of(), 0L, false), professor()))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessage("Confirme a remoção de todos os responsáveis antes de salvar");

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
                new ResponsaveisDTO(List.of(professorId), 0L, false), professor))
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
                new ResponsaveisDTO(List.of(alunoId), 0L, false), professor))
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
