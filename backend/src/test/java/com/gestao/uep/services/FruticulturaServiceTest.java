package com.gestao.uep.services;

import com.gestao.uep.domain.canteiro.CanteiroResponsavelRepository;
import com.gestao.uep.domain.canteiro.TerrenoUep;
import com.gestao.uep.domain.canteiro.TerrenoUepRepository;
import com.gestao.uep.domain.canteiro.TipoFormatoTerreno;
import com.gestao.uep.domain.canteiro.dto.AtualizarTerrenoUepDTO;
import com.gestao.uep.domain.canteiro.dto.TerrenoUepDTO;
import com.gestao.uep.domain.fruticultura.CategoriaEquipamentoPomar;
import com.gestao.uep.domain.fruticultura.EquipamentoPomar;
import com.gestao.uep.domain.fruticultura.EquipamentoPomarRepository;
import com.gestao.uep.domain.fruticultura.EstadoEquipamentoPomar;
import com.gestao.uep.domain.fruticultura.EstadoPlantaPomar;
import com.gestao.uep.domain.fruticultura.ManejoPomar;
import com.gestao.uep.domain.fruticultura.ManejoPomarRepository;
import com.gestao.uep.domain.fruticultura.PlantaPomar;
import com.gestao.uep.domain.fruticultura.PlantaPomarRepository;
import com.gestao.uep.domain.fruticultura.QuadraPomar;
import com.gestao.uep.domain.fruticultura.QuadraPomarRepository;
import com.gestao.uep.domain.fruticultura.QuadraPomarResponsavel;
import com.gestao.uep.domain.fruticultura.QuadraPomarResponsavelRepository;
import com.gestao.uep.domain.fruticultura.SituacaoManejoPomar;
import com.gestao.uep.domain.fruticultura.TipoFruteira;
import com.gestao.uep.domain.fruticultura.TipoManejoPomar;
import com.gestao.uep.domain.fruticultura.TipoQuadraPomar;
import com.gestao.uep.domain.fruticultura.dto.EquipamentoPomarInputDTO;
import com.gestao.uep.domain.fruticultura.dto.ManejoPomarInputDTO;
import com.gestao.uep.domain.fruticultura.dto.PlantaPomarInputDTO;
import com.gestao.uep.domain.fruticultura.dto.QuadraPomarInputDTO;
import com.gestao.uep.domain.fruticultura.dto.QuadraPomarResponsaveisDTO;
import com.gestao.uep.domain.usuario.Usuario;
import com.gestao.uep.domain.usuario.UsuarioRepository;
import com.gestao.uep.domain.usuario.UsuarioRole;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.access.AccessDeniedException;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Arrays;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class FruticulturaServiceTest {

    @Mock private QuadraPomarRepository quadraRepository;
    @Mock private PlantaPomarRepository plantaRepository;
    @Mock private ManejoPomarRepository manejoRepository;
    @Mock private EquipamentoPomarRepository equipamentoRepository;
    @Mock private QuadraPomarResponsavelRepository responsavelRepository;
    @Mock private CanteiroResponsavelRepository canteiroResponsavelRepository;
    @Mock private UsuarioRepository usuarioRepository;
    @Mock private TerrenoUepRepository terrenoRepository;

    private FruticulturaService service;
    private Usuario professor;
    private Usuario professorOlericultura;
    private Usuario aluno;
    private QuadraPomar quadra;

    @BeforeEach
    void setUp() {
        AlunoUepVinculoService vinculoService = new AlunoUepVinculoService(
                canteiroResponsavelRepository, responsavelRepository);
        FruticulturaAuthorizationService authorization = new FruticulturaAuthorizationService(
                responsavelRepository, vinculoService);
        service = new FruticulturaService(
                quadraRepository, plantaRepository, manejoRepository, equipamentoRepository,
                responsavelRepository, usuarioRepository, authorization, terrenoRepository
        );
        professor = new Usuario(
                UUID.fromString("00000000-0000-0000-0000-000000000710"),
                "Prof Frut", "prof.frut@ifpe.edu.br", "hash", null, UsuarioRole.PROFESSOR, true);
        professor.alterarUep("fruticultura");

        professorOlericultura = new Usuario(
                UUID.fromString("00000000-0000-0000-0000-000000000711"),
                "Prof Oler", "prof.oler@ifpe.edu.br", "hash", null, UsuarioRole.PROFESSOR, true);
        professorOlericultura.alterarUep("olericultura");

        aluno = new Usuario(
                UUID.fromString("00000000-0000-0000-0000-000000000702"),
                "Aluno Teste", "aluno@discente.ifpe.edu.br", "hash", null, UsuarioRole.ALUNO, true);

        quadra = new QuadraPomar(
                "banana", "BA", "Banana", TipoQuadraPomar.FRUTEIRA, TipoFruteira.BANANA,
                List.of("Banana"), 1, 1, 4, 2,
                BigDecimal.ONE, BigDecimal.ONE, BigDecimal.ONE, BigDecimal.ONE, BigDecimal.ZERO, professor
        );
    }

    @Test
    void bloqueiaProfessorDeOlericulturaAntesDeConsultarRepositorioSemOracleDeExistencia() {
        assertThatThrownBy(() -> service.buscarQuadra("inexistente", professorOlericultura))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.atualizarQuadra("inexistente", input(0L), professorOlericultura))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.removerQuadra("inexistente", professorOlericultura))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.listarPlantas("inexistente", professorOlericultura))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.atualizarPlanta(UUID.randomUUID(), plantaInput(0L), professorOlericultura))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.listarManejos("inexistente", professorOlericultura))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.listarEquipamentos(professorOlericultura))
                .isInstanceOf(AccessDeniedException.class);

        verify(quadraRepository, never()).findAtivaComCulturasById(any());
        verify(plantaRepository, never()).findByIdWithQuadra(any());
    }

    @Test
    void listaQuadrasEmLoteSemNPlusOneParaProfessor() {
        QuadraPomar manga = new QuadraPomar(
                "manga", "MA", "Manga", TipoQuadraPomar.FRUTEIRA, TipoFruteira.MANGA,
                List.of("Manga"), 10, 10, 4, 2,
                BigDecimal.ONE, BigDecimal.ONE, BigDecimal.ONE, BigDecimal.ONE, BigDecimal.ZERO, professor
        );
        when(quadraRepository.findAllAtivasComCulturas()).thenReturn(List.of(quadra, manga));
        when(plantaRepository.findAllByQuadraIdsAndEstadoNot(List.of("banana", "manga"), EstadoPlantaPomar.REMOVIDA))
                .thenReturn(List.of());
        when(responsavelRepository.findAllByQuadraIdsWithUsuarios(List.of("banana", "manga")))
                .thenReturn(List.of(new QuadraPomarResponsavel(quadra, aluno)));

        var resultado = service.listarQuadras(professor);

        assertThat(resultado).hasSize(2);
        assertThat(resultado.getFirst().responsaveis()).hasSize(1);
        verify(plantaRepository, times(1)).findAllByQuadraIdsAndEstadoNot(anyList(), any());
        verify(responsavelRepository, times(1)).findAllByQuadraIdsWithUsuarios(anyList());
        verify(plantaRepository, never()).findAllByQuadraIdAndEstadoNotOrderByLinhaAscColunaAsc(any(), any());
    }

    @Test
    void alunoVinculadoListaSomenteSuasQuadrasEOmiteDadosDeOutrosAlunos() {
        when(responsavelRepository.existsByUsuarioIdAndQuadraAtivoTrue(aluno.getId())).thenReturn(true);
        when(responsavelRepository.findQuadraIdsByUsuarioId(aluno.getId())).thenReturn(List.of("banana"));
        when(quadraRepository.findAllAtivasComCulturasByIdIn(List.of("banana"))).thenReturn(List.of(quadra));
        when(plantaRepository.findAllByQuadraIdsAndEstadoNot(List.of("banana"), EstadoPlantaPomar.REMOVIDA))
                .thenReturn(List.of());

        var resultado = service.listarQuadras(aluno);

        assertThat(resultado).singleElement().satisfies(dto -> {
            assertThat(dto.id()).isEqualTo("banana");
            assertThat(dto.podeEditar()).isFalse();
            assertThat(dto.responsaveis()).extracting(r -> r.id()).containsExactly(aluno.getId());
        });
        verify(responsavelRepository, never()).findAllByQuadraIdsWithUsuarios(anyList());
    }

    @Test
    void alunoSemVinculoRecebeAccessDeniedEmQuadrasEEquipamentos() {
        when(responsavelRepository.existsByUsuarioIdAndQuadraAtivoTrue(aluno.getId())).thenReturn(false);

        assertThatThrownBy(() -> service.listarQuadras(aluno)).isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.buscarQuadra("banana", aluno)).isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.listarEquipamentos(aluno)).isInstanceOf(AccessDeniedException.class);
    }

    @Test
    void rejeitaAtualizacaoDeQuadraComVersaoAntigaEComCodigoDuplicadoComCodigosDistintos() {
        when(quadraRepository.findAtivaComCulturasById("banana")).thenReturn(Optional.of(quadra));

        assertThatThrownBy(() -> service.atualizarQuadra("banana", input(99L), professor))
                .isInstanceOf(FruticulturaConflictException.class)
                .extracting(ex -> ((FruticulturaConflictException) ex).getCodigo())
                .isEqualTo(FruticulturaConflictException.CODIGO_CONFLITO_VERSAO);

        QuadraPomarInputDTO codigoNovo = new QuadraPomarInputDTO(
                "MA", "Banana", TipoQuadraPomar.FRUTEIRA, TipoFruteira.BANANA,
                List.of("Banana"), 1, 1, 4, 2,
                BigDecimal.ONE, BigDecimal.ONE, BigDecimal.ONE, BigDecimal.ONE, BigDecimal.ZERO, 0L
        );
        when(quadraRepository.existsByCodigoIgnoreCaseAndAtivoTrueAndIdNot("MA", "banana")).thenReturn(true);

        assertThatThrownBy(() -> service.atualizarQuadra("banana", codigoNovo, professor))
                .isInstanceOf(FruticulturaConflictException.class)
                .extracting(ex -> ((FruticulturaConflictException) ex).getCodigo())
                .isEqualTo(FruticulturaConflictException.CODIGO_DUPLICADO);
        verify(quadraRepository, never()).saveAndFlush(any());
    }

    @Test
    void permitePassoZeroQuandoDimensaoForUmERejeitaQuandoMaiorQueUm() {
        QuadraPomarInputDTO salaValida = new QuadraPomarInputDTO(
                "EQ2", "Sala 2", TipoQuadraPomar.EQUIPAMENTO, TipoFruteira.EQUIPAMENTO,
                List.of("Infraestrutura"), 10, 10, 1, 1,
                BigDecimal.ZERO, BigDecimal.ZERO, new BigDecimal("76"), new BigDecimal("64"), BigDecimal.ZERO, null
        );
        when(quadraRepository.existsByCodigoIgnoreCaseAndAtivoTrue("EQ2")).thenReturn(false);
        when(quadraRepository.saveAndFlush(any(QuadraPomar.class))).thenAnswer(inv -> inv.getArgument(0));
        when(plantaRepository.findAllByQuadraIdAndEstadoNotOrderByLinhaAscColunaAsc(any(), any()))
                .thenReturn(List.of());
        when(responsavelRepository.findAllByQuadraIdWithUsuarioOrderByUsuarioNome(any())).thenReturn(List.of());

        var criada = service.criarQuadra(salaValida, professor);
        assertThat(criada.passoXPx()).isEqualByComparingTo("0");
        assertThat(criada.passoYPx()).isEqualByComparingTo("0");

        QuadraPomarInputDTO passoZeroInvalido = new QuadraPomarInputDTO(
                "BA2", "Banana 2", TipoQuadraPomar.FRUTEIRA, TipoFruteira.BANANA,
                List.of("Banana"), 10, 10, 2, 1,
                BigDecimal.ZERO, BigDecimal.ZERO, new BigDecimal("20"), new BigDecimal("20"), BigDecimal.ZERO, null
        );
        assertThatThrownBy(() -> service.criarQuadra(passoZeroInvalido, professor))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("passoXPx");
    }

    @Test
    void rejeitaReducaoDeDimensoesQuandoHaPlantaForaDosNovosLimites() {
        when(quadraRepository.findAtivaComCulturasById("banana")).thenReturn(Optional.of(quadra));
        when(plantaRepository.existsPlantaForaDosLimites("banana", EstadoPlantaPomar.REMOVIDA, 2, 1))
                .thenReturn(true);

        QuadraPomarInputDTO reduzida = new QuadraPomarInputDTO(
                "BA", "Banana", TipoQuadraPomar.FRUTEIRA, TipoFruteira.BANANA,
                List.of("Banana"), 1, 1, 2, 1,
                BigDecimal.ONE, BigDecimal.ONE, BigDecimal.ONE, BigDecimal.ONE, BigDecimal.ZERO, 0L
        );

        assertThatThrownBy(() -> service.atualizarQuadra("banana", reduzida, professor))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("dimensoes");
    }

    @Test
    void removerQuadraInativaQuadraRemovePlantasELimpaResponsaveis() {
        PlantaPomar planta = new PlantaPomar(quadra, "P-01", "Banana", 0, 0, EstadoPlantaPomar.ATIVA);
        when(quadraRepository.findAtivaComCulturasById("banana")).thenReturn(Optional.of(quadra));
        when(plantaRepository.findAllByQuadraIdAndEstadoNotOrderByLinhaAscColunaAsc("banana", EstadoPlantaPomar.REMOVIDA))
                .thenReturn(List.of(planta));

        service.removerQuadra("banana", professor);

        assertThat(quadra.isAtivo()).isFalse();
        assertThat(planta.getEstado()).isEqualTo(EstadoPlantaPomar.REMOVIDA);
        verify(plantaRepository).saveAll(List.of(planta));
        verify(responsavelRepository).deleteAllByQuadraId("banana");
        verify(quadraRepository).saveAndFlush(quadra);
    }

    @Test
    void substituiResponsaveisComAlunoSemUepERejeitaCrossUepEIdNulo() {
        when(quadraRepository.findAtivaComCulturasById("banana")).thenReturn(Optional.of(quadra));

        assertThatThrownBy(() -> service.substituirResponsaveis(
                "banana", new QuadraPomarResponsaveisDTO(Arrays.asList((UUID) null)), professor))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("nulos");

        when(usuarioRepository.findAllByIdInForUpdate(List.of(aluno.getId()))).thenReturn(List.of(aluno));
        when(canteiroResponsavelRepository.existsByUsuarioIdAndUepNot(aluno.getId(), "fruticultura"))
                .thenReturn(true);

        assertThatThrownBy(() -> service.substituirResponsaveis(
                "banana", new QuadraPomarResponsaveisDTO(List.of(aluno.getId())), professor))
                .isInstanceOf(AccessDeniedException.class);
        verify(responsavelRepository, never()).deleteAllByQuadraId(any());

        when(canteiroResponsavelRepository.existsByUsuarioIdAndUepNot(aluno.getId(), "fruticultura"))
                .thenReturn(false);

        var resultado = service.substituirResponsaveis(
                "banana", new QuadraPomarResponsaveisDTO(List.of(aluno.getId())), professor);

        assertThat(resultado).hasSize(1);
        verify(responsavelRepository).deleteAllByQuadraId("banana");
        verify(responsavelRepository).save(any(QuadraPomarResponsavel.class));
    }

    @Test
    void validaCoordenadasPosicaoOcupadaVersaoEPlantaRemovidaEmPlantaPomar() {
        when(quadraRepository.findAtivaComCulturasById("banana")).thenReturn(Optional.of(quadra));

        PlantaPomarInputDTO foraLimites = new PlantaPomarInputDTO(
                "P-99", "Banana", 4, 0, EstadoPlantaPomar.ATIVA, null);
        assertThatThrownBy(() -> service.criarPlanta("banana", foraLimites, professor))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("coordenadas");

        PlantaPomarInputDTO ocupada = new PlantaPomarInputDTO(
                "P-01", "Banana", 1, 1, EstadoPlantaPomar.ATIVA, null);
        when(plantaRepository.existsByQuadraIdAndCodigoIgnoreCaseAndEstadoNot(
                "banana", "P-01", EstadoPlantaPomar.REMOVIDA)).thenReturn(false);
        when(plantaRepository.existsByQuadraIdAndColunaAndLinhaAndEstadoNot(
                "banana", 1, 1, EstadoPlantaPomar.REMOVIDA)).thenReturn(true);

        assertThatThrownBy(() -> service.criarPlanta("banana", ocupada, professor))
                .isInstanceOf(FruticulturaConflictException.class)
                .extracting(ex -> ((FruticulturaConflictException) ex).getCodigo())
                .isEqualTo(FruticulturaConflictException.CODIGO_POSICAO_OCUPADA);

        PlantaPomar existente = new PlantaPomar(quadra, "P-01", "Banana", 1, 1, EstadoPlantaPomar.ATIVA);
        UUID plantaId = UUID.randomUUID();
        when(plantaRepository.findByIdWithQuadra(plantaId)).thenReturn(Optional.of(existente));

        assertThatThrownBy(() -> service.atualizarPlanta(plantaId, plantaInput(99L), professor))
                .isInstanceOf(FruticulturaConflictException.class)
                .extracting(ex -> ((FruticulturaConflictException) ex).getCodigo())
                .isEqualTo(FruticulturaConflictException.CODIGO_CONFLITO_VERSAO);

        existente.remover();
        assertThatThrownBy(() -> service.atualizarPlanta(plantaId, plantaInput(0L), professor))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("planta removida");

        quadra.remover(professor);
        assertThatThrownBy(() -> service.atualizarPlanta(plantaId, plantaInput(0L), professor))
                .isInstanceOf(FruticulturaNotFoundException.class);
    }

    @Test
    void criaEListaManejoComJoinFetchERejeitaPlantaRemovidaOuDeOutraQuadra() {
        ManejoPomarInputDTO dados = new ManejoPomarInputDTO(
                null, TipoManejoPomar.ADUBACAO, "Adubacao de cobertura",
                Instant.parse("2026-01-10T10:00:00Z"), SituacaoManejoPomar.CONCLUIDO
        );
        ManejoPomar manejo = new ManejoPomar(
                quadra, null, dados.tipo(), dados.descricao(), dados.realizadoEm(), dados.situacao(), professor
        );
        when(quadraRepository.findAtivaComCulturasById("banana")).thenReturn(Optional.of(quadra));
        when(manejoRepository.saveAndFlush(any(ManejoPomar.class))).thenAnswer(inv -> inv.getArgument(0));
        when(manejoRepository.findAllByQuadraIdWithResponsavelOrderByRealizadoEmDesc("banana"))
                .thenReturn(List.of(manejo));

        assertThat(service.criarManejo("banana", dados, professor).descricao()).contains("cobertura");
        assertThat(service.listarManejos("banana", professor)).hasSize(1);

        PlantaPomar removida = new PlantaPomar(quadra, "P-REM", "Banana", 1, 1, EstadoPlantaPomar.REMOVIDA);
        UUID plantaId = UUID.randomUUID();
        when(plantaRepository.findByIdWithQuadra(plantaId)).thenReturn(Optional.of(removida));

        assertThatThrownBy(() -> service.criarManejo("banana", new ManejoPomarInputDTO(
                plantaId, TipoManejoPomar.PODA, "Poda", Instant.now(), SituacaoManejoPomar.PLANEJADO), professor))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("planta removida");

        QuadraPomar outraQuadra = new QuadraPomar(
                "manga", "MA", "Manga", TipoQuadraPomar.FRUTEIRA, TipoFruteira.MANGA,
                List.of("Manga"), 1, 1, 4, 2,
                BigDecimal.ONE, BigDecimal.ONE, BigDecimal.ONE, BigDecimal.ONE, BigDecimal.ZERO
        );
        PlantaPomar deOutra = new PlantaPomar(outraQuadra, "P-M1", "Manga", 0, 0, EstadoPlantaPomar.ATIVA);
        UUID outraId = UUID.randomUUID();
        when(plantaRepository.findByIdWithQuadra(outraId)).thenReturn(Optional.of(deOutra));

        assertThatThrownBy(() -> service.criarManejo("banana", new ManejoPomarInputDTO(
                outraId, TipoManejoPomar.PODA, "Poda", Instant.now(), SituacaoManejoPomar.PLANEJADO), professor))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("nao pertence a quadra");
    }

    @Test
    void criaAtualizaERemoveEquipamentoValidandoVersaoEQuantidades() {
        EquipamentoPomarInputDTO invalido = new EquipamentoPomarInputDTO(
                "Tesoura", CategoriaEquipamentoPomar.FERRAMENTA, 2, 3, "unidades",
                EstadoEquipamentoPomar.BOM, "Armario", null, null
        );
        assertThatThrownBy(() -> service.criarEquipamento(invalido, professor))
                .isInstanceOf(IllegalArgumentException.class);

        EquipamentoPomarInputDTO valido = new EquipamentoPomarInputDTO(
                "Tesoura", CategoriaEquipamentoPomar.FERRAMENTA, 4, 3, "unidades",
                EstadoEquipamentoPomar.BOM, "Armario", LocalDate.of(2026, 1, 10), 0L
        );
        EquipamentoPomar equipamento = new EquipamentoPomar(
                "Tesoura", CategoriaEquipamentoPomar.FERRAMENTA, 4, 3, "unidades",
                EstadoEquipamentoPomar.BOM, "Armario", valido.ultimaManutencao(), professor
        );
        UUID equipId = UUID.randomUUID();
        when(equipamentoRepository.saveAndFlush(any())).thenAnswer(inv -> inv.getArgument(0));
        when(equipamentoRepository.findById(equipId)).thenReturn(Optional.of(equipamento));
        when(equipamentoRepository.findAllByAtivoTrueOrderByNomeAsc()).thenReturn(List.of(equipamento));

        assertThat(service.criarEquipamento(valido, professor).nome()).isEqualTo("Tesoura");
        assertThat(service.atualizarEquipamento(equipId, valido, professor).quantidadeDisponivel()).isEqualTo(3);
        assertThat(service.listarEquipamentos(professor)).hasSize(1);

        EquipamentoPomarInputDTO versaoAntiga = new EquipamentoPomarInputDTO(
                "Tesoura", CategoriaEquipamentoPomar.FERRAMENTA, 4, 2, "unidades",
                EstadoEquipamentoPomar.BOM, "Armario", LocalDate.of(2026, 1, 10), 5L
        );
        assertThatThrownBy(() -> service.atualizarEquipamento(equipId, versaoAntiga, professor))
                .isInstanceOf(FruticulturaConflictException.class);

        service.removerEquipamento(equipId, professor);
        assertThat(equipamento.isAtivo()).isFalse();
    }

    @Test
    void buscarEAtualizarTerrenoFruticulturaComControleDePermissaoEVersao() {
        TerrenoUep terreno = new TerrenoUep(
                "fruticultura",
                "UEP Fruticultura - Pomar Experimental",
                new BigDecimal("160.00"),
                new BigDecimal("135.00"),
                BigDecimal.ZERO,
                BigDecimal.ZERO,
                new BigDecimal("1.00"),
                TipoFormatoTerreno.RETANGULAR
        );
        when(terrenoRepository.findById("fruticultura")).thenReturn(Optional.of(terreno));
        when(terrenoRepository.saveAndFlush(any(TerrenoUep.class))).thenAnswer(inv -> inv.getArgument(0));
        when(quadraRepository.findAllAtivasComCulturas()).thenReturn(List.of(quadra));

        TerrenoUepDTO buscado = service.buscarTerreno(professor);
        assertThat(buscado.uep()).isEqualTo("fruticultura");
        assertThat(buscado.largura()).isEqualByComparingTo("160.00");
        assertThat(buscado.comprimento()).isEqualByComparingTo("135.00");

        AtualizarTerrenoUepDTO dto = new AtualizarTerrenoUepDTO(
                "Pomar Expandido",
                new BigDecimal("175.00"),
                new BigDecimal("140.00"),
                new BigDecimal("1.00"),
                TipoFormatoTerreno.RETANGULAR,
                0L
        );
        TerrenoUepDTO atualizado = service.atualizarTerreno(dto, professor);
        assertThat(atualizado.nomeArea()).isEqualTo("Pomar Expandido");
        assertThat(atualizado.largura()).isEqualByComparingTo("175.00");
        assertThat(atualizado.comprimento()).isEqualByComparingTo("140.00");

        // Quadra rotacionada cujo extremo excede o novo terreno deve bloquear reducao sem gravar
        QuadraPomar quadraRotacionada = new QuadraPomar(
                "q-rot", "ROT", "Quadra Rotacionada",
                TipoQuadraPomar.FRUTEIRA, TipoFruteira.COCO, List.of("Coco"),
                500, 400, 10, 2,
                new BigDecimal("25.000"), new BigDecimal("25.000"),
                new BigDecimal("20.000"), new BigDecimal("20.000"),
                new BigDecimal("45.000")
        );
        when(quadraRepository.findAllAtivasComCulturas()).thenReturn(List.of(quadraRotacionada));
        AtualizarTerrenoUepDTO reducaoInvalida = new AtualizarTerrenoUepDTO(
                "Pomar Pequeno",
                new BigDecimal("110.00"),
                new BigDecimal("90.00"),
                new BigDecimal("1.00"),
                TipoFormatoTerreno.RETANGULAR,
                0L
        );
        assertThatThrownBy(() -> service.atualizarTerreno(reducaoInvalida, professor))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("ROT");
        verify(terrenoRepository, times(1)).saveAndFlush(any(TerrenoUep.class));
        assertThat(terreno.getLarguraM()).isEqualByComparingTo("175.00");
        assertThat(terreno.getComprimentoM()).isEqualByComparingTo("140.00");

        AtualizarTerrenoUepDTO versaoDesatualizada = new AtualizarTerrenoUepDTO(
                "Pomar Antigo",
                new BigDecimal("150.00"),
                new BigDecimal("120.00"),
                new BigDecimal("1.00"),
                TipoFormatoTerreno.RETANGULAR,
                5L
        );
        assertThatThrownBy(() -> service.atualizarTerreno(versaoDesatualizada, professor))
                .isInstanceOf(FruticulturaConflictException.class);

        assertThatThrownBy(() -> service.buscarTerreno(professorOlericultura))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.atualizarTerreno(dto, professorOlericultura))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.atualizarTerreno(dto, aluno))
                .isInstanceOf(AccessDeniedException.class);
    }

    private QuadraPomarInputDTO input(Long versao) {
        return new QuadraPomarInputDTO(
                "BA", "Banana", TipoQuadraPomar.FRUTEIRA, TipoFruteira.BANANA,
                List.of("Banana"), 1, 1, 4, 2,
                BigDecimal.ONE, BigDecimal.ONE, BigDecimal.ONE, BigDecimal.ONE, BigDecimal.ZERO, versao
        );
    }

    private PlantaPomarInputDTO plantaInput(Long versao) {
        return new PlantaPomarInputDTO("P-01", "Banana", 1, 1, EstadoPlantaPomar.ATIVA, versao);
    }
}
