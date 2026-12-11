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
import com.gestao.uep.domain.canteiro.dto.FichaCampoDTO;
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
    @Mock private com.gestao.uep.domain.canteiro.FichaCampoCicloRepository cicloRepository;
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
                cicloRepository, usuarioRepository, authorizationService, previsaoColheitaService,
                historicoService, historicoRepository,
                java.time.Clock.system(java.time.ZoneId.of("America/Recife")), auditoria);
        lenient().when(canteiroRepository.findById("canteiro-01")).thenReturn(Optional.of(canteiro));
        lenient().when(canteiroRepository.findByIdForUpdate("canteiro-01")).thenReturn(Optional.of(canteiro));
        lenient().when(historicoRepository.findAutoresProducaoByCanteiroIdAndCiclo(any(), any(), any()))
                .thenReturn(java.util.Set.of());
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
    void alunoNaoPodeEditarFichaAprovadaEAprovacaoPermaneceIntacta() {
        FichaCampo persistida = new FichaCampo(canteiro);
        persistida.setCultura("Cultura aprovada");
        persistida.setStatusEntrega("aprovado");
        persistida.setVistoAssinado(true);
        persistida.setDataVisto("2026-12-01");
        persistida.setParecer("Aprovado pelo professor");
        when(fichaRepository.findByCanteiroIdForUpdate("canteiro-01")).thenReturn(Optional.of(persistida));
        Usuario aluno = alunoComId("11111111-1111-1111-1111-111111111111");

        assertThatThrownBy(() -> service.atualizarFicha("canteiro-01", dados("Cultura alterada"), aluno))
                .isInstanceOf(org.springframework.web.server.ResponseStatusException.class)
                .hasMessageContaining("Ficha já aprovada não pode ser alterada");

        assertThat(persistida.getCultura()).isEqualTo("Cultura aprovada");
        assertThat(persistida.getStatusEntrega()).isEqualTo("aprovado");
        assertThat(persistida.isVistoAssinado()).isTrue();
        assertThat(persistida.getDataVisto()).isEqualTo("2026-12-01");
        assertThat(persistida.getParecer()).isEqualTo("Aprovado pelo professor");
        verify(fichaRepository, never()).save(any(FichaCampo.class));
    }

    @Test
    void statusFichaAceitaVariacaoDeCaixaMasRejeitaValoresDesconhecidos() {
        assertThat(StatusFichaCampo.from("APROVADO")).isEqualTo(StatusFichaCampo.APROVADO);
        assertThatThrownBy(() -> StatusFichaCampo.from("forjado"))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void rejeitaDataDePlantioInvalidaAntesDePersistir() {
        AtualizarFichaCampoDTO dados = new AtualizarFichaCampoDTO(
                null, null, null, "Alface", "31/02/2026", null, null, null,
                null, null, null, null, null, null, null);

        assertThatThrownBy(() -> service.atualizarFicha("canteiro-01", dados, professor()))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("data de plantio");
        verify(fichaRepository, never()).save(any(FichaCampo.class));
    }

    @Test
    void professorNaoPodeEditarFichaAprovadaPeloFluxoComum() {
        FichaCampo persistida = new FichaCampo(canteiro);
        persistida.setCultura("Cultura aprovada");
        persistida.setStatusEntrega("aprovado");
        persistida.setVistoAssinado(true);
        persistida.setDataVisto("2026-12-01");
        persistida.setParecer("Parecer preservado");
        when(fichaRepository.findByCanteiroIdForUpdate("canteiro-01")).thenReturn(Optional.of(persistida));

        assertThatThrownBy(() -> service.atualizarFicha("canteiro-01", dados("Outra cultura"), professor()))
                .isInstanceOf(org.springframework.web.server.ResponseStatusException.class)
                .hasMessageContaining("Ficha já aprovada não pode ser alterada");

        assertThat(persistida.getStatusEntrega()).isEqualTo("aprovado");
        assertThat(persistida.isVistoAssinado()).isTrue();
        assertThat(persistida.getDataVisto()).isEqualTo("2026-12-01");
        assertThat(persistida.getParecer()).isEqualTo("Parecer preservado");
        verify(fichaRepository, never()).save(any(FichaCampo.class));
    }

    @Test
    void alunoEntregaFichaPendentePeloEndpointDedicadoEImpedeEntregaDuplicada() {
        FichaCampo persistida = new FichaCampo(canteiro);
        persistida.setCultura("Alface");
        persistida.setStatusEntrega("pendente");
        when(fichaRepository.findByCanteiroIdForUpdate("canteiro-01")).thenReturn(Optional.of(persistida));
        when(fichaRepository.save(any(FichaCampo.class))).thenAnswer(call -> call.getArgument(0));
        when(historicoService.snapshot(persistida)).thenReturn(java.util.Map.of("statusEntrega", "pendente"));
        Usuario aluno = alunoComId("11111111-1111-1111-1111-111111111111");

        FichaCampoDTO entregue = service.entregarFicha("canteiro-01", aluno);

        assertThat(entregue.statusEntrega()).isEqualTo("entregue");
        assertThat(persistida.getDataEntrega()).isNotBlank();
        assertThat(persistida.getEntreguePor()).isSameAs(aluno);
        assertThat(persistida.getProduzidoPor()).isSameAs(aluno);
        verify(authorizationService).exigirEntrega(canteiro, aluno);

        assertThatThrownBy(() -> service.entregarFicha("canteiro-01", aluno))
                .isInstanceOf(org.springframework.web.server.ResponseStatusException.class)
                .hasMessageContaining("já foi entregue");
    }

    @Test
    void professorAutorizadoAprovaFichaEntregueEAprovacaoDuplicadaRetornaConflito() {
        FichaCampo persistida = new FichaCampo(canteiro);
        persistida.setStatusEntrega("entregue");
        Usuario aluno = alunoComId("11111111-1111-1111-1111-111111111111");
        persistida.setProduzidoPor(aluno);
        persistida.setEntreguePor(aluno);
        Usuario prof = professor();
        when(fichaRepository.findByCanteiroIdForUpdate("canteiro-01")).thenReturn(Optional.of(persistida));
        when(fichaRepository.save(any(FichaCampo.class))).thenAnswer(call -> call.getArgument(0));
        when(historicoService.snapshot(persistida)).thenReturn(java.util.Map.of("statusEntrega", "entregue"));

        FichaCampoDTO aprovada = service.aprovarFicha("canteiro-01",
                new com.gestao.uep.domain.canteiro.dto.AprovarFichaCampoDTO("  Aprovado pelo professor  "), prof);

        assertThat(aprovada.statusEntrega()).isEqualTo("aprovado");
        assertThat(aprovada.vistoAssinado()).isTrue();
        assertThat(aprovada.parecer()).isEqualTo("Aprovado pelo professor");
        assertThat(aprovada.aprovadoPor()).isEqualTo("ana@uep.br");
        assertThat(aprovada.produzidoPor()).isEqualTo("aluno@discente.ifpe.edu.br");
        assertThat(aprovada.entreguePor()).isEqualTo("aluno@discente.ifpe.edu.br");
        assertThat(aprovada.podeAprovar()).isFalse();
        verify(authorizationService).exigirAprovacaoDocente(canteiro, prof);

        assertThatThrownBy(() -> service.aprovarFicha("canteiro-01",
                new com.gestao.uep.domain.canteiro.dto.AprovarFichaCampoDTO("Segunda aprovacao"), prof))
                .isInstanceOf(org.springframework.web.server.ResponseStatusException.class)
                .hasMessageContaining("já foi aprovada");
    }

    @Test
    void adminNaoPodeAprovarFicha() {
        Usuario admin = new Usuario("Admin", "admin@belojardim.ifpe.edu.br", "hash", UsuarioRole.ADMIN);
        org.springframework.test.util.ReflectionTestUtils.setField(admin, "id",
                UUID.fromString("99999999-9999-9999-9999-999999999999"));
        org.mockito.Mockito.doThrow(new AccessDeniedException("Somente professor autorizado da UEP pode aprovar a ficha"))
                .when(authorizationService).exigirAprovacaoDocente(canteiro, admin);

        assertThatThrownBy(() -> service.aprovarFicha("canteiro-01",
                new com.gestao.uep.domain.canteiro.dto.AprovarFichaCampoDTO("Parecer admin"), admin))
                .isInstanceOf(AccessDeniedException.class);

        verify(fichaRepository, never()).save(any(FichaCampo.class));
    }

    @Test
    void usuarioSemIdNaoPodeAprovarComportamentoFailClosed() {
        Usuario profSemId = new Usuario("Sem ID", "semid@uep.br", "hash", UsuarioRole.PROFESSOR);
        profSemId.alterarUep("olericultura");
        FichaCampo persistida = new FichaCampo(canteiro);
        persistida.setStatusEntrega("entregue");
        when(fichaRepository.findByCanteiroIdForUpdate("canteiro-01")).thenReturn(Optional.of(persistida));

        assertThatThrownBy(() -> service.aprovarFicha("canteiro-01",
                new com.gestao.uep.domain.canteiro.dto.AprovarFichaCampoDTO("Parecer"), profSemId))
                .isInstanceOf(AccessDeniedException.class);

        verify(fichaRepository, never()).save(any(FichaCampo.class));
    }

    @Test
    void autorDaProducaoNaoPodeAprovarSuaPropriaFicha() {
        Usuario autor = professor();
        FichaCampo persistida = new FichaCampo(canteiro);
        persistida.setStatusEntrega("entregue");
        when(fichaRepository.findByCanteiroIdForUpdate("canteiro-01")).thenReturn(Optional.of(persistida));
        when(historicoRepository.findAutoresProducaoByCanteiroIdAndCiclo(
                org.mockito.ArgumentMatchers.eq("canteiro-01"),
                org.mockito.ArgumentMatchers.eq(1),
                any()))
                .thenReturn(java.util.Set.of(autor.getId()));

        assertThatThrownBy(() -> service.aprovarFicha("canteiro-01",
                new com.gestao.uep.domain.canteiro.dto.AprovarFichaCampoDTO("Parecer"), autor))
                .isInstanceOf(AccessDeniedException.class)
                .hasMessage("A aprovação deve ser realizada por uma pessoa diferente de quem editou a ficha");

        verify(fichaRepository, never()).save(any(FichaCampo.class));
    }

    @Test
    void professorQueParticipouDeCicloAnteriorPodeAprovarCicloAtual() {
        Usuario prof = professor();
        Usuario aluno = alunoComId("11111111-1111-1111-1111-111111111111");
        FichaCampo persistida = new FichaCampo(canteiro);
        persistida.setStatusEntrega("entregue");
        persistida.setCicloProducao(2);
        persistida.setProduzidoPor(aluno);
        persistida.setEntreguePor(aluno);
        when(fichaRepository.findByCanteiroIdForUpdate("canteiro-01")).thenReturn(Optional.of(persistida));
        when(fichaRepository.save(any(FichaCampo.class))).thenAnswer(call -> call.getArgument(0));
        when(historicoService.snapshot(persistida)).thenReturn(java.util.Map.of("statusEntrega", "entregue"));
        when(historicoRepository.findAutoresProducaoByCanteiroIdAndCiclo(
                org.mockito.ArgumentMatchers.eq("canteiro-01"),
                org.mockito.ArgumentMatchers.eq(2),
                any()))
                .thenReturn(java.util.Set.of(aluno.getId()));

        FichaCampoDTO resultado = service.aprovarFicha("canteiro-01",
                new com.gestao.uep.domain.canteiro.dto.AprovarFichaCampoDTO("Aprovado no ciclo 2"), prof);

        assertThat(resultado.statusEntrega()).isEqualTo("aprovado");
        assertThat(persistida.getAprovadoPor()).isSameAs(prof);
    }

    @Test
    void autoriaDeProducaoEhPreservadaAposVariasEdicoes() {
        FichaCampo persistida = new FichaCampo(canteiro);
        Usuario aluno1 = alunoComId("11111111-1111-1111-1111-111111111111");
        Usuario aluno2 = alunoComId("22222222-2222-2222-2222-222222222222");
        when(fichaRepository.findByCanteiroIdForUpdate("canteiro-01")).thenReturn(Optional.of(persistida));
        when(fichaRepository.save(any(FichaCampo.class))).thenAnswer(call -> call.getArgument(0));
        when(historicoService.snapshot(persistida)).thenAnswer(call -> java.util.Map.of(
                "cultura", persistida.getCultura() == null ? "" : persistida.getCultura()));

        service.atualizarFicha("canteiro-01", dados("Alface"), aluno1);
        service.atualizarFicha("canteiro-01", dados("Rucula"), aluno2);

        assertThat(persistida.getProduzidoPor()).isSameAs(aluno1);
        assertThat(persistida.getUpdatedBy()).isSameAs(aluno2);
    }

    @Test
    void datasDeEntregaEAprovacaoRespeitamFusoAmericaRecifeNaViradaDoDia() {
        // 2026-12-10T01:30:00Z corresponde a 2026-12-09 22:30 em America/Recife (UTC-3)
        java.time.Clock relogioRecife = java.time.Clock.fixed(
                Instant.parse("2026-12-10T01:30:00Z"),
                java.time.ZoneId.of("America/Recife"));
        CanteiroService serviceComRelogio = new CanteiroService(
                canteiroRepository, responsavelRepository, fichaRepository,
                usuarioRepository, authorizationService, previsaoColheitaService,
                historicoService, historicoRepository, relogioRecife);

        FichaCampo persistida = new FichaCampo(canteiro);
        Usuario aluno = alunoComId("11111111-1111-1111-1111-111111111111");
        Usuario prof = professor();
        when(fichaRepository.findByCanteiroIdForUpdate("canteiro-01")).thenReturn(Optional.of(persistida));
        when(fichaRepository.save(any(FichaCampo.class))).thenAnswer(call -> call.getArgument(0));
        when(historicoService.snapshot(persistida)).thenReturn(java.util.Map.of("statusEntrega", "pendente"));

        serviceComRelogio.entregarFicha("canteiro-01", aluno);
        assertThat(persistida.getDataEntrega()).isEqualTo("2026-12-09");

        serviceComRelogio.aprovarFicha("canteiro-01",
                new com.gestao.uep.domain.canteiro.dto.AprovarFichaCampoDTO("Visto noturno"), prof);
        assertThat(persistida.getDataVisto()).isEqualTo("2026-12-09");
    }

    @Test
    void professorForaDaUepNaoPodeAprovar() {
        Usuario professorForaDaUep = professor();
        org.mockito.Mockito.doThrow(new AccessDeniedException("UEP oposta"))
                .when(authorizationService).exigirAprovacaoDocente(any(Canteiro.class),
                        org.mockito.ArgumentMatchers.same(professorForaDaUep));

        assertThatThrownBy(() -> service.aprovarFicha("canteiro-01",
                new com.gestao.uep.domain.canteiro.dto.AprovarFichaCampoDTO("Parecer"), professorForaDaUep))
                .isInstanceOf(AccessDeniedException.class);

        verify(authorizationService).exigirAprovacaoDocente(canteiro, professorForaDaUep);
        verify(fichaRepository, never()).save(any(FichaCampo.class));
    }

    @Test
    void buscarDetalheEBuscarFichaInformaMesmoPodeAprovar() {
        Usuario prof = professor();
        Usuario alunoAutor = alunoComId("32222222-2222-2222-2222-222222222222");
        FichaCampo ficha = new FichaCampo(canteiro);
        ficha.setStatusEntrega("entregue");
        ficha.setProduzidoPor(alunoAutor);
        when(fichaRepository.findByCanteiroId("canteiro-01")).thenReturn(Optional.of(ficha));
        when(responsavelRepository.findByCanteiroIdOrderByOrdem("canteiro-01")).thenReturn(List.of());
        when(authorizationService.podeAprovarDocente(canteiro, prof)).thenReturn(true);

        assertThat(service.buscarFicha("canteiro-01", prof).podeAprovar()).isTrue();
        assertThat(service.buscarDetalhe("canteiro-01", prof).ficha().podeAprovar()).isTrue();
    }

    @Test
    void fichaOcultaAcaoDeAprovacaoParaQuemParticipouDaProducao() {
        Usuario prof = professor();
        FichaCampo ficha = new FichaCampo(canteiro);
        ficha.setStatusEntrega("entregue");
        when(fichaRepository.findByCanteiroId("canteiro-01")).thenReturn(Optional.of(ficha));
        when(historicoRepository.findAutoresProducaoByCanteiroIdAndCiclo(
                org.mockito.ArgumentMatchers.eq("canteiro-01"),
                org.mockito.ArgumentMatchers.eq(1),
                any()))
                .thenReturn(java.util.Set.of(prof.getId()));
        when(authorizationService.podeAprovarDocente(canteiro, prof)).thenReturn(true);

        assertThat(service.buscarFicha("canteiro-01", prof).podeAprovar()).isFalse();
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
    void fichaEntregueNaoPodeSerEditadaAteDevolucao() {
        FichaCampo persistida = new FichaCampo(canteiro);
        persistida.setStatusEntrega("entregue");
        when(fichaRepository.findByCanteiroIdForUpdate("canteiro-01")).thenReturn(Optional.of(persistida));

        assertThatThrownBy(() -> service.atualizarFicha("canteiro-01", dados("Cultura alterada"),
                alunoComId("11111111-1111-1111-1111-111111111111")))
                .isInstanceOf(org.springframework.web.server.ResponseStatusException.class)
                .hasMessageContaining("Ficha entregue não pode ser alterada");

        verify(fichaRepository, never()).save(any(FichaCampo.class));
    }

    @Test
    void atualizacaoComPayloadVazioEhRejeitada() {
        assertThatThrownBy(() -> service.atualizarFicha("canteiro-01", dados(null), professor()))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("ao menos um campo");

        verify(fichaRepository, never()).save(any(FichaCampo.class));
    }

    @Test
    void professorDevolveFichaEntregueEAlunoCorrigeEReentregaNoMesmoCiclo() {
        FichaCampo persistida = new FichaCampo(canteiro);
        persistida.setCultura("Alface");
        persistida.setStatusEntrega("entregue");
        persistida.setCicloProducao(1);
        Usuario aluno = alunoComId("11111111-1111-1111-1111-111111111111");
        Usuario prof = professor();
        when(fichaRepository.findByCanteiroIdForUpdate("canteiro-01")).thenReturn(Optional.of(persistida));
        when(fichaRepository.save(any(FichaCampo.class))).thenAnswer(call -> call.getArgument(0));
        when(historicoService.snapshot(persistida)).thenAnswer(call -> java.util.Map.of(
                "statusEntrega", persistida.getStatusEntrega(),
                "cultura", persistida.getCultura() == null ? "" : persistida.getCultura()));

        FichaCampoDTO devolvida = service.devolverFicha("canteiro-01",
                new com.gestao.uep.domain.canteiro.dto.DevolverFichaCampoDTO("Corrigir adubacao"), prof);
        assertThat(devolvida.statusEntrega()).isEqualTo("devolvida");
        assertThat(devolvida.cicloProducao()).isEqualTo(1);
        assertThat(devolvida.justificativaDevolucao()).isEqualTo("Corrigir adubacao");
        assertThat(devolvida.devolvidoPor()).isEqualTo("ana@uep.br");

        service.atualizarFicha("canteiro-01", dados("Alface corrigida"), aluno);
        FichaCampoDTO reentregue = service.entregarFicha("canteiro-01", aluno);
        assertThat(reentregue.statusEntrega()).isEqualTo("entregue");
        assertThat(reentregue.cicloProducao()).isEqualTo(1);
    }

    @Test
    void professorReabreFichaAprovadaIncrementaCicloEArquivaCicloAnterior() {
        FichaCampo persistida = new FichaCampo(canteiro);
        persistida.setGrupo("Grupo 1");
        persistida.setTurma("2026.2");
        persistida.setCultura("Alface");
        persistida.setDataPlantio("2026-11-01");
        persistida.setEspacamento("0,3 m x 0,3 m");
        persistida.setAdubacao("Composto");
        persistida.setObs("Observacao ciclo 1");
        persistida.setAreaCanteiroM2(new java.math.BigDecimal("8.50"));
        persistida.setPrevisaoColheitaKg(new java.math.BigDecimal("12.00"));
        persistida.setStatusEntrega("aprovado");
        persistida.setVistoAssinado(true);
        persistida.setParecer("Aprovado ciclo 1");
        persistida.setDataVisto("2026-12-09");
        persistida.setCicloProducao(1);
        Usuario aluno = alunoComId("11111111-1111-1111-1111-111111111111");
        Usuario prof = professor();
        persistida.setProduzidoPor(aluno);
        persistida.setEntreguePor(aluno);
        persistida.setAprovadoPor(prof);
        when(fichaRepository.findByCanteiroIdForUpdate("canteiro-01")).thenReturn(Optional.of(persistida));
        when(fichaRepository.save(any(FichaCampo.class))).thenAnswer(call -> call.getArgument(0));
        when(responsavelRepository.findByCanteiroIdOrderByOrdem("canteiro-01")).thenReturn(List.of());
        when(historicoService.snapshot(persistida)).thenReturn(java.util.Map.of("statusEntrega", "aprovado"));

        FichaCampoDTO reaberta = service.reabrirFicha("canteiro-01",
                new com.gestao.uep.domain.canteiro.dto.ReabrirFichaCampoDTO("Novo plantio ciclo 2"), prof);

        assertThat(reaberta.statusEntrega()).isEqualTo("em_andamento");
        assertThat(reaberta.cicloProducao()).isEqualTo(2);
        assertThat(reaberta.vistoAssinado()).isFalse();
        assertThat(reaberta.parecer()).isNull();
        assertThat(reaberta.justificativaReabertura()).isEqualTo("Novo plantio ciclo 2");
        assertThat(reaberta.reabertoPor()).isEqualTo("ana@uep.br");
        // Nenhum dado agronomico do ciclo anterior e herdado pelo novo ciclo
        assertThat(reaberta.cultura()).isNull();
        assertThat(reaberta.grupo()).isNull();
        assertThat(reaberta.dataPlantio()).isNull();
        assertThat(reaberta.espacamento()).isNull();
        assertThat(reaberta.adubacao()).isNull();
        assertThat(reaberta.obs()).isNull();
        assertThat(reaberta.areaCanteiroM2()).isNull();
        assertThat(persistida.getPrevisaoColheitaKg()).isNull();
        // Dados estruturais preservados
        assertThat(reaberta.canteiroCodigo()).isEqualTo("C01");
        assertThat(reaberta.turma()).isEqualTo("2026.2");
        verify(cicloRepository).save(any(com.gestao.uep.domain.canteiro.FichaCampoCiclo.class));
        verify(historicoService).registrarDiferencas(any(), org.mockito.ArgumentMatchers.same(persistida),
                org.mockito.ArgumentMatchers.same(prof), org.mockito.ArgumentMatchers.eq(1));
    }

    @Test
    void buscarDetalheRetornaPodeEditarConsistenteComEstadoEAutorizacao() {
        Usuario aluno = alunoComId("11111111-1111-1111-1111-111111111111");
        Usuario profUep = professor();
        Usuario profOutraUep = new Usuario("Outro", "outro@uep.br", "hash", UsuarioRole.PROFESSOR);
        profOutraUep.alterarUep("fruticultura");
        Usuario admin = new Usuario("Admin", "admin@uep.br", "hash", UsuarioRole.ADMIN);
        when(responsavelRepository.findByCanteiroIdOrderByOrdem("canteiro-01")).thenReturn(List.of());
        when(authorizationService.podeEditar(canteiro, aluno)).thenReturn(true);
        when(authorizationService.podeEditar(canteiro, profUep)).thenReturn(true);

        for (String statusEditavel : List.of("em_andamento", "devolvida")) {
            FichaCampo f = new FichaCampo(canteiro);
            f.setStatusEntrega(statusEditavel);
            when(fichaRepository.findByCanteiroId("canteiro-01")).thenReturn(Optional.of(f));
            assertThat(service.buscarDetalhe("canteiro-01", aluno).podeEditar()).isTrue();
            assertThat(service.buscarDetalhe("canteiro-01", profUep).podeEditar()).isTrue();
        }
        for (String statusBloqueado : List.of("entregue", "aprovado")) {
            FichaCampo f = new FichaCampo(canteiro);
            f.setStatusEntrega(statusBloqueado);
            when(fichaRepository.findByCanteiroId("canteiro-01")).thenReturn(Optional.of(f));
            assertThat(service.buscarDetalhe("canteiro-01", aluno).podeEditar()).isFalse();
            assertThat(service.buscarDetalhe("canteiro-01", profUep).podeEditar()).isFalse();
        }

        org.mockito.Mockito.doThrow(new AccessDeniedException("negado"))
                .when(authorizationService).exigirLeitura(
                        org.mockito.ArgumentMatchers.same(canteiro),
                        org.mockito.ArgumentMatchers.same(profOutraUep));
        org.mockito.Mockito.doThrow(new AccessDeniedException("negado"))
                .when(authorizationService).exigirLeitura(
                        org.mockito.ArgumentMatchers.same(canteiro),
                        org.mockito.ArgumentMatchers.same(admin));
        assertThatThrownBy(() -> service.buscarDetalhe("canteiro-01", profOutraUep))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.buscarDetalhe("canteiro-01", admin))
                .isInstanceOf(AccessDeniedException.class);
    }

    @Test
    void listarCiclosExigeLeituraEMapeiaCiclosArquivados() {
        Usuario prof = professor();
        FichaCampo f = new FichaCampo(canteiro);
        f.setCultura("Alface");
        f.setStatusEntrega("aprovado");
        f.setVistoAssinado(true);
        f.setParecer("Ok");
        var ciclo = com.gestao.uep.domain.canteiro.FichaCampoCiclo.from(
                f, "aluno@discente.ifpe.edu.br", prof, "2026-12-10", "Novo ciclo", Instant.now());
        when(cicloRepository.findAllByCanteiroIdOrderByCicloProducaoDesc("canteiro-01")).thenReturn(List.of(ciclo));

        var ciclos = service.listarCiclos("canteiro-01", prof);

        verify(authorizationService).exigirLeitura(canteiro, prof);
        assertThat(ciclos).singleElement().satisfies(dto -> {
            assertThat(dto.cicloProducao()).isEqualTo(1);
            assertThat(dto.cultura()).isEqualTo("Alface");
            assertThat(dto.parecer()).isEqualTo("Ok");
        });
    }

    @Test
    void substituirResponsaveisEhBloqueadoEmFichaAprovada() {
        FichaCampo aprovada = new FichaCampo(canteiro);
        aprovada.setStatusEntrega("aprovado");
        when(fichaRepository.findByCanteiroIdForUpdate("canteiro-01")).thenReturn(Optional.of(aprovada));

        assertThatThrownBy(() -> service.substituirResponsaveis("canteiro-01",
                new ResponsaveisDTO(List.of(), 0L, true), professor()))
                .isInstanceOf(org.springframework.web.server.ResponseStatusException.class)
                .hasMessageContaining("ficha aprovada");

        verify(responsavelRepository, never()).deleteByCanteiroId(any());
    }

    @Test
    void adminRecebeAcessoNegadoAoListarCanteiros() {
        Usuario admin = new Usuario("Admin", "admin@ifpe.edu.br", "hash", UsuarioRole.ADMIN);
        when(authorizationService.eAdmin(admin)).thenReturn(true);

        assertThatThrownBy(() -> service.listar(admin))
                .isInstanceOf(AccessDeniedException.class);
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

        service.atualizarFicha("canteiro-01", dados("Alface"), autora);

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
        verify(historicoService).registrarAlteracaoManual(canteiro, 1, professor, "responsaveis", null,
                primeiro.getEmail() + ", " + segundo.getEmail());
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
        org.springframework.test.util.ReflectionTestUtils.setField(professor, "id",
                UUID.fromString("31111111-1111-1111-1111-111111111111"));
        professor.alterarUep("olericultura");
        return professor;
    }

    private Usuario alunoComId(String uuid) {
        Usuario aluno = new Usuario("Aluno", "aluno@discente.ifpe.edu.br", "hash", UsuarioRole.ALUNO);
        org.springframework.test.util.ReflectionTestUtils.setField(aluno, "id", UUID.fromString(uuid));
        return aluno;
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
                null, null, null, null, null, null, null, null);
    }
}
