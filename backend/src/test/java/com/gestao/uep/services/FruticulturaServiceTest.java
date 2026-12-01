package com.gestao.uep.services;

import com.gestao.uep.domain.fruticultura.EquipamentoPomarRepository;
import com.gestao.uep.domain.fruticultura.CategoriaEquipamentoPomar;
import com.gestao.uep.domain.fruticultura.EstadoEquipamentoPomar;
import com.gestao.uep.domain.fruticultura.EstadoPlantaPomar;
import com.gestao.uep.domain.fruticultura.ManejoPomarRepository;
import com.gestao.uep.domain.fruticultura.ManejoPomar;
import com.gestao.uep.domain.fruticultura.PlantaPomarRepository;
import com.gestao.uep.domain.fruticultura.PlantaPomar;
import com.gestao.uep.domain.fruticultura.QuadraPomar;
import com.gestao.uep.domain.fruticultura.QuadraPomarRepository;
import com.gestao.uep.domain.fruticultura.QuadraPomarResponsavelRepository;
import com.gestao.uep.domain.fruticultura.QuadraPomarResponsavel;
import com.gestao.uep.domain.fruticultura.SituacaoManejoPomar;
import com.gestao.uep.domain.fruticultura.TipoManejoPomar;
import com.gestao.uep.domain.fruticultura.TipoFruteira;
import com.gestao.uep.domain.fruticultura.TipoQuadraPomar;
import com.gestao.uep.domain.fruticultura.dto.EquipamentoPomarInputDTO;
import com.gestao.uep.domain.fruticultura.dto.ManejoPomarInputDTO;
import com.gestao.uep.domain.fruticultura.dto.PlantaPomarInputDTO;
import com.gestao.uep.domain.fruticultura.dto.QuadraPomarResponsaveisDTO;
import com.gestao.uep.domain.fruticultura.dto.QuadraPomarInputDTO;
import com.gestao.uep.domain.usuario.Usuario;
import com.gestao.uep.domain.usuario.UsuarioRepository;
import com.gestao.uep.domain.usuario.UsuarioRole;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class FruticulturaServiceTest {

    @Mock private QuadraPomarRepository quadraRepository;
    @Mock private PlantaPomarRepository plantaRepository;
    @Mock private ManejoPomarRepository manejoRepository;
    @Mock private EquipamentoPomarRepository equipamentoRepository;
    @Mock private QuadraPomarResponsavelRepository responsavelRepository;
    @Mock private UsuarioRepository usuarioRepository;

    private FruticulturaService service;
    private Usuario professor;
    private QuadraPomar quadra;

    @BeforeEach
    void setUp() {
        FruticulturaAuthorizationService authorization = new FruticulturaAuthorizationService(responsavelRepository);
        service = new FruticulturaService(
                quadraRepository, plantaRepository, manejoRepository, equipamentoRepository,
                responsavelRepository, usuarioRepository, authorization
        );
        professor = new Usuario("Prof", "prof@ifpe.edu.br", "hash", UsuarioRole.PROFESSOR);
        professor.alterarUep("fruticultura");
        quadra = new QuadraPomar(
                "banana", "BA", "Banana", TipoQuadraPomar.FRUTEIRA, TipoFruteira.BANANA,
                List.of("Banana"), 1, 1, 4, 2,
                BigDecimal.ONE, BigDecimal.ONE, BigDecimal.ONE, BigDecimal.ONE, BigDecimal.ZERO
        );
    }

    @Test
    void rejeitaAtualizacaoComVersaoAntigaSemPersistir() {
        when(quadraRepository.findById("banana")).thenReturn(Optional.of(quadra));

        QuadraPomarInputDTO dados = input(99L);

        assertThatThrownBy(() -> service.atualizarQuadra("banana", dados, professor))
                .isInstanceOf(FruticulturaConflictException.class);
        verify(quadraRepository, never()).saveAndFlush(any());
    }

    @Test
    void rejeitaQuantidadeDisponivelMaiorQueTotal() {
        EquipamentoPomarInputDTO dados = new EquipamentoPomarInputDTO(
                "Tesoura", CategoriaEquipamentoPomar.FERRAMENTA, 2, 3, "unidades",
                EstadoEquipamentoPomar.BOM, "Armario", null, null
        );

        assertThatThrownBy(() -> service.criarEquipamento(dados, professor))
                .isInstanceOf(IllegalArgumentException.class);
        verify(equipamentoRepository, never()).save(any());
    }

    @Test
    void listaQuadrasAtivasComPlantasEResponsaveis() {
        when(quadraRepository.findAllByAtivoTrueOrderByCodigoAsc()).thenReturn(List.of(quadra));
        when(plantaRepository.findAllByQuadraIdAndEstadoNotOrderByLinhaAscColunaAsc(anyString(), any()))
                .thenReturn(List.of());
        when(responsavelRepository.findAllByQuadraIdOrderByUsuarioNome(anyString())).thenReturn(List.of());

        var resultado = service.listarQuadras(professor);

        assertThat(resultado).hasSize(1);
        assertThat(resultado.getFirst().codigo()).isEqualTo("BA");
        assertThat(resultado.getFirst().podeEditar()).isTrue();
    }

    @Test
    void criaAtualizaEInativaQuadra() {
        when(quadraRepository.existsByCodigoIgnoreCase("BA")).thenReturn(false);
        when(quadraRepository.save(any(QuadraPomar.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(quadraRepository.findById("banana")).thenReturn(Optional.of(quadra));
        when(quadraRepository.saveAndFlush(any(QuadraPomar.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(plantaRepository.findAllByQuadraIdAndEstadoNotOrderByLinhaAscColunaAsc(anyString(), any()))
                .thenReturn(List.of());
        when(responsavelRepository.findAllByQuadraIdOrderByUsuarioNome(anyString())).thenReturn(List.of());

        assertThat(service.criarQuadra(input(null), professor).codigo()).isEqualTo("BA");
        assertThat(service.atualizarQuadra("banana", input(0L), professor).nome()).isEqualTo("Banana");
        service.removerQuadra("banana", professor);

        verify(quadraRepository).saveAndFlush(quadra);
        verify(quadraRepository).save(quadra);
        assertThat(quadra.isAtivo()).isFalse();
    }

    @Test
    void substituiResponsaveisSomenteComAlunosDaUep() {
        UUID alunoId = UUID.fromString("00000000-0000-0000-0000-000000000702");
        Usuario aluno = new Usuario(alunoId, "Aluno", "aluno@ifpe.edu.br", "hash", null, UsuarioRole.ALUNO, true);
        aluno.alterarUep("fruticultura");
        when(quadraRepository.findById("banana")).thenReturn(Optional.of(quadra));
        when(usuarioRepository.findAllById(List.of(alunoId))).thenReturn(List.of(aluno));

        var resultado = service.substituirResponsaveis(
                "banana", new QuadraPomarResponsaveisDTO(List.of(alunoId)), professor
        );

        assertThat(resultado).hasSize(1);
        verify(responsavelRepository).deleteAllByQuadraId("banana");
        verify(responsavelRepository).save(any(QuadraPomarResponsavel.class));
    }

    @Test
    void criaAtualizaEListaPlanta() {
        PlantaPomarInputDTO dados = new PlantaPomarInputDTO("P-01", "Banana", 1, 2, EstadoPlantaPomar.ATIVA);
        PlantaPomar planta = new PlantaPomar(quadra, "P-01", "Banana", 1, 2, EstadoPlantaPomar.ATIVA);
        when(quadraRepository.findById("banana")).thenReturn(Optional.of(quadra));
        when(plantaRepository.existsByQuadraIdAndCodigoIgnoreCase("banana", "P-01")).thenReturn(false);
        when(plantaRepository.save(any(PlantaPomar.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(plantaRepository.findById(any(UUID.class))).thenReturn(Optional.of(planta));
        when(plantaRepository.findAllByQuadraIdAndEstadoNotOrderByLinhaAscColunaAsc("banana", EstadoPlantaPomar.REMOVIDA))
                .thenReturn(List.of(planta));

        assertThat(service.criarPlanta("banana", dados, professor).cultura()).isEqualTo("Banana");
        assertThat(service.atualizarPlanta(UUID.randomUUID(), dados, professor).codigo()).isEqualTo("P-01");
        assertThat(service.listarPlantas("banana", professor)).hasSize(1);
    }

    @Test
    void criaEListaManejoComPlantaOpcional() {
        ManejoPomarInputDTO dados = new ManejoPomarInputDTO(
                null, TipoManejoPomar.ADUBACAO, "Adubacao de cobertura", Instant.parse("2026-01-10T10:00:00Z"),
                SituacaoManejoPomar.CONCLUIDO
        );
        ManejoPomar manejo = new ManejoPomar(
                quadra, null, dados.tipo(), dados.descricao(), dados.realizadoEm(), dados.situacao(), professor
        );
        when(quadraRepository.findById("banana")).thenReturn(Optional.of(quadra));
        when(manejoRepository.save(any(ManejoPomar.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(manejoRepository.findAllByQuadraIdOrderByRealizadoEmDesc("banana")).thenReturn(List.of(manejo));

        assertThat(service.criarManejo("banana", dados, professor).descricao()).contains("cobertura");
        assertThat(service.listarManejos("banana", professor)).hasSize(1);
    }

    @Test
    void rejeitaManejoVinculadoAPlantaRemovida() {
        PlantaPomar removida = new PlantaPomar(
                quadra, "P-REMOVIDA", "Banana", 1, 2, EstadoPlantaPomar.REMOVIDA
        );
        UUID plantaId = UUID.randomUUID();
        ManejoPomarInputDTO dados = new ManejoPomarInputDTO(
                plantaId, TipoManejoPomar.ADUBACAO, "Adubacao de cobertura",
                Instant.parse("2026-01-10T10:00:00Z"), SituacaoManejoPomar.CONCLUIDO
        );
        when(quadraRepository.findById("banana")).thenReturn(Optional.of(quadra));
        when(plantaRepository.findById(plantaId)).thenReturn(Optional.of(removida));

        assertThatThrownBy(() -> service.criarManejo("banana", dados, professor))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("planta removida");
        verify(manejoRepository, never()).save(any(ManejoPomar.class));
    }

    @Test
    void criaAtualizaEListaEquipamento() {
        EquipamentoPomarInputDTO dados = new EquipamentoPomarInputDTO(
                "Tesoura", CategoriaEquipamentoPomar.FERRAMENTA, 4, 3, "unidades",
                EstadoEquipamentoPomar.BOM, "Armario", LocalDate.of(2026, 1, 10), null
        );
        var equipamento = new com.gestao.uep.domain.fruticultura.EquipamentoPomar(
                "Tesoura", CategoriaEquipamentoPomar.FERRAMENTA, 4, 3, "unidades",
                EstadoEquipamentoPomar.BOM, "Armario", dados.ultimaManutencao()
        );
        when(equipamentoRepository.save(any())).thenAnswer(invocation -> invocation.getArgument(0));
        when(equipamentoRepository.findById(any(UUID.class))).thenReturn(Optional.of(equipamento));
        when(equipamentoRepository.saveAndFlush(any())).thenAnswer(invocation -> invocation.getArgument(0));
        when(equipamentoRepository.findAllByAtivoTrueOrderByNomeAsc()).thenReturn(List.of(equipamento));

        assertThat(service.criarEquipamento(dados, professor).nome()).isEqualTo("Tesoura");
        assertThat(service.atualizarEquipamento(UUID.randomUUID(), dadosWithVersion(0L), professor).quantidadeDisponivel())
                .isEqualTo(3);
        assertThat(service.listarEquipamentos(professor)).hasSize(1);
    }

    private EquipamentoPomarInputDTO dadosWithVersion(Long versao) {
        return new EquipamentoPomarInputDTO(
                "Tesoura", CategoriaEquipamentoPomar.FERRAMENTA, 4, 3, "unidades",
                EstadoEquipamentoPomar.BOM, "Armario", LocalDate.of(2026, 1, 10), versao
        );
    }

    private QuadraPomarInputDTO input(Long versao) {
        return new QuadraPomarInputDTO(
                "BA", "Banana", TipoQuadraPomar.FRUTEIRA, TipoFruteira.BANANA,
                List.of("Banana"), 1, 1, 4, 2,
                BigDecimal.ONE, BigDecimal.ONE, BigDecimal.ONE, BigDecimal.ONE, BigDecimal.ZERO, versao
        );
    }
}
