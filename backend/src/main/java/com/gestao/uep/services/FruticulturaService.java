package com.gestao.uep.services;

import com.gestao.uep.domain.canteiro.TerrenoUep;
import com.gestao.uep.domain.canteiro.TerrenoUepRepository;
import com.gestao.uep.domain.canteiro.TipoFormatoTerreno;
import com.gestao.uep.domain.canteiro.dto.AtualizarTerrenoUepDTO;
import com.gestao.uep.domain.canteiro.dto.AlunoResumoDTO;
import com.gestao.uep.domain.canteiro.dto.TerrenoUepDTO;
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
import com.gestao.uep.domain.fruticultura.TipoFruteira;
import com.gestao.uep.domain.fruticultura.TipoQuadraPomar;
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
import com.gestao.uep.domain.usuario.Uep;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
public class FruticulturaService {

    private static final BigDecimal MAX_DECIMAL_10_3 = new BigDecimal("9999999.999");
    private static final int ESCALA_DECIMAL_QUADRA = 3;
    private static final BigDecimal TERRENO_PADRAO_LARGURA_M = new BigDecimal("160.00");
    private static final BigDecimal TERRENO_PADRAO_COMPRIMENTO_M = new BigDecimal("135.00");
    private static final BigDecimal TERRENO_PADRAO_GRADE_M = new BigDecimal("1.00");
    private static final String TERRENO_PADRAO_NOME = "UEP Fruticultura - Pomar Experimental";
    private static final double PX_PARA_METRO = 0.16;
    private static final double EPSILON_PX = 0.5;

    private final QuadraPomarRepository quadraRepository;
    private final PlantaPomarRepository plantaRepository;
    private final ManejoPomarRepository manejoRepository;
    private final EquipamentoPomarRepository equipamentoRepository;
    private final QuadraPomarResponsavelRepository responsavelRepository;
    private final UsuarioRepository usuarioRepository;
    private final FruticulturaAuthorizationService authorization;
    private final AuditoriaService auditoria;
    private final TerrenoUepRepository terrenoRepository;

    @Autowired
    public FruticulturaService(
            QuadraPomarRepository quadraRepository,
            PlantaPomarRepository plantaRepository,
            ManejoPomarRepository manejoRepository,
            EquipamentoPomarRepository equipamentoRepository,
            QuadraPomarResponsavelRepository responsavelRepository,
            UsuarioRepository usuarioRepository,
            FruticulturaAuthorizationService authorization,
            AuditoriaService auditoria,
            TerrenoUepRepository terrenoRepository
    ) {
        this.quadraRepository = quadraRepository;
        this.plantaRepository = plantaRepository;
        this.manejoRepository = manejoRepository;
        this.equipamentoRepository = equipamentoRepository;
        this.responsavelRepository = responsavelRepository;
        this.usuarioRepository = usuarioRepository;
        this.authorization = authorization;
        this.auditoria = auditoria;
        this.terrenoRepository = terrenoRepository;
    }

    public FruticulturaService(
            QuadraPomarRepository quadraRepository,
            PlantaPomarRepository plantaRepository,
            ManejoPomarRepository manejoRepository,
            EquipamentoPomarRepository equipamentoRepository,
            QuadraPomarResponsavelRepository responsavelRepository,
            UsuarioRepository usuarioRepository,
            FruticulturaAuthorizationService authorization,
            AuditoriaService auditoria
    ) {
        this(
                quadraRepository,
                plantaRepository,
                manejoRepository,
                equipamentoRepository,
                responsavelRepository,
                usuarioRepository,
                authorization,
                auditoria,
                null
        );
    }

    @Transactional(readOnly = true)
    public List<QuadraPomarDTO> listarQuadras(Usuario usuario) {
        boolean gestor = authorization.eProfessorFruticultura(usuario);
        List<QuadraPomar> quadras;
        if (gestor) {
            quadras = quadraRepository.findAllAtivasComCulturas();
        } else {
            authorization.exigirAcessoLeituraPomar(usuario);
            quadras = quadraRepository.findAllAtivasComCulturas();
        }
        if (quadras.isEmpty()) {
            return List.of();
        }

        List<String> ids = quadras.stream().map(QuadraPomar::getId).toList();
        List<String> idsPlantas = gestor
                ? ids
                : authorization.quadraIdsDoAluno(usuario).stream().filter(ids::contains).toList();

        Map<String, List<PlantaPomarDTO>> plantasPorQuadra = idsPlantas.isEmpty()
                ? Map.of()
                : plantaRepository
                        .findAllByQuadraIdsAndEstadoNot(idsPlantas, EstadoPlantaPomar.REMOVIDA).stream()
                        .collect(Collectors.groupingBy(
                                planta -> planta.getQuadra().getId(),
                                Collectors.mapping(PlantaPomarDTO::from, Collectors.toList())
                        ));

        Map<String, List<AlunoResumoDTO>> responsaveisPorQuadra;
        if (gestor) {
            responsaveisPorQuadra = responsavelRepository.findAllByQuadraIdsWithUsuarios(ids).stream()
                    .collect(Collectors.groupingBy(
                            vinculo -> vinculo.getQuadra().getId(),
                            Collectors.mapping(vinculo -> AlunoResumoDTO.from(vinculo.getUsuario()), Collectors.toList())
                    ));
        } else {
            // Privacidade: aluno ve todo o mapa do pomar, mas recebe seu proprio vinculo
            // apenas nas quadras em que foi designado (sem expor dados de outros alunos).
            List<AlunoResumoDTO> proprio = List.of(AlunoResumoDTO.from(usuario));
            responsaveisPorQuadra = idsPlantas.stream().collect(Collectors.toMap(id -> id, id -> proprio, (a, b) -> a));
        }

        return quadras.stream()
                .map(quadra -> QuadraPomarDTO.from(
                        quadra,
                        plantasPorQuadra.getOrDefault(quadra.getId(), List.of()),
                        responsaveisPorQuadra.getOrDefault(quadra.getId(), List.of()),
                        authorization.podeEditar(quadra, usuario)
                ))
                .toList();
    }

    @Transactional(readOnly = true)
    public QuadraPomarDTO buscarQuadra(String id, Usuario usuario) {
        authorization.exigirAcessoQuadraPorId(id, usuario);
        QuadraPomar quadra = buscarQuadraAtiva(id);
        return representarIndividual(quadra, usuario);
    }

    @Transactional
    public QuadraPomarDTO criarQuadra(QuadraPomarInputDTO dados, Usuario usuario) {
        authorization.exigirEdicaoFruticultura(usuario);
        validarQuadra(dados);
        String codigo = limpar(dados.codigo());
        if (quadraRepository.existsByCodigoIgnoreCaseAndAtivoTrue(codigo)) {
            throw FruticulturaConflictException.duplicidade("Codigo de quadra ja cadastrado: " + codigo);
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
                dados.rotacaoGraus(),
                usuario
        );
        QuadraPomar salva = quadraRepository.saveAndFlush(quadra);
        auditoria.registrar(usuario, "quadra_pomar.criada", "quadra_pomar", salva.getId(),
                null, estadoQuadra(salva), "SUCESSO");
        return representarIndividual(salva, usuario);
    }

    @Transactional
    public QuadraPomarDTO atualizarQuadra(String id, QuadraPomarInputDTO dados, Usuario usuario) {
        authorization.exigirEdicaoFruticultura(usuario);
        QuadraPomar quadra = buscarQuadraAtiva(id);
        validarQuadra(dados);
        if (dados.versao() == null || dados.versao() != quadra.getVersao()) {
            throw FruticulturaConflictException.versao(
                    "A quadra foi alterada por outra sessao; recarregue os dados");
        }
        String codigo = limpar(dados.codigo());
        if (!codigo.equalsIgnoreCase(quadra.getCodigo())
                && quadraRepository.existsByCodigoIgnoreCaseAndAtivoTrueAndIdNot(codigo, id)) {
            throw FruticulturaConflictException.duplicidade("Codigo de quadra ja cadastrado: " + codigo);
        }
        if (plantaRepository.existsPlantaForaDosLimites(
                id, EstadoPlantaPomar.REMOVIDA, dados.colunas(), dados.linhas())) {
            throw new IllegalArgumentException(
                    "Nao e possivel reduzir as dimensoes da quadra enquanto houver plantas fora dos novos limites");
        }
        Map<String, Object> antes = estadoQuadra(quadra);
        String nome = limpar(dados.nome());
        boolean nomeAlterado = !Objects.equals(quadra.getNome(), nome);
        quadra.atualizar(
                codigo,
                nome,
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
        QuadraPomar salva = quadraRepository.saveAndFlush(quadra);
        Map<String, Object> depois = estadoQuadra(salva);
        if (nomeAlterado || !antes.equals(depois)) {
            auditoria.registrar(usuario, "quadra_pomar.atualizada", "quadra_pomar", id, antes, depois, "SUCESSO");
        }
        return representarIndividual(salva, usuario);
    }

    @Transactional
    public void removerQuadra(String id, Usuario usuario) {
        authorization.exigirEdicaoFruticultura(usuario);
        QuadraPomar quadra = bloquearQuadraAtiva(id);
        Map<String, Object> antes = estadoQuadra(quadra);
        List<PlantaPomar> plantas = plantaRepository
                .findAllByQuadraIdAndEstadoNotOrderByLinhaAscColunaAsc(id, EstadoPlantaPomar.REMOVIDA);
        antes.put("plantaIds", plantas.stream().map(PlantaPomar::getId).toList());
        plantas.forEach(PlantaPomar::remover);
        if (!plantas.isEmpty()) {
            plantaRepository.saveAll(plantas);
        }
        antes.put("alunoIds", idsResponsaveis(responsavelRepository.deleteAllByQuadraId(id)));
        quadra.remover(usuario);
        quadraRepository.saveAndFlush(quadra);
        Map<String, Object> depois = estadoQuadra(quadra);
        depois.put("plantaIds", List.of());
        depois.put("alunoIds", List.of());
        auditoria.registrar(usuario, "quadra_pomar.removida", "quadra_pomar", id, antes, depois, "SUCESSO");
    }

    @Transactional
    public List<AlunoResumoDTO> substituirResponsaveis(
            String quadraId,
            QuadraPomarResponsaveisDTO dados,
            Usuario usuario
    ) {
        authorization.exigirEdicaoFruticultura(usuario);
        QuadraPomar quadra = bloquearQuadraAtiva(quadraId);
        List<UUID> ids = dados == null || dados.alunoIds() == null ? List.of() : dados.alunoIds();
        if (ids.stream().anyMatch(Objects::isNull)) {
            throw new IllegalArgumentException("A lista de alunos nao pode conter identificadores nulos");
        }
        if (ids.stream().distinct().count() != ids.size()) {
            throw new IllegalArgumentException("A lista de alunos nao pode conter duplicidades");
        }

        // Lock pessimista ordenado por UUID impede condicoes de corrida e deadlocks
        // em vinculacoes simultaneas entre Olericultura e Fruticultura.
        List<UUID> idsOrdenados = ids.stream().sorted().toList();
        List<Usuario> alunos = idsOrdenados.isEmpty()
                ? List.of()
                : usuarioRepository.findAllByIdInForUpdate(idsOrdenados);
        if (alunos.size() != ids.size()) {
            throw new IllegalArgumentException("Um ou mais alunos informados nao foram encontrados");
        }
        for (Usuario aluno : alunos) {
            if (aluno.getRole() != UsuarioRole.ALUNO || !aluno.isEnabled()) {
                throw new IllegalArgumentException("Todos os responsaveis devem ser alunos ativos");
            }
            if (!authorization.podeVincularAluno(aluno, usuario)) {
                throw new AccessDeniedException("Aluno possui vinculo incompatível em outra UEP");
            }
        }

        List<UUID> idsAnteriores = idsResponsaveis(responsavelRepository.deleteAllByQuadraId(quadraId));
        responsavelRepository.flush();
        List<Usuario> ordenadosPorNome = alunos.stream()
                .sorted(Comparator.comparing(Usuario::getNome, String.CASE_INSENSITIVE_ORDER))
                .toList();
        ordenadosPorNome.forEach(aluno -> responsavelRepository.save(new QuadraPomarResponsavel(quadra, aluno)));
        if (!idsAnteriores.equals(idsOrdenados)) {
            auditoria.registrar(usuario, "quadra_pomar.responsaveis.alterados", "quadra_pomar", quadraId,
                    Map.of("alunoIds", idsAnteriores), Map.of("alunoIds", idsOrdenados), "SUCESSO");
        }
        return ordenadosPorNome.stream().map(AlunoResumoDTO::from).toList();
    }

    @Transactional(readOnly = true)
    public List<PlantaPomarDTO> listarPlantas(String quadraId, Usuario usuario) {
        authorization.exigirAcessoQuadraPorId(quadraId, usuario);
        buscarQuadraAtiva(quadraId);
        return plantaRepository.findAllByQuadraIdAndEstadoNotOrderByLinhaAscColunaAsc(quadraId, EstadoPlantaPomar.REMOVIDA)
                .stream().map(PlantaPomarDTO::from).toList();
    }

    @Transactional
    public PlantaPomarDTO criarPlanta(String quadraId, PlantaPomarInputDTO dados, Usuario usuario) {
        authorization.exigirEdicaoFruticultura(usuario);
        QuadraPomar quadra = buscarQuadraAtiva(quadraId);
        validarPlanta(dados, quadra);
        if (dados.estado() == EstadoPlantaPomar.REMOVIDA) {
            throw new IllegalArgumentException("Nao e possivel cadastrar uma planta ja removida");
        }
        String codigo = limpar(dados.codigo());
        if (plantaRepository.existsByQuadraIdAndCodigoIgnoreCaseAndEstadoNot(
                quadraId, codigo, EstadoPlantaPomar.REMOVIDA)) {
            throw FruticulturaConflictException.duplicidade("Codigo de planta ja cadastrado na quadra: " + codigo);
        }
        if (plantaRepository.existsByQuadraIdAndColunaAndLinhaAndEstadoNot(
                quadraId, dados.coluna(), dados.linha(), EstadoPlantaPomar.REMOVIDA)) {
            throw FruticulturaConflictException.posicaoOcupada(
                    "Ja existe uma planta cadastrada nesta posicao da quadra");
        }
        PlantaPomar planta = new PlantaPomar(
                quadra, codigo, limpar(dados.cultura()), dados.coluna(), dados.linha(), dados.estado());
        PlantaPomar salva = plantaRepository.saveAndFlush(planta);
        auditoria.registrar(usuario, "planta_pomar.criada", "planta_pomar", salva.getId().toString(),
                null, estadoPlanta(salva), "SUCESSO");
        return PlantaPomarDTO.from(salva);
    }

    @Transactional
    public PlantaPomarDTO atualizarPlanta(UUID id, PlantaPomarInputDTO dados, Usuario usuario) {
        authorization.exigirEdicaoFruticultura(usuario);
        PlantaPomar planta = buscarPlanta(id);
        QuadraPomar quadra = planta.getQuadra();
        if (quadra == null || !quadra.isAtivo()) {
            throw new FruticulturaNotFoundException("Planta", id);
        }
        if (planta.getEstado() == EstadoPlantaPomar.REMOVIDA) {
            throw new IllegalArgumentException("Nao e possivel alterar ou reativar uma planta removida");
        }
        validarPlanta(dados, quadra);
        if (dados.versao() == null || dados.versao() != planta.getVersao()) {
            throw FruticulturaConflictException.versao(
                    "A planta foi alterada por outra sessao; recarregue os dados");
        }
        String codigo = limpar(dados.codigo());
        if (dados.estado() != EstadoPlantaPomar.REMOVIDA) {
            if (!codigo.equalsIgnoreCase(planta.getCodigo())
                    && plantaRepository.existsByQuadraIdAndCodigoIgnoreCaseAndEstadoNotAndIdNot(
                            quadra.getId(), codigo, EstadoPlantaPomar.REMOVIDA, id)) {
                throw FruticulturaConflictException.duplicidade("Codigo de planta ja cadastrado na quadra");
            }
            if (plantaRepository.existsByQuadraIdAndColunaAndLinhaAndEstadoNotAndIdNot(
                    quadra.getId(), dados.coluna(), dados.linha(), EstadoPlantaPomar.REMOVIDA, id)) {
                throw FruticulturaConflictException.posicaoOcupada(
                        "Ja existe uma planta cadastrada nesta posicao da quadra");
            }
        }
        Map<String, Object> antes = estadoPlanta(planta);
        planta.atualizar(codigo, limpar(dados.cultura()), dados.coluna(), dados.linha(), dados.estado());
        PlantaPomar salva = plantaRepository.saveAndFlush(planta);
        Map<String, Object> depois = estadoPlanta(salva);
        if (!antes.equals(depois)) {
            auditoria.registrar(usuario, "planta_pomar.atualizada", "planta_pomar", id.toString(),
                    antes, depois, "SUCESSO");
        }
        return PlantaPomarDTO.from(salva);
    }

    @Transactional(readOnly = true)
    public List<ManejoPomarDTO> listarManejos(String quadraId, Usuario usuario) {
        authorization.exigirAcessoQuadraPorId(quadraId, usuario);
        buscarQuadraAtiva(quadraId);
        return manejoRepository.findAllByQuadraIdWithResponsavelOrderByRealizadoEmDesc(quadraId).stream()
                .map(ManejoPomarDTO::from).toList();
    }

    @Transactional
    public ManejoPomarDTO criarManejo(String quadraId, ManejoPomarInputDTO dados, Usuario usuario) {
        authorization.exigirRegistroManejo(quadraId, usuario);
        QuadraPomar quadra = buscarQuadraAtiva(quadraId);
        if (dados == null || dados.tipo() == null || dados.descricao() == null || dados.descricao().isBlank()
                || dados.realizadoEm() == null || dados.situacao() == null) {
            throw new IllegalArgumentException("Dados do manejo sao obrigatorios");
        }
        PlantaPomar planta = dados.plantaId() == null ? null : buscarPlanta(dados.plantaId());
        if (planta != null && !quadraId.equals(planta.getQuadra().getId())) {
            throw new IllegalArgumentException("A planta nao pertence a quadra informada");
        }
        if (planta != null && planta.getEstado() == EstadoPlantaPomar.REMOVIDA) {
            throw new IllegalArgumentException("Nao e possivel registrar manejo para uma planta removida");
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
        ManejoPomar salvo = manejoRepository.saveAndFlush(manejo);
        Map<String, Object> estado = new LinkedHashMap<>();
        estado.put("quadraId", salvo.getQuadra().getId());
        estado.put("plantaId", salvo.getPlanta() == null ? null : salvo.getPlanta().getId());
        estado.put("responsavelId", salvo.getResponsavel().getId());
        estado.put("tipo", salvo.getTipo());
        estado.put("realizadoEm", salvo.getRealizadoEm().toString());
        estado.put("situacao", salvo.getSituacao());
        auditoria.registrar(usuario, "manejo_pomar.criado", "manejo_pomar", salvo.getId().toString(),
                null, estado, "SUCESSO");
        return ManejoPomarDTO.from(salvo);
    }

    @Transactional
    public void removerManejo(UUID id, Usuario usuario) {
        authorization.exigirAcessoLeituraPomar(usuario);
        ManejoPomar manejo = manejoRepository.findByIdWithQuadraAndResponsavel(id)
                .orElseThrow(() -> new FruticulturaNotFoundException("Manejo", id));
        if (manejo.getQuadra() == null || !manejo.getQuadra().isAtivo()) {
            throw new FruticulturaNotFoundException("Manejo", id);
        }
        authorization.exigirExclusaoManejo(manejo, usuario);
        manejoRepository.delete(manejo);
        manejoRepository.flush();
    }

    @Transactional(readOnly = true)
    public List<EquipamentoPomarDTO> listarEquipamentos(Usuario usuario) {
        authorization.exigirAcessoEquipamentos(usuario);
        return equipamentoRepository.findAllByAtivoTrueOrderByNomeAsc().stream()
                .map(EquipamentoPomarDTO::from).toList();
    }

    @Transactional
    public EquipamentoPomarDTO criarEquipamento(EquipamentoPomarInputDTO dados, Usuario usuario) {
        authorization.exigirAcessoEquipamentos(usuario);
        validarEquipamento(dados);
        EquipamentoPomar equipamento = new EquipamentoPomar(
                limpar(dados.nome()), dados.categoria(), dados.quantidadeTotal(), dados.quantidadeDisponivel(),
                limpar(dados.unidade()), dados.estado(), limpar(dados.localizacao()), dados.ultimaManutencao(),
                usuario
        );
        EquipamentoPomar salvo = equipamentoRepository.saveAndFlush(equipamento);
        auditoria.registrar(usuario, "equipamento_pomar.criado", "equipamento_pomar", salvo.getId().toString(),
                null, estadoEquipamento(salvo), "SUCESSO");
        return EquipamentoPomarDTO.from(salvo);
    }

    @Transactional
    public EquipamentoPomarDTO atualizarEquipamento(UUID id, EquipamentoPomarInputDTO dados, Usuario usuario) {
        authorization.exigirAcessoEquipamentos(usuario);
        validarEquipamento(dados);
        EquipamentoPomar equipamento = equipamentoRepository.findById(id)
                .filter(EquipamentoPomar::isAtivo)
                .orElseThrow(() -> new FruticulturaNotFoundException("Equipamento", id));
        if (dados.versao() == null || dados.versao() != equipamento.getVersao()) {
            throw FruticulturaConflictException.versao(
                    "O equipamento foi alterado por outra sessao; recarregue os dados");
        }
        Map<String, Object> antes = estadoEquipamento(equipamento);
        String nome = limpar(dados.nome());
        String localizacao = limpar(dados.localizacao());
        boolean textoAlterado = !Objects.equals(equipamento.getNome(), nome)
                || !Objects.equals(equipamento.getLocalizacao(), localizacao);
        equipamento.atualizar(
                nome, dados.categoria(), dados.quantidadeTotal(), dados.quantidadeDisponivel(),
                limpar(dados.unidade()), dados.estado(), localizacao, dados.ultimaManutencao(),
                usuario
        );
        EquipamentoPomar salvo = equipamentoRepository.saveAndFlush(equipamento);
        Map<String, Object> depois = estadoEquipamento(salvo);
        if (textoAlterado || !antes.equals(depois)) {
            auditoria.registrar(usuario, "equipamento_pomar.atualizado", "equipamento_pomar", id.toString(),
                    antes, depois, "SUCESSO");
        }
        return EquipamentoPomarDTO.from(salvo);
    }

    @Transactional
    public void removerEquipamento(UUID id, Usuario usuario) {
        authorization.exigirAcessoEquipamentos(usuario);
        EquipamentoPomar equipamento = equipamentoRepository.findById(id)
                .filter(EquipamentoPomar::isAtivo)
                .orElseThrow(() -> new FruticulturaNotFoundException("Equipamento", id));
        Map<String, Object> antes = estadoEquipamento(equipamento);
        equipamento.remover(usuario);
        equipamentoRepository.saveAndFlush(equipamento);
        auditoria.registrar(usuario, "equipamento_pomar.removido", "equipamento_pomar", id.toString(),
                antes, estadoEquipamento(equipamento), "SUCESSO");
    }

    private Map<String, Object> estadoQuadra(QuadraPomar quadra) {
        Map<String, Object> estado = new LinkedHashMap<>();
        estado.put("codigo", quadra.getCodigo());
        estado.put("uep", quadra.getUep());
        estado.put("tipo", quadra.getTipo());
        estado.put("tipoFruteira", quadra.getTipoFruteira());
        estado.put("culturas", List.copyOf(quadra.getCulturas()));
        estado.put("origemXPx", quadra.getOrigemXPx());
        estado.put("origemYPx", quadra.getOrigemYPx());
        estado.put("colunas", quadra.getColunas());
        estado.put("linhas", quadra.getLinhas());
        estado.put("passoXPx", decimalQuadraParaAuditoria(quadra.getPassoXPx()));
        estado.put("passoYPx", decimalQuadraParaAuditoria(quadra.getPassoYPx()));
        estado.put("larguraPx", decimalQuadraParaAuditoria(quadra.getLarguraPx()));
        estado.put("alturaPx", decimalQuadraParaAuditoria(quadra.getAlturaPx()));
        estado.put("rotacaoGraus", decimalQuadraParaAuditoria(quadra.getRotacaoGraus()));
        estado.put("ativo", quadra.isAtivo());
        return estado;
    }

    private BigDecimal decimalQuadraParaAuditoria(BigDecimal valor) {
        return valor.setScale(ESCALA_DECIMAL_QUADRA, RoundingMode.HALF_UP);
    }

    private List<UUID> idsResponsaveis(List<QuadraPomarResponsavel> responsaveis) {
        return responsaveis.stream().map(vinculo -> vinculo.getUsuario().getId()).sorted().toList();
    }

    private Map<String, Object> estadoPlanta(PlantaPomar planta) {
        return Map.of(
                "quadraId", planta.getQuadra().getId(),
                "codigo", planta.getCodigo(),
                "cultura", planta.getCultura(),
                "coluna", planta.getColuna(),
                "linha", planta.getLinha(),
                "estado", planta.getEstado()
        );
    }

    private Map<String, Object> estadoEquipamento(EquipamentoPomar equipamento) {
        Map<String, Object> estado = new LinkedHashMap<>();
        estado.put("uep", equipamento.getUep());
        estado.put("categoria", equipamento.getCategoria());
        estado.put("quantidadeTotal", equipamento.getQuantidadeTotal());
        estado.put("quantidadeDisponivel", equipamento.getQuantidadeDisponivel());
        estado.put("unidade", equipamento.getUnidade());
        estado.put("estado", equipamento.getEstado());
        estado.put("ultimaManutencao", Objects.toString(equipamento.getUltimaManutencao(), null));
        estado.put("ativo", equipamento.isAtivo());
        return estado;
    }

    private QuadraPomarDTO representarIndividual(QuadraPomar quadra, Usuario usuario) {
        List<PlantaPomarDTO> plantas = plantaRepository
                .findAllByQuadraIdAndEstadoNotOrderByLinhaAscColunaAsc(quadra.getId(), EstadoPlantaPomar.REMOVIDA)
                .stream().map(PlantaPomarDTO::from).toList();
        boolean gestor = authorization.eProfessorFruticultura(usuario);
        List<AlunoResumoDTO> responsaveis = gestor
                ? responsavelRepository.findAllByQuadraIdWithUsuarioOrderByUsuarioNome(quadra.getId())
                        .stream().map(QuadraPomarResponsavel::getUsuario).map(AlunoResumoDTO::from).toList()
                : List.of(AlunoResumoDTO.from(usuario));
        return QuadraPomarDTO.from(quadra, plantas, responsaveis, authorization.podeEditar(quadra, usuario));
    }

    @Transactional(readOnly = true)
    public TerrenoUepDTO buscarTerreno(Usuario usuario) {
        authorization.exigirAcessoLeituraPomar(usuario);
        return TerrenoUepDTO.from(buscarTerrenoFruticulturaPersistido());
    }

    @Transactional
    public TerrenoUepDTO atualizarTerreno(AtualizarTerrenoUepDTO dados, Usuario usuario) {
        authorization.exigirEdicaoFruticultura(usuario);
        if (dados == null || dados.versao() == null) {
            throw new IllegalArgumentException("Dados e versao do terreno sao obrigatorios");
        }
        String nomeArea = limpar(dados.nomeArea());
        if (nomeArea.isBlank()) {
            throw new IllegalArgumentException("O nome da area do terreno e obrigatorio");
        }
        TerrenoUep terreno = buscarTerrenoFruticulturaPersistido();
        if (terreno.getVersao() != dados.versao()) {
            throw FruticulturaConflictException.versao(
                    "O terreno foi alterado por outra sessao; recarregue os dados");
        }
        validarQuadrasAtivasDentroDoTerreno(dados.largura(), dados.comprimento());
        terreno.atualizar(
                nomeArea,
                dados.largura(),
                dados.comprimento(),
                dados.espacamentoGrade(),
                dados.tipoFormato(),
                usuario
        );
        return TerrenoUepDTO.from(terrenoRepository.saveAndFlush(terreno));
    }

    private void validarQuadrasAtivasDentroDoTerreno(BigDecimal novaLarguraM, BigDecimal novoComprimentoM) {
        double limiteXPx = novaLarguraM.doubleValue() / PX_PARA_METRO;
        double limiteYPx = novoComprimentoM.doubleValue() / PX_PARA_METRO;

        List<QuadraPomar> quadrasAtivas = quadraRepository.findAllAtivasComCulturas();
        for (QuadraPomar quadra : quadrasAtivas) {
            validarQuadraDentroDoTerreno(quadra, limiteXPx, limiteYPx);
        }
    }

    private void validarQuadraDentroDoTerreno(QuadraPomar quadra, double limiteXPx, double limiteYPx) {
        double w = Math.max(
                quadra.getLarguraPx().doubleValue(),
                (quadra.getColunas() - 1) * quadra.getPassoXPx().doubleValue() + quadra.getLarguraPx().doubleValue()
        );
        double h = Math.max(
                quadra.getAlturaPx().doubleValue(),
                (quadra.getLinhas() - 1) * quadra.getPassoYPx().doubleValue() + quadra.getAlturaPx().doubleValue()
        );
        double origemX = quadra.getOrigemXPx();
        double origemY = quadra.getOrigemYPx();
        double rad = Math.toRadians(quadra.getRotacaoGraus().doubleValue());
        double cos = Math.cos(rad);
        double sin = Math.sin(rad);

        double[][] cantosLocais = {
                {0.0, 0.0},
                {w, 0.0},
                {w, h},
                {0.0, h}
        };

        double maxX = Double.NEGATIVE_INFINITY;
        double maxY = Double.NEGATIVE_INFINITY;
        for (double[] canto : cantosLocais) {
            double rx = origemX + canto[0] * cos - canto[1] * sin;
            double ry = origemY + canto[0] * sin + canto[1] * cos;
            if (rx > maxX) maxX = rx;
            if (ry > maxY) maxY = ry;
        }

        if (maxX > limiteXPx + EPSILON_PX || maxY > limiteYPx + EPSILON_PX) {
            throw new IllegalArgumentException(
                    "A quadra " + quadra.getCodigo()
                            + " excede os novos limites fisicos do terreno da UEP Fruticultura"
            );
        }
    }

    private TerrenoUep buscarTerrenoFruticulturaPersistido() {
        if (terrenoRepository == null) {
            throw new IllegalStateException("Repositorio de terreno nao configurado");
        }
        return terrenoRepository.findById(Uep.FRUTICULTURA)
                .orElseGet(() -> terrenoRepository.saveAndFlush(new TerrenoUep(
                        Uep.FRUTICULTURA,
                        TERRENO_PADRAO_NOME,
                        TERRENO_PADRAO_LARGURA_M,
                        TERRENO_PADRAO_COMPRIMENTO_M,
                        BigDecimal.ZERO,
                        BigDecimal.ZERO,
                        TERRENO_PADRAO_GRADE_M,
                        TipoFormatoTerreno.RETANGULAR
                )));
    }

    private QuadraPomar bloquearQuadraAtiva(String id) {
        return quadraRepository.findAtivaByIdForUpdate(id)
                .orElseThrow(() -> new FruticulturaNotFoundException("Quadra", id));
    }

    private QuadraPomar buscarQuadraAtiva(String id) {
        return quadraRepository.findAtivaComCulturasById(id)
                .orElseThrow(() -> new FruticulturaNotFoundException("Quadra", id));
    }

    private PlantaPomar buscarPlanta(UUID id) {
        return plantaRepository.findByIdWithQuadra(id)
                .orElseThrow(() -> new FruticulturaNotFoundException("Planta", id));
    }

    private void validarQuadra(QuadraPomarInputDTO dados) {
        if (dados == null || limpar(dados.codigo()).isBlank() || limpar(dados.nome()).isBlank()
                || dados.tipo() == null || dados.tipoFruteira() == null
                || dados.culturas() == null || dados.culturas().isEmpty()
                || dados.origemXPx() == null || dados.origemYPx() == null
                || dados.colunas() == null || dados.linhas() == null
                || dados.passoXPx() == null || dados.passoYPx() == null
                || dados.larguraPx() == null || dados.alturaPx() == null
                || dados.rotacaoGraus() == null) {
            throw new IllegalArgumentException("Dados da quadra sao obrigatorios");
        }
        if (dados.culturas().stream().map(this::limpar).anyMatch(String::isBlank)) {
            throw new IllegalArgumentException("As culturas da quadra nao podem ser vazias");
        }
        if ((dados.tipo() == TipoQuadraPomar.EQUIPAMENTO) != (dados.tipoFruteira() == TipoFruteira.EQUIPAMENTO)) {
            throw new IllegalArgumentException("Tipo de quadra e tipo de fruteira devem ser consistentes");
        }
        if (dados.origemXPx() < 0 || dados.origemYPx() < 0) {
            throw new IllegalArgumentException("A origem da quadra nao pode ser negativa");
        }
        if (dados.colunas() < 1 || dados.colunas() > 200 || dados.linhas() < 1 || dados.linhas() > 200) {
            throw new IllegalArgumentException("As dimensoes da quadra devem estar entre 1 e 200");
        }
        validarPasso(dados.colunas(), dados.passoXPx(), "passoXPx");
        validarPasso(dados.linhas(), dados.passoYPx(), "passoYPx");
        validarDimensaoPositiva(dados.larguraPx(), "larguraPx");
        validarDimensaoPositiva(dados.alturaPx(), "alturaPx");
        if (dados.rotacaoGraus().abs().compareTo(new BigDecimal("360")) > 0) {
            throw new IllegalArgumentException("A rotacao deve estar entre -360 e 360 graus");
        }
    }

    private void validarPasso(int quantidade, BigDecimal passo, String campo) {
        if (passo.compareTo(MAX_DECIMAL_10_3) > 0) {
            throw new IllegalArgumentException("Valor excede o limite suportado para " + campo);
        }
        if (quantidade == 1 && passo.compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException(campo + " nao pode ser negativo");
        }
        if (quantidade > 1 && passo.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException(campo + " deve ser maior que zero quando houver mais de 1 posicao");
        }
    }

    private void validarDimensaoPositiva(BigDecimal valor, String campo) {
        if (valor.compareTo(BigDecimal.ZERO) <= 0 || valor.compareTo(MAX_DECIMAL_10_3) > 0) {
            throw new IllegalArgumentException(campo + " deve ser maior que zero e dentro do limite suportado");
        }
    }

    private void validarPlanta(PlantaPomarInputDTO dados, QuadraPomar quadra) {
        if (dados == null || limpar(dados.codigo()).isBlank() || limpar(dados.cultura()).isBlank()
                || dados.coluna() == null || dados.linha() == null || dados.estado() == null) {
            throw new IllegalArgumentException("Dados da planta sao obrigatorios");
        }
        if (dados.coluna() < 0 || dados.coluna() >= quadra.getColunas()
                || dados.linha() < 0 || dados.linha() >= quadra.getLinhas()) {
            throw new IllegalArgumentException(
                    "As coordenadas (coluna, linha) devem estar dentro das dimensoes da quadra");
        }
    }

    private void validarEquipamento(EquipamentoPomarInputDTO dados) {
        if (dados == null || limpar(dados.nome()).isBlank() || dados.categoria() == null
                || dados.quantidadeTotal() == null || dados.quantidadeDisponivel() == null
                || limpar(dados.unidade()).isBlank() || dados.estado() == null
                || limpar(dados.localizacao()).isBlank()) {
            throw new IllegalArgumentException("Dados do equipamento sao obrigatorios");
        }
        if (dados.quantidadeTotal() < 1 || dados.quantidadeDisponivel() < 0) {
            throw new IllegalArgumentException("Quantidades do equipamento sao invalidas");
        }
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
