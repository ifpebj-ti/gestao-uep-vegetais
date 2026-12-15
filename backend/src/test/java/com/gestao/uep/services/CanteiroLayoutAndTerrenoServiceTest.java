package com.gestao.uep.services;

import com.gestao.uep.domain.canteiro.Canteiro;
import com.gestao.uep.domain.canteiro.CanteiroRepository;
import com.gestao.uep.domain.canteiro.CanteiroResponsavelRepository;
import com.gestao.uep.domain.canteiro.FichaCampo;
import com.gestao.uep.domain.canteiro.FichaCampoCicloRepository;
import com.gestao.uep.domain.canteiro.FichaCampoRepository;
import com.gestao.uep.domain.canteiro.HistoricoFichaCampoRepository;
import com.gestao.uep.domain.canteiro.TerrenoUep;
import com.gestao.uep.domain.canteiro.TerrenoUepRepository;
import com.gestao.uep.domain.canteiro.TipoCanteiro;
import com.gestao.uep.domain.canteiro.TipoFormatoTerreno;
import com.gestao.uep.domain.canteiro.dto.AtualizarCanteiroDTO;
import com.gestao.uep.domain.canteiro.dto.AtualizarTerrenoUepDTO;
import com.gestao.uep.domain.canteiro.dto.CanteiroResumoDTO;
import com.gestao.uep.domain.canteiro.dto.CriarCanteiroDTO;
import com.gestao.uep.domain.canteiro.dto.PosicaoCanteiroDTO;
import com.gestao.uep.domain.canteiro.dto.TerrenoUepDTO;
import com.gestao.uep.domain.fruticultura.EquipamentoPomarRepository;
import com.gestao.uep.domain.fruticultura.ManejoPomarRepository;
import com.gestao.uep.domain.fruticultura.PlantaPomarRepository;
import com.gestao.uep.domain.fruticultura.QuadraPomar;
import com.gestao.uep.domain.fruticultura.QuadraPomarRepository;
import com.gestao.uep.domain.fruticultura.QuadraPomarResponsavelRepository;
import com.gestao.uep.domain.usuario.Uep;
import com.gestao.uep.domain.usuario.Usuario;
import com.gestao.uep.domain.usuario.UsuarioRepository;
import com.gestao.uep.domain.usuario.UsuarioRole;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class CanteiroLayoutAndTerrenoServiceTest {

    @Mock private CanteiroRepository canteiroRepository;
    @Mock private CanteiroResponsavelRepository responsavelRepository;
    @Mock private FichaCampoRepository fichaRepository;
    @Mock private FichaCampoCicloRepository cicloRepository;
    @Mock private UsuarioRepository usuarioRepository;
    @Mock private CanteiroAuthorizationService authorizationService;
    @Mock private PrevisaoColheitaService previsaoColheitaService;
    @Mock private FichaCampoHistoricoService historicoService;
    @Mock private HistoricoFichaCampoRepository historicoRepository;
    @Mock private AuditoriaService auditoria;
    @Mock private TerrenoUepRepository terrenoRepository;

    @Mock private QuadraPomarRepository quadraRepository;
    @Mock private PlantaPomarRepository plantaRepository;
    @Mock private ManejoPomarRepository manejoRepository;
    @Mock private EquipamentoPomarRepository equipamentoRepository;
    @Mock private QuadraPomarResponsavelRepository quadraResponsavelRepository;
    @Mock private FruticulturaAuthorizationService fruticulturaAuth;

    private CanteiroService canteiroService;
    private FruticulturaService fruticulturaService;
    private Usuario professorOleri;
    private Usuario professorFruti;
    private TerrenoUep terrenoOleri;

    @BeforeEach
    void setUp() {
        Clock clock = Clock.fixed(Instant.parse("2026-12-14T12:00:00Z"), ZoneOffset.UTC);
        canteiroService = new CanteiroService(
                canteiroRepository,
                responsavelRepository,
                fichaRepository,
                cicloRepository,
                usuarioRepository,
                authorizationService,
                previsaoColheitaService,
                historicoService,
                historicoRepository,
                clock,
                auditoria,
                terrenoRepository
        );
        fruticulturaService = new FruticulturaService(
                quadraRepository,
                plantaRepository,
                manejoRepository,
                equipamentoRepository,
                quadraResponsavelRepository,
                usuarioRepository,
                fruticulturaAuth,
                auditoria,
                terrenoRepository
        );

        professorOleri = new Usuario(UUID.randomUUID(), "Prof Oleri", "prof.oleri@belojardim.ifpe.edu.br", "hash", null, UsuarioRole.PROFESSOR, true);
        professorOleri.alterarUep(Uep.OLERICULTURA);

        professorFruti = new Usuario(UUID.randomUUID(), "Prof Fruti", "prof.fruti@belojardim.ifpe.edu.br", "hash", null, UsuarioRole.PROFESSOR, true);
        professorFruti.alterarUep(Uep.FRUTICULTURA);

        terrenoOleri = new TerrenoUep(
                Uep.OLERICULTURA,
                "UEP Olericultura",
                new BigDecimal("40.00"),
                new BigDecimal("60.00"),
                new BigDecimal("-20.00"),
                new BigDecimal("-30.00"),
                new BigDecimal("1.00"),
                TipoFormatoTerreno.RETANGULAR
        );
        ReflectionTestUtils.invokeMethod(terrenoOleri, "aoCriar");
    }

    @Test
    void deveListarCriarAtualizarEDesativarCanteiroNoLayout() {
        when(terrenoRepository.findById(Uep.OLERICULTURA)).thenReturn(Optional.of(terrenoOleri));
        when(canteiroRepository.saveAndFlush(any(Canteiro.class))).thenAnswer(inv -> {
            Canteiro c = inv.getArgument(0);
            ReflectionTestUtils.invokeMethod(c, "aoCriar");
            return c;
        });

        PosicaoCanteiroDTO pos = new PosicaoCanteiroDTO(
                new BigDecimal("0.00"), new BigDecimal("0.00"),
                new BigDecimal("5.20"), new BigDecimal("1.60"),
                new BigDecimal("0.0000")
        );

        // Criar com sucesso
        CanteiroResumoDTO criado = canteiroService.criar(
                new CriarCanteiroDTO("c30", "Canteiro 30", TipoCanteiro.HORTALICA, "Setor A", pos),
                professorOleri
        );
        assertEquals("C30", criado.codigo());

        // Criar validações de erro
        assertThrows(IllegalArgumentException.class, () -> canteiroService.criar(null, professorOleri));
        assertThrows(IllegalArgumentException.class, () ->
                canteiroService.criar(new CriarCanteiroDTO("", "Nome", TipoCanteiro.HORTALICA, null, pos), professorOleri));
        assertThrows(IllegalArgumentException.class, () ->
                canteiroService.criar(new CriarCanteiroDTO("C31!", "Nome", TipoCanteiro.HORTALICA, null, pos), professorOleri));
        assertThrows(IllegalArgumentException.class, () ->
                canteiroService.criar(new CriarCanteiroDTO("C31", "Nome", TipoCanteiro.COMPOSTEIRA, null, pos), professorOleri));
        assertThrows(IllegalArgumentException.class, () ->
                canteiroService.criar(new CriarCanteiroDTO("C31", "Nome", TipoCanteiro.HORTALICA, null, null), professorOleri));

        // Fora do terreno
        PosicaoCanteiroDTO fora = new PosicaoCanteiroDTO(
                new BigDecimal("50.00"), new BigDecimal("0.00"),
                new BigDecimal("5.20"), new BigDecimal("1.60"),
                BigDecimal.ZERO
        );
        assertThrows(IllegalArgumentException.class, () ->
                canteiroService.criar(new CriarCanteiroDTO("C32", "Fora", TipoCanteiro.HORTALICA, null, fora), professorOleri));

        // Código duplicado
        when(canteiroRepository.existsByUepAndCodigoIgnoreCaseAndAtivoTrue(Uep.OLERICULTURA, "C30")).thenReturn(true);
        assertThrows(CanteiroConflictException.class, () ->
                canteiroService.criar(new CriarCanteiroDTO("C30", "Dup", TipoCanteiro.HORTALICA, null, pos), professorOleri));

        // Listar por layout
        Canteiro existente = new Canteiro("c-30", "C30", "Canteiro 30", Uep.OLERICULTURA,
                TipoCanteiro.HORTALICA, "Setor A", BigDecimal.ZERO, BigDecimal.ZERO,
                new BigDecimal("5.20"), new BigDecimal("1.60"), BigDecimal.ZERO, professorOleri);
        ReflectionTestUtils.invokeMethod(existente, "aoCriar");

        when(canteiroRepository.findAllByUepAndAtivoTrueOrderByCodigoAsc(Uep.OLERICULTURA)).thenReturn(List.of(existente));
        when(fichaRepository.findAllByCanteiroIdIn(List.of("c-30"))).thenReturn(List.of());
        when(responsavelRepository.findAllByCanteiroIdsWithUsuarios(List.of("c-30"))).thenReturn(List.of());

        List<CanteiroResumoDTO> lista = canteiroService.listarPorLayout(professorOleri);
        assertEquals(1, lista.size());

        // Atualizar layout com sucesso e atualização da ficha vinculada
        when(canteiroRepository.findByIdAndAtivoTrue("c-30")).thenReturn(Optional.of(existente));
        FichaCampo ficha = new FichaCampo();
        ficha.setCanteiro(existente);
        when(fichaRepository.findByCanteiroIdForUpdate("c-30")).thenReturn(Optional.of(ficha));
        when(fichaRepository.findByCanteiroId("c-30")).thenReturn(Optional.of(ficha));
        when(responsavelRepository.findByCanteiroIdOrderByOrdem("c-30")).thenReturn(List.of());

        CanteiroResumoDTO atualizado = canteiroService.atualizar(
                "c-30",
                new AtualizarCanteiroDTO("C30-B", "Canteiro 30B", TipoCanteiro.HORTALICA, "Setor B", pos, 0L),
                professorOleri
        );
        assertEquals("C30-B", atualizado.codigo());
        verify(fichaRepository).save(ficha);

        // Conflito de versão ao atualizar e desativar
        assertThrows(CanteiroConflictException.class, () ->
                canteiroService.atualizar("c-30", new AtualizarCanteiroDTO("C30-C", "N", TipoCanteiro.HORTALICA, null, pos, 99L), professorOleri));
        assertThrows(IllegalArgumentException.class, () -> canteiroService.atualizar("c-30", null, professorOleri));
        assertThrows(IllegalArgumentException.class, () -> canteiroService.desativar("c-30", null, professorOleri));
        assertThrows(CanteiroConflictException.class, () -> canteiroService.desativar("c-30", 99L, professorOleri));

        // Desativar com sucesso
        canteiroService.desativar("c-30", 0L, professorOleri);
        assertFalse(existente.isAtivo());
        assertNotNull(existente.getDesativadoEm());

        // Infraestrutura não pode ser desativada
        Canteiro infra = new Canteiro("c-infra", "INFRA", "Composteira", Uep.OLERICULTURA,
                TipoCanteiro.COMPOSTEIRA, null, BigDecimal.ZERO, BigDecimal.ZERO,
                new BigDecimal("5.20"), new BigDecimal("1.60"), BigDecimal.ZERO, professorOleri);
        when(canteiroRepository.findByIdAndAtivoTrue("c-infra")).thenReturn(Optional.of(infra));
        assertThrows(IllegalArgumentException.class, () -> canteiroService.desativar("c-infra", 0L, professorOleri));

        // Canteiro de outra UEP -> AccessDenied
        Canteiro outroUep = new Canteiro("c-fruti", "CF1", "Outro", Uep.FRUTICULTURA);
        when(canteiroRepository.findByIdAndAtivoTrue("c-fruti")).thenReturn(Optional.of(outroUep));
        assertThrows(AccessDeniedException.class, () -> canteiroService.listarResponsaveis("c-fruti", professorOleri));
    }

    @Test
    void deveBuscarEAtualizarTerrenoOlericulturaEFruticultura() {
        when(terrenoRepository.findById(Uep.OLERICULTURA)).thenReturn(Optional.of(terrenoOleri));
        when(terrenoRepository.saveAndFlush(any(TerrenoUep.class))).thenAnswer(inv -> inv.getArgument(0));
        when(canteiroRepository.findAllByUepAndAtivoTrueOrderByCodigoAsc(Uep.OLERICULTURA)).thenReturn(List.of());

        TerrenoUepDTO atual = canteiroService.buscarTerrenoOlericultura(professorOleri);
        assertEquals("UEP Olericultura", atual.nomeArea());

        TerrenoUepDTO atualizado = canteiroService.atualizarTerrenoOlericultura(
                new AtualizarTerrenoUepDTO("Nova Area", new BigDecimal("50.00"), new BigDecimal("70.00"),
                        new BigDecimal("1.00"), TipoFormatoTerreno.RETANGULAR, 0L),
                professorOleri
        );
        assertEquals("Nova Area", atualizado.nomeArea());

        assertThrows(IllegalArgumentException.class, () -> canteiroService.atualizarTerrenoOlericultura(null, professorOleri));
        assertThrows(CanteiroConflictException.class, () -> canteiroService.atualizarTerrenoOlericultura(
                new AtualizarTerrenoUepDTO("Area", new BigDecimal("50.00"), new BigDecimal("70.00"),
                        new BigDecimal("1.00"), TipoFormatoTerreno.RETANGULAR, 5L),
                professorOleri
        ));

        // Terreno Fruticultura (cria default quando ausente e valida quadras dentro dos limites)
        TerrenoUep terrenoFruti = new TerrenoUep(
                Uep.FRUTICULTURA, "Pomar", new BigDecimal("120.00"), new BigDecimal("80.00"),
                BigDecimal.ZERO, BigDecimal.ZERO, new BigDecimal("2.00"), TipoFormatoTerreno.RETANGULAR
        );
        when(terrenoRepository.findById(Uep.FRUTICULTURA))
                .thenReturn(Optional.empty())
                .thenReturn(Optional.of(terrenoFruti));

        TerrenoUepDTO frutiCriado = fruticulturaService.buscarTerreno(professorFruti);
        assertNotNull(frutiCriado);

        QuadraPomar quadra = new QuadraPomar();
        ReflectionTestUtils.setField(quadra, "codigo", "Q1");
        ReflectionTestUtils.setField(quadra, "origemXPx", 10);
        ReflectionTestUtils.setField(quadra, "origemYPx", 10);
        ReflectionTestUtils.setField(quadra, "colunas", 2);
        ReflectionTestUtils.setField(quadra, "linhas", 2);
        ReflectionTestUtils.setField(quadra, "passoXPx", new BigDecimal("20"));
        ReflectionTestUtils.setField(quadra, "passoYPx", new BigDecimal("20"));
        ReflectionTestUtils.setField(quadra, "larguraPx", new BigDecimal("20"));
        ReflectionTestUtils.setField(quadra, "alturaPx", new BigDecimal("20"));
        ReflectionTestUtils.setField(quadra, "rotacaoGraus", BigDecimal.ZERO);

        when(quadraRepository.findAllAtivasComCulturas()).thenReturn(List.of(quadra));

        TerrenoUepDTO frutiAtualizado = fruticulturaService.atualizarTerreno(
                new AtualizarTerrenoUepDTO("Pomar Atualizado", new BigDecimal("100.00"), new BigDecimal("80.00"),
                        new BigDecimal("2.00"), TipoFormatoTerreno.RETANGULAR, 0L),
                professorFruti
        );
        assertEquals("Pomar Atualizado", frutiAtualizado.nomeArea());

        // Quadra excedendo limites do terreno reduzido
        assertThrows(IllegalArgumentException.class, () -> fruticulturaService.atualizarTerreno(
                new AtualizarTerrenoUepDTO("Pomar Pequeno", new BigDecimal("1.00"), new BigDecimal("1.00"),
                        new BigDecimal("1.00"), TipoFormatoTerreno.RETANGULAR, 0L),
                professorFruti
        ));
        assertThrows(IllegalArgumentException.class, () -> fruticulturaService.atualizarTerreno(null, professorFruti));
        assertThrows(FruticulturaConflictException.class, () -> fruticulturaService.atualizarTerreno(
                new AtualizarTerrenoUepDTO("Pomar", new BigDecimal("100.00"), new BigDecimal("80.00"),
                        new BigDecimal("2.00"), TipoFormatoTerreno.RETANGULAR, 99L),
                professorFruti
        ));
    }
}
