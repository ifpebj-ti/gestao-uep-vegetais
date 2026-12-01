package com.gestao.uep.services;

import com.gestao.uep.domain.canteiro.dto.AlunoResumoDTO;
import com.gestao.uep.domain.fruticultura.EquipamentoPomar;
import com.gestao.uep.domain.fruticultura.EquipamentoPomarRepository;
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
import com.gestao.uep.domain.fruticultura.dto.EquipamentoPomarDTO;
import com.gestao.uep.domain.fruticultura.dto.EquipamentoPomarInputDTO;
import com.gestao.uep.domain.fruticultura.dto.ManejoPomarDTO;
import com.gestao.uep.domain.fruticultura.dto.ManejoPomarInputDTO;
import com.gestao.uep.domain.fruticultura.dto.PlantaPomarDTO;
import com.gestao.uep.domain.fruticultura.dto.PlantaPomarInputDTO;
import com.gestao.uep.domain.fruticultura.dto.QuadraPomarDTO;
import com.gestao.uep.domain.fruticultura.dto.QuadraPomarInputDTO;
import com.gestao.uep.domain.fruticultura.dto.QuadraPomarResponsaveisDTO;
import com.gestao.uep.domain.usuario.Usuario;
import com.gestao.uep.domain.usuario.UsuarioRepository;
import com.gestao.uep.domain.usuario.UsuarioRole;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;

@Service
public class FruticulturaService {

    private final QuadraPomarRepository quadraRepository;
    private final PlantaPomarRepository plantaRepository;
    private final ManejoPomarRepository manejoRepository;
    private final EquipamentoPomarRepository equipamentoRepository;
    private final QuadraPomarResponsavelRepository responsavelRepository;
    private final UsuarioRepository usuarioRepository;
    private final FruticulturaAuthorizationService authorization;

    public FruticulturaService(
            QuadraPomarRepository quadraRepository,
            PlantaPomarRepository plantaRepository,
            ManejoPomarRepository manejoRepository,
            EquipamentoPomarRepository equipamentoRepository,
            QuadraPomarResponsavelRepository responsavelRepository,
            UsuarioRepository usuarioRepository,
            FruticulturaAuthorizationService authorization
    ) {
        this.quadraRepository = quadraRepository;
        this.plantaRepository = plantaRepository;
        this.manejoRepository = manejoRepository;
        this.equipamentoRepository = equipamentoRepository;
        this.responsavelRepository = responsavelRepository;
        this.usuarioRepository = usuarioRepository;
        this.authorization = authorization;
    }

    @Transactional(readOnly = true)
    public List<QuadraPomarDTO> listarQuadras(Usuario usuario) {
        List<QuadraPomar> quadras;
        if (authorization.eAdmin(usuario) || authorization.eProfessorFruticultura(usuario)) {
            quadras = quadraRepository.findAllByAtivoTrueOrderByCodigoAsc();
        } else {
            authorization.exigirLeituraFruticultura(usuario);
            quadras = quadraRepository.findAllById(authorization.quadraIdsDoAluno(usuario)).stream()
                    .filter(QuadraPomar::isAtivo)
                    .sorted(Comparator.comparing(QuadraPomar::getCodigo))
                    .toList();
        }
        return quadras.stream().map(quadra -> representar(quadra, usuario)).toList();
    }

    @Transactional(readOnly = true)
    public QuadraPomarDTO buscarQuadra(String id, Usuario usuario) {
        QuadraPomar quadra = buscarQuadraAtiva(id);
        authorization.exigirLeitura(quadra, usuario);
        return representar(quadra, usuario);
    }

    @Transactional
    public QuadraPomarDTO criarQuadra(QuadraPomarInputDTO dados, Usuario usuario) {
        authorization.exigirEdicaoFruticultura(usuario);
        validarQuadra(dados);
        String codigo = limpar(dados.codigo());
        if (quadraRepository.existsByCodigoIgnoreCase(codigo)) {
            throw new FruticulturaConflictException("Codigo de quadra ja cadastrado: " + codigo);
        }
        QuadraPomar quadra = new QuadraPomar(
                "q-" + UUID.randomUUID(),
                codigo,
                limpar(dados.nome()),
                dados.tipo(),
                dados.tipoFruteira(),
                culturasLimpas(dados.culturas()),
                dados.origemXPx(),
                dados.origemYPx(),
                dados.colunas(),
                dados.linhas(),
                dados.passoXPx(),
                dados.passoYPx(),
                dados.larguraPx(),
                dados.alturaPx(),
                dados.rotacaoGraus()
        );
        return representar(quadraRepository.save(quadra), usuario);
    }

    @Transactional
    public QuadraPomarDTO atualizarQuadra(String id, QuadraPomarInputDTO dados, Usuario usuario) {
        QuadraPomar quadra = buscarQuadraAtiva(id);
        authorization.exigirEdicao(quadra, usuario);
        validarQuadra(dados);
        if (dados.versao() == null || dados.versao() != quadra.getVersao()) {
            throw new FruticulturaConflictException("A quadra foi alterada por outra sessao; recarregue os dados");
        }
        String codigo = limpar(dados.codigo());
        if (!codigo.equalsIgnoreCase(quadra.getCodigo()) && quadraRepository.existsByCodigoIgnoreCase(codigo)) {
            throw new FruticulturaConflictException("Codigo de quadra ja cadastrado: " + codigo);
        }
        quadra.atualizar(
                codigo,
                limpar(dados.nome()),
                dados.tipo(),
                dados.tipoFruteira(),
                culturasLimpas(dados.culturas()),
                dados.origemXPx(),
                dados.origemYPx(),
                dados.colunas(),
                dados.linhas(),
                dados.passoXPx(),
                dados.passoYPx(),
                dados.larguraPx(),
                dados.alturaPx(),
                dados.rotacaoGraus(),
                usuario
        );
        return representar(quadraRepository.saveAndFlush(quadra), usuario);
    }

    @Transactional
    public void removerQuadra(String id, Usuario usuario) {
        QuadraPomar quadra = buscarQuadraAtiva(id);
        authorization.exigirEdicao(quadra, usuario);
        quadra.remover(usuario);
        quadraRepository.save(quadra);
    }

    @Transactional
    public List<AlunoResumoDTO> substituirResponsaveis(
            String quadraId,
            QuadraPomarResponsaveisDTO dados,
            Usuario usuario
    ) {
        QuadraPomar quadra = buscarQuadraAtiva(quadraId);
        authorization.exigirEdicao(quadra, usuario);
        List<UUID> ids = dados == null || dados.alunoIds() == null ? List.of() : dados.alunoIds();
        if (ids.stream().distinct().count() != ids.size()) {
            throw new IllegalArgumentException("A lista de alunos nao pode conter duplicidades");
        }
        List<Usuario> alunos = usuarioRepository.findAllById(ids);
        if (alunos.size() != ids.size() || alunos.stream().anyMatch(aluno ->
                aluno.getRole() != UsuarioRole.ALUNO || !com.gestao.uep.domain.usuario.Uep.FRUTICULTURA.equals(aluno.getUep())
                        || !aluno.isEnabled())) {
            throw new IllegalArgumentException("Todos os responsaveis devem ser alunos ativos de Fruticultura");
        }
        responsavelRepository.deleteAllByQuadraId(quadraId);
        responsavelRepository.flush();
        alunos.forEach(aluno -> responsavelRepository.save(new QuadraPomarResponsavel(quadra, aluno)));
        return alunos.stream().map(AlunoResumoDTO::from).toList();
    }

    @Transactional(readOnly = true)
    public List<PlantaPomarDTO> listarPlantas(String quadraId, Usuario usuario) {
        QuadraPomar quadra = buscarQuadraAtiva(quadraId);
        authorization.exigirLeitura(quadra, usuario);
        return plantaRepository.findAllByQuadraIdAndEstadoNotOrderByLinhaAscColunaAsc(quadraId, EstadoPlantaPomar.REMOVIDA)
                .stream().map(PlantaPomarDTO::from).toList();
    }

    @Transactional
    public PlantaPomarDTO criarPlanta(String quadraId, PlantaPomarInputDTO dados, Usuario usuario) {
        QuadraPomar quadra = buscarQuadraAtiva(quadraId);
        authorization.exigirEdicao(quadra, usuario);
        validarPlanta(dados);
        String codigo = limpar(dados.codigo());
        if (plantaRepository.existsByQuadraIdAndCodigoIgnoreCase(quadraId, codigo)) {
            throw new FruticulturaConflictException("Codigo de planta ja cadastrado na quadra: " + codigo);
        }
        PlantaPomar planta = new PlantaPomar(quadra, codigo, limpar(dados.cultura()), dados.coluna(), dados.linha(), dados.estado());
        return PlantaPomarDTO.from(plantaRepository.save(planta));
    }

    @Transactional
    public PlantaPomarDTO atualizarPlanta(UUID id, PlantaPomarInputDTO dados, Usuario usuario) {
        PlantaPomar planta = buscarPlanta(id);
        authorization.exigirEdicao(planta.getQuadra(), usuario);
        validarPlanta(dados);
        if (!dados.codigo().trim().equalsIgnoreCase(planta.getCodigo())
                && plantaRepository.existsByQuadraIdAndCodigoIgnoreCase(planta.getQuadra().getId(), dados.codigo().trim())) {
            throw new FruticulturaConflictException("Codigo de planta ja cadastrado na quadra");
        }
        planta.atualizar(limpar(dados.codigo()), limpar(dados.cultura()), dados.coluna(), dados.linha(), dados.estado());
        return PlantaPomarDTO.from(plantaRepository.save(planta));
    }

    @Transactional(readOnly = true)
    public List<ManejoPomarDTO> listarManejos(String quadraId, Usuario usuario) {
        QuadraPomar quadra = buscarQuadraAtiva(quadraId);
        authorization.exigirLeitura(quadra, usuario);
        return manejoRepository.findAllByQuadraIdOrderByRealizadoEmDesc(quadraId).stream()
                .map(ManejoPomarDTO::from).toList();
    }

    @Transactional
    public ManejoPomarDTO criarManejo(String quadraId, ManejoPomarInputDTO dados, Usuario usuario) {
        QuadraPomar quadra = buscarQuadraAtiva(quadraId);
        authorization.exigirEdicao(quadra, usuario);
        if (dados == null || dados.tipo() == null || dados.descricao() == null || dados.descricao().isBlank()
                || dados.realizadoEm() == null || dados.situacao() == null) {
            throw new IllegalArgumentException("Dados do manejo sao obrigatorios");
        }
        PlantaPomar planta = dados.plantaId() == null ? null : buscarPlanta(dados.plantaId());
        if (planta != null && planta.getEstado() == EstadoPlantaPomar.REMOVIDA) {
            throw new IllegalArgumentException("Nao e possivel registrar manejo para uma planta removida");
        }
        if (planta != null && !quadraId.equals(planta.getQuadra().getId())) {
            throw new IllegalArgumentException("A planta nao pertence a quadra informada");
        }
        ManejoPomar manejo = new ManejoPomar(
                quadra,
                planta,
                dados.tipo(),
                limpar(dados.descricao()),
                dados.realizadoEm(),
                dados.situacao(),
                usuario
        );
        return ManejoPomarDTO.from(manejoRepository.save(manejo));
    }

    @Transactional(readOnly = true)
    public List<EquipamentoPomarDTO> listarEquipamentos(Usuario usuario) {
        authorization.exigirLeituraFruticultura(usuario);
        return equipamentoRepository.findAllByAtivoTrueOrderByNomeAsc().stream()
                .map(EquipamentoPomarDTO::from).toList();
    }

    @Transactional
    public EquipamentoPomarDTO criarEquipamento(EquipamentoPomarInputDTO dados, Usuario usuario) {
        authorization.exigirEdicaoFruticultura(usuario);
        validarEquipamento(dados);
        EquipamentoPomar equipamento = new EquipamentoPomar(
                limpar(dados.nome()), dados.categoria(), dados.quantidadeTotal(), dados.quantidadeDisponivel(),
                limpar(dados.unidade()), dados.estado(), limpar(dados.localizacao()), dados.ultimaManutencao()
        );
        return EquipamentoPomarDTO.from(equipamentoRepository.save(equipamento));
    }

    @Transactional
    public EquipamentoPomarDTO atualizarEquipamento(UUID id, EquipamentoPomarInputDTO dados, Usuario usuario) {
        authorization.exigirEdicaoFruticultura(usuario);
        validarEquipamento(dados);
        EquipamentoPomar equipamento = equipamentoRepository.findById(id)
                .filter(EquipamentoPomar::isAtivo)
                .orElseThrow(() -> new FruticulturaNotFoundException("Equipamento", id));
        if (dados.versao() == null || dados.versao() != equipamento.getVersao()) {
            throw new FruticulturaConflictException("O equipamento foi alterado por outra sessao; recarregue os dados");
        }
        equipamento.atualizar(
                limpar(dados.nome()), dados.categoria(), dados.quantidadeTotal(), dados.quantidadeDisponivel(),
                limpar(dados.unidade()), dados.estado(), limpar(dados.localizacao()), dados.ultimaManutencao()
        );
        return EquipamentoPomarDTO.from(equipamentoRepository.saveAndFlush(equipamento));
    }

    private QuadraPomarDTO representar(QuadraPomar quadra, Usuario usuario) {
        List<PlantaPomarDTO> plantas = plantaRepository
                .findAllByQuadraIdAndEstadoNotOrderByLinhaAscColunaAsc(quadra.getId(), EstadoPlantaPomar.REMOVIDA)
                .stream().map(PlantaPomarDTO::from).toList();
        List<AlunoResumoDTO> responsaveis = responsavelRepository.findAllByQuadraIdOrderByUsuarioNome(quadra.getId())
                .stream().map(QuadraPomarResponsavel::getUsuario).map(AlunoResumoDTO::from).toList();
        return QuadraPomarDTO.from(quadra, plantas, responsaveis, authorization.podeEditar(quadra, usuario));
    }

    private QuadraPomar buscarQuadraAtiva(String id) {
        return quadraRepository.findById(id)
                .filter(QuadraPomar::isAtivo)
                .orElseThrow(() -> new FruticulturaNotFoundException("Quadra", id));
    }

    private PlantaPomar buscarPlanta(UUID id) {
        return plantaRepository.findById(id)
                .orElseThrow(() -> new FruticulturaNotFoundException("Planta", id));
    }

    private void validarQuadra(QuadraPomarInputDTO dados) {
        if (dados == null || dados.culturas() == null || dados.culturas().isEmpty()) {
            throw new IllegalArgumentException("Dados da quadra sao obrigatorios");
        }
        if (dados.culturas().stream().map(this::limpar).anyMatch(String::isBlank)) {
            throw new IllegalArgumentException("As culturas da quadra nao podem ser vazias");
        }
    }

    private void validarPlanta(PlantaPomarInputDTO dados) {
        if (dados == null || dados.cultura() == null || dados.cultura().isBlank()) {
            throw new IllegalArgumentException("Dados da planta sao obrigatorios");
        }
    }

    private void validarEquipamento(EquipamentoPomarInputDTO dados) {
        if (dados == null) throw new IllegalArgumentException("Dados do equipamento sao obrigatorios");
        if (dados.quantidadeDisponivel() > dados.quantidadeTotal()) {
            throw new IllegalArgumentException("A quantidade disponivel nao pode exceder a quantidade total");
        }
    }

    private List<String> culturasLimpas(List<String> culturas) {
        return new ArrayList<>(culturas.stream().map(this::limpar).distinct().toList());
    }

    private String limpar(String valor) {
        return valor == null ? "" : valor.trim();
    }
}
