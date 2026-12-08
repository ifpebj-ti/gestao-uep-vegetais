package com.gestao.uep.services;

import com.gestao.uep.domain.canteiro.Canteiro;
import com.gestao.uep.domain.canteiro.CanteiroRepository;
import com.gestao.uep.domain.canteiro.CanteiroResponsavel;
import com.gestao.uep.domain.canteiro.CanteiroResponsavelRepository;
import com.gestao.uep.domain.canteiro.FichaCampo;
import com.gestao.uep.domain.canteiro.FichaCampoRepository;
import com.gestao.uep.domain.canteiro.HistoricoFichaCampoRepository;
import com.gestao.uep.domain.canteiro.TerrenoUep;
import com.gestao.uep.domain.canteiro.TerrenoUepRepository;
import com.gestao.uep.domain.canteiro.TipoCanteiro;
import com.gestao.uep.domain.canteiro.dto.AlunoResumoDTO;
import com.gestao.uep.domain.canteiro.dto.AtualizarCanteiroDTO;
import com.gestao.uep.domain.canteiro.dto.AtualizarFichaCampoDTO;
import com.gestao.uep.domain.canteiro.dto.AtualizarTerrenoUepDTO;
import com.gestao.uep.domain.canteiro.dto.CanteiroDetalheDTO;
import com.gestao.uep.domain.canteiro.dto.CanteiroResumoDTO;
import com.gestao.uep.domain.canteiro.dto.CriarCanteiroDTO;
import com.gestao.uep.domain.canteiro.dto.FichaCampoDTO;
import com.gestao.uep.domain.canteiro.dto.HistoricoFichaCampoDTO;
import com.gestao.uep.domain.canteiro.dto.PosicaoCanteiroDTO;
import com.gestao.uep.domain.canteiro.dto.ResponsaveisDTO;
import com.gestao.uep.domain.canteiro.dto.TerrenoUepDTO;
import com.gestao.uep.domain.usuario.Uep;
import com.gestao.uep.domain.usuario.Usuario;
import com.gestao.uep.domain.usuario.UsuarioRepository;
import com.gestao.uep.domain.usuario.UsuarioRole;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

@Service
public class CanteiroService {

    private static final String STATUS_PENDENTE = "pendente";
    private static final String STATUS_ENTREGUE = "entregue";
    private static final String STATUS_APROVADO = "aprovado";
    private static final Set<String> STATUS_ENTREGA_ALUNO = Set.of(STATUS_PENDENTE, STATUS_ENTREGUE);
    private static final Set<String> CAMPOS_AVALIACAO_DOCENTE = Set.of(
            "statusEntrega", "dataEntrega", "vistoAssinado", "dataVisto", "parecer", "previsaoCalculadaEm"
    );
    private static final Pattern CODIGO_PATTERN = Pattern.compile("^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$");
    private static final BigDecimal MIN_DIMENSAO_CANTEIRO = new BigDecimal("0.50");
    private static final BigDecimal MAX_LARGURA_CANTEIRO = new BigDecimal("50.00");
    private static final BigDecimal MAX_COMPRIMENTO_CANTEIRO = new BigDecimal("100.00");
    private static final BigDecimal MAX_ROTACAO_RAD = new BigDecimal("6.2832");
    private static final BigDecimal MIN_TERRENO_DIM = new BigDecimal("10.00");
    private static final BigDecimal MAX_TERRENO_LARGURA = new BigDecimal("200.00");
    private static final BigDecimal MAX_TERRENO_COMPRIMENTO = new BigDecimal("300.00");
    private static final BigDecimal MIN_GRADE = new BigDecimal("0.10");
    private static final BigDecimal MAX_GRADE = new BigDecimal("5.00");
    private static final double EPSILON_METROS = 1e-4;

    private final CanteiroRepository canteiroRepository;
    private final CanteiroResponsavelRepository responsavelRepository;
    private final FichaCampoRepository fichaRepository;
    private final UsuarioRepository usuarioRepository;
    private final CanteiroAuthorizationService authorizationService;
    private final PrevisaoColheitaService previsaoColheitaService;
    private final FichaCampoHistoricoService historicoService;
    private final HistoricoFichaCampoRepository historicoRepository;
    private final TerrenoUepRepository terrenoRepository;

    @Autowired
    public CanteiroService(
            CanteiroRepository canteiroRepository,
            CanteiroResponsavelRepository responsavelRepository,
            FichaCampoRepository fichaRepository,
            UsuarioRepository usuarioRepository,
            CanteiroAuthorizationService authorizationService,
            PrevisaoColheitaService previsaoColheitaService,
            FichaCampoHistoricoService historicoService,
            HistoricoFichaCampoRepository historicoRepository,
            TerrenoUepRepository terrenoRepository
    ) {
        this.canteiroRepository = canteiroRepository;
        this.responsavelRepository = responsavelRepository;
        this.fichaRepository = fichaRepository;
        this.usuarioRepository = usuarioRepository;
        this.authorizationService = authorizationService;
        this.previsaoColheitaService = previsaoColheitaService;
        this.historicoService = historicoService;
        this.historicoRepository = historicoRepository;
        this.terrenoRepository = terrenoRepository;
    }

    public CanteiroService(
            CanteiroRepository canteiroRepository,
            CanteiroResponsavelRepository responsavelRepository,
            FichaCampoRepository fichaRepository,
            UsuarioRepository usuarioRepository,
            CanteiroAuthorizationService authorizationService,
            PrevisaoColheitaService previsaoColheitaService,
            FichaCampoHistoricoService historicoService,
            HistoricoFichaCampoRepository historicoRepository
    ) {
        this(
                canteiroRepository,
                responsavelRepository,
                fichaRepository,
                usuarioRepository,
                authorizationService,
                previsaoColheitaService,
                historicoService,
                historicoRepository,
                null
        );
    }

    @Transactional(readOnly = true)
    public List<CanteiroResumoDTO> listar(Usuario usuario) {
        authorizationService.exigirLeituraOlericultura(usuario);
        List<Canteiro> canteiros = canteiroRepository.findAllByUepAndAtivoTrueOrderByCodigoAsc(Uep.OLERICULTURA);
        if (canteiros.isEmpty()) {
            return List.of();
        }

        List<String> canteiroIds = canteiros.stream().map(Canteiro::getId).toList();
        Map<String, FichaCampo> fichas = fichaRepository.findAllByCanteiroIdIn(canteiroIds).stream()
                .collect(Collectors.toMap(ficha -> ficha.getCanteiro().getId(), ficha -> ficha));

        Map<String, List<AlunoResumoDTO>> responsaveis;
        if (authorizationService.eProfessorOlericultura(usuario)) {
            responsaveis = responsavelRepository.findAllByCanteiroIdsWithUsuarios(canteiroIds).stream()
                    .collect(Collectors.groupingBy(
                            vinculo -> vinculo.getCanteiro().getId(),
                            Collectors.mapping(vinculo -> AlunoResumoDTO.from(vinculo.getUsuario()), Collectors.toList())
                    ));
        } else {
            // Privacidade: aluno nao recebe dados pessoais (UUID/e-mail) de outros alunos.
            Set<String> vinculados = new HashSet<>(responsavelRepository.findCanteiroIdsByUsuarioId(usuario.getId()));
            List<AlunoResumoDTO> proprio = List.of(AlunoResumoDTO.from(usuario));
            responsaveis = canteiroIds.stream()
                    .filter(vinculados::contains)
                    .collect(Collectors.toMap(id -> id, id -> proprio));
        }

        LocalDate hoje = LocalDate.now();
        return canteiros.stream()
                .map(canteiro -> CanteiroResumoDTO.from(
                        canteiro,
                        fichas.get(canteiro.getId()),
                        responsaveis.getOrDefault(canteiro.getId(), List.of()),
                        hoje
                ))
                .toList();
    }

    @Transactional(readOnly = true)
    public CanteiroDetalheDTO buscarDetalhe(String id, Usuario usuario) {
        authorizationService.exigirLeituraOlericultura(usuario);
        Canteiro canteiro = buscarCanteiroOlericulturaAtivo(id);

        if (authorizationService.eProfessorOlericultura(usuario)) {
            return CanteiroDetalheDTO.from(
                    canteiro,
                    responsaveisDoCanteiro(id).stream().map(AlunoResumoDTO::from).toList(),
                    fichaAtual(canteiro),
                    true
            );
        }

        boolean eResponsavel = authorizationService.podeLer(canteiro, usuario);
        return CanteiroDetalheDTO.from(
                canteiro,
                eResponsavel ? List.of(AlunoResumoDTO.from(usuario)) : List.of(),
                eResponsavel ? fichaAtual(canteiro) : null,
                eResponsavel
        );
    }

    @Transactional
    public CanteiroResumoDTO criar(CriarCanteiroDTO dados, Usuario usuario) {
        authorizationService.exigirGestaoOlericultura(usuario);
        if (dados == null) {
            throw new IllegalArgumentException("Os dados do canteiro sao obrigatorios");
        }

        String codigo = normalizarCodigo(dados.codigo());
        String nome = normalizarObrigatorio(dados.nome(), 255, "nome");
        TipoCanteiro tipo = exigirTipo(dados.tipo());
        if (tipo.eInfraestrutura()) {
            throw new IllegalArgumentException("Somente canteiros de cultivo podem ser criados");
        }
        String setor = normalizarOpcional(dados.setor(), 120, "setor");
        PosicaoNormalizada posicao = validarPosicao(dados.posicao());

        TerrenoUep terreno = buscarTerrenoOlericulturaPersistido();
        validarDentroDoTerreno(
                codigo,
                posicao.x(),
                posicao.z(),
                posicao.largura(),
                posicao.comprimento(),
                posicao.rotacao(),
                terreno.getOrigemX(),
                terreno.getOrigemZ(),
                terreno.getLarguraM(),
                terreno.getComprimentoM()
        );

        if (canteiroRepository.existsByUepAndCodigoIgnoreCaseAndAtivoTrue(Uep.OLERICULTURA, codigo)) {
            throw CanteiroConflictException.duplicidade("Ja existe um canteiro ativo com o codigo: " + codigo);
        }

        Canteiro novo = new Canteiro(
                "c-" + UUID.randomUUID(),
                codigo,
                nome,
                Uep.OLERICULTURA,
                tipo,
                setor,
                posicao.x(),
                posicao.z(),
                posicao.largura(),
                posicao.comprimento(),
                posicao.rotacao(),
                usuario
        );
        Canteiro salvo = canteiroRepository.saveAndFlush(novo);
        return CanteiroResumoDTO.from(salvo, null, List.of(), LocalDate.now());
    }

    @Transactional
    public CanteiroResumoDTO atualizar(String id, AtualizarCanteiroDTO dados, Usuario usuario) {
        authorizationService.exigirGestaoOlericultura(usuario);
        if (dados == null) {
            throw new IllegalArgumentException("Os dados de atualizacao do canteiro sao obrigatorios");
        }

        Canteiro canteiro = buscarCanteiroOlericulturaAtivo(id);
        if (dados.versao() == null || dados.versao() != canteiro.getVersao()) {
            throw CanteiroConflictException.versao(
                    "O canteiro foi alterado por outra sessao; recarregue os dados antes de tentar novamente");
        }

        String codigo = normalizarCodigo(dados.codigo());
        String nome = normalizarObrigatorio(dados.nome(), 255, "nome");
        TipoCanteiro tipo = exigirTipo(dados.tipo());
        if (canteiro.getTipo().eInfraestrutura() != tipo.eInfraestrutura()) {
            throw new IllegalArgumentException(
                    "Nao e permitido alterar a categoria entre setor de infraestrutura e canteiro de cultivo");
        }
        String setor = normalizarOpcional(dados.setor(), 120, "setor");
        PosicaoNormalizada posicao = validarPosicao(dados.posicao());

        TerrenoUep terreno = buscarTerrenoOlericulturaPersistido();
        validarDentroDoTerreno(
                codigo,
                posicao.x(),
                posicao.z(),
                posicao.largura(),
                posicao.comprimento(),
                posicao.rotacao(),
                terreno.getOrigemX(),
                terreno.getOrigemZ(),
                terreno.getLarguraM(),
                terreno.getComprimentoM()
        );

        if (!codigo.equalsIgnoreCase(canteiro.getCodigo())
                && canteiroRepository.existsByUepAndCodigoIgnoreCaseAndAtivoTrueAndIdNot(Uep.OLERICULTURA, codigo, id)) {
            throw CanteiroConflictException.duplicidade("Ja existe um canteiro ativo com o codigo: " + codigo);
        }

        boolean codigoAlterado = !codigo.equals(canteiro.getCodigo());
        canteiro.atualizarLayout(
                codigo,
                nome,
                tipo,
                setor,
                posicao.x(),
                posicao.z(),
                posicao.largura(),
                posicao.comprimento(),
                posicao.rotacao(),
                usuario
        );
        Canteiro salvo = canteiroRepository.saveAndFlush(canteiro);
        FichaCampo ficha = fichaRepository.findByCanteiroId(id).orElse(null);
        if (codigoAlterado && ficha != null) {
            ficha.setCanteiroCodigo(codigo);
            ficha = fichaRepository.save(ficha);
        }
        List<AlunoResumoDTO> responsaveis = responsaveisDoCanteiro(id).stream()
                .map(AlunoResumoDTO::from)
                .toList();
        return CanteiroResumoDTO.from(salvo, ficha, responsaveis, LocalDate.now());
    }

    @Transactional
    public void desativar(String id, Long versaoEsperada, Usuario usuario) {
        authorizationService.exigirGestaoOlericultura(usuario);
        Canteiro canteiro = buscarCanteiroOlericulturaAtivo(id);
        if (versaoEsperada == null || versaoEsperada < 0) {
            throw new IllegalArgumentException("A versao do canteiro e obrigatoria para desativacao");
        }

        if (versaoEsperada != canteiro.getVersao()) {
            throw CanteiroConflictException.versao(
                    "O canteiro foi alterado por outra sessao; recarregue os dados antes de tentar novamente");
        }
        if (canteiro.getTipo().eInfraestrutura()) {
            throw new IllegalArgumentException("Setores de infraestrutura nao podem ser desativados");
        }

        // Desativacao logica: preserva integralmente fichas_campo, historico_fichas_campo
        // e canteiro_responsaveis existentes no banco.
        canteiro.desativar(usuario);
        canteiroRepository.saveAndFlush(canteiro);
    }

    @Transactional(readOnly = true)
    public TerrenoUepDTO buscarTerrenoOlericultura(Usuario usuario) {
        authorizationService.exigirLeituraOlericultura(usuario);
        return TerrenoUepDTO.from(buscarTerrenoOlericulturaPersistido());
    }

    @Transactional
    public TerrenoUepDTO atualizarTerrenoOlericultura(AtualizarTerrenoUepDTO dados, Usuario usuario) {
        authorizationService.exigirGestaoOlericultura(usuario);
        if (dados == null) {
            throw new IllegalArgumentException("Os dados do terreno sao obrigatorios");
        }

        TerrenoUep terreno = buscarTerrenoOlericulturaPersistido();
        if (dados.versao() == null || dados.versao() != terreno.getVersao()) {
            throw CanteiroConflictException.versao(
                    "O terreno foi alterado por outra sessao; recarregue os dados antes de tentar novamente");
        }

        String nomeArea = normalizarObrigatorio(dados.nomeArea(), 160, "nomeArea");
        BigDecimal largura = exigirIntervalo(dados.largura(), MIN_TERRENO_DIM, MAX_TERRENO_LARGURA, 2, "largura");
        BigDecimal comprimento = exigirIntervalo(
                dados.comprimento(), MIN_TERRENO_DIM, MAX_TERRENO_COMPRIMENTO, 2, "comprimento");
        BigDecimal espacamentoGrade = dados.espacamentoGrade() == null
                ? terreno.getEspacamentoGradeM()
                : exigirIntervalo(dados.espacamentoGrade(), MIN_GRADE, MAX_GRADE, 2, "espacamentoGrade");

        List<Canteiro> ativos = canteiroRepository.findAllByUepAndAtivoTrueOrderByCodigoAsc(Uep.OLERICULTURA);
        for (Canteiro canteiro : ativos) {
            validarDentroDoTerreno(
                    canteiro.getCodigo(),
                    canteiro.getPosX(),
                    canteiro.getPosZ(),
                    canteiro.getLarguraM(),
                    canteiro.getComprimentoM(),
                    canteiro.getRotacaoRad(),
                    terreno.getOrigemX(),
                    terreno.getOrigemZ(),
                    largura,
                    comprimento
            );
        }

        terreno.atualizar(nomeArea, largura, comprimento, espacamentoGrade, dados.tipoFormato(), usuario);
        return TerrenoUepDTO.from(terrenoRepository.saveAndFlush(terreno));
    }

    @Transactional(readOnly = true)
    public FichaCampoDTO buscarFicha(String id, Usuario usuario) {
        authorizationService.exigirAcessoFichaPorId(id, usuario);
        Canteiro canteiro = buscarAtivo(id);
        authorizationService.exigirLeitura(canteiro, usuario);
        return fichaAtual(canteiro);
    }

    @Transactional(readOnly = true)
    public List<HistoricoFichaCampoDTO> buscarHistorico(String id, Usuario usuario) {
        authorizationService.exigirAcessoFichaPorId(id, usuario);
        Canteiro canteiro = buscarAtivo(id);
        authorizationService.exigirLeitura(canteiro, usuario);
        return historicoRepository.findAllByCanteiroIdOrderByDataHoraDesc(id).stream()
                .map(HistoricoFichaCampoDTO::from)
                .toList();
    }

    @Transactional
    public FichaCampoDTO atualizarFicha(String id, AtualizarFichaCampoDTO dados, Usuario usuario) {
        authorizationService.exigirAcessoFichaPorId(id, usuario);
        Canteiro canteiro = buscarAtivo(id);
        authorizationService.exigirEdicao(canteiro, usuario);

        FichaCampo ficha = fichaRepository.findByCanteiroId(id).orElseGet(() -> new FichaCampo(canteiro));
        boolean aluno = usuario != null && usuario.getRole() == UsuarioRole.ALUNO;
        String statusAnterior = normalizarStatusEntrega(ficha.getStatusEntrega());
        String statusInformado = normalizarStatusEntrega(dados.statusEntrega());
        if (aluno) {
            exigirAvaliacaoDocenteIntocada(ficha, dados, statusAnterior, statusInformado);
        }
        Map<String, Object> snapshot = historicoService.snapshot(ficha);
        ficha.setGrupo(dados.grupo());
        if (dados.turma() != null) {
            ficha.setTurma(dados.turma().isBlank() ? null : dados.turma().trim());
        }
        ficha.setCanteiroCodigo(valorOuPadrao(dados.canteiroCodigo(), canteiro.getCodigo()));
        ficha.setCultura(dados.cultura());
        ficha.setDataPlantio(dados.dataPlantio());
        ficha.setEspacamento(dados.espacamento());
        ficha.setPlantasPorCanteiro(dados.plantasPorCanteiro());
        ficha.setPrevisaoColheita(dados.previsaoColheita());
        ficha.setAdubacao(dados.adubacao());
        ficha.setControlePragas(dados.controlePragas());
        ficha.setLimpaCapina(dados.limpaCapina());
        ficha.setObs(dados.obs());
        if (!aluno) {
            ficha.setDataEntrega(dados.dataEntrega());
        }
        previsaoColheitaService.aplicar(ficha, dados, usuario);

        if (aluno) {
            boolean conteudoAlterado = conteudoFoiAlterado(snapshot, historicoService.snapshot(ficha));
            boolean statusReaberto = STATUS_APROVADO.equals(statusAnterior)
                    && statusInformado != null
                    && !STATUS_APROVADO.equals(statusInformado);
            if (STATUS_APROVADO.equals(statusAnterior) && (conteudoAlterado || statusReaberto)) {
                // A ficha foi modificada apos o visto: invalida a avaliacao anterior no servidor.
                ficha.setStatusEntrega(STATUS_ENTREGUE);
                ficha.setVistoAssinado(false);
                ficha.setDataVisto(null);
                ficha.setParecer(null);
            } else if (statusInformado != null) {
                ficha.setStatusEntrega(statusInformado);
            }
        } else {
            ficha.setStatusEntrega(valorOuPadrao(dados.statusEntrega(), STATUS_PENDENTE));
            ficha.setVistoAssinado(Boolean.TRUE.equals(dados.vistoAssinado()));
            ficha.setDataVisto(dados.dataVisto());
            ficha.setParecer(dados.parecer());
        }
        ficha.setUpdatedAt(Instant.now());
        ficha.setUpdatedBy(usuario);
        ficha = fichaRepository.save(ficha);
        historicoService.registrarDiferencas(snapshot, ficha, usuario);
        return FichaCampoDTO.from(ficha);
    }

    @Transactional(readOnly = true)
    public List<AlunoResumoDTO> listarResponsaveis(String id, Usuario usuario) {
        authorizationService.exigirAcessoFichaPorId(id, usuario);
        Canteiro canteiro = buscarAtivo(id);
        authorizationService.exigirLeitura(canteiro, usuario);
        if (authorizationService.eProfessorOlericultura(usuario)) {
            return responsaveisDoCanteiro(id).stream().map(AlunoResumoDTO::from).toList();
        }
        return List.of(AlunoResumoDTO.from(usuario));
    }

    @Transactional
    public List<Usuario> substituirResponsaveis(String id, ResponsaveisDTO dados, Usuario professor) {
        authorizationService.exigirGestaoOlericultura(professor);
        Canteiro canteiro = buscarAtivo(id);
        authorizationService.exigirAdministracao(canteiro, professor);

        List<UUID> alunoIds = dados == null || dados.alunoIds() == null
                ? List.of()
                : dados.alunoIds();
        if (alunoIds.size() > 3
                || alunoIds.stream().anyMatch(Objects::isNull)
                || alunoIds.stream().distinct().count() != alunoIds.size()) {
            throw new IllegalArgumentException("Um canteiro deve possuir de zero a tres alunos sem duplicidade");
        }

        List<UUID> idsOrdenados = alunoIds.stream().sorted().toList();
        Map<UUID, Usuario> alunosBloqueados = idsOrdenados.isEmpty()
                ? Map.of()
                : usuarioRepository.findAllByIdInForUpdate(idsOrdenados).stream()
                        .collect(Collectors.toMap(Usuario::getId, aluno -> aluno));

        List<Usuario> alunos = new ArrayList<>();
        for (UUID alunoId : alunoIds) {
            Usuario aluno = alunosBloqueados.get(alunoId);
            if (aluno == null) {
                throw new IllegalArgumentException("Aluno nao encontrado: " + alunoId);
            }
            if (aluno.getRole() != UsuarioRole.ALUNO) {
                throw new IllegalArgumentException("Somente usuarios com papel ALUNO podem ser responsaveis");
            }
            if (!authorizationService.podeVincularAluno(canteiro, aluno, professor)) {
                throw new AccessDeniedException("Aluno fora do escopo da UEP do canteiro");
            }
            alunos.add(aluno);
        }

        responsavelRepository.deleteByCanteiroId(id);
        responsavelRepository.flush();
        for (short ordem = 1; ordem <= alunos.size(); ordem++) {
            responsavelRepository.save(new CanteiroResponsavel(canteiro, alunos.get(ordem - 1), ordem));
        }
        return alunos;
    }

    @Transactional(readOnly = true)
    public List<AlunoResumoDTO> listarAlunos(Usuario professor) {
        authorizationService.exigirProfessor(professor);
        List<Usuario> alunos = usuarioRepository.findAllDisponiveisParaUep(UsuarioRole.ALUNO, professor.getUep());
        return alunos.stream()
                .map(AlunoResumoDTO::from)
                .toList();
    }

    private void exigirAvaliacaoDocenteIntocada(
            FichaCampo ficha,
            AtualizarFichaCampoDTO dados,
            String statusAnterior,
            String statusInformado
    ) {
        boolean mantemAprovacaoExistente = STATUS_APROVADO.equals(statusInformado)
                && STATUS_APROVADO.equals(statusAnterior);
        boolean statusInvalidoParaAluno = statusInformado != null
                && !STATUS_ENTREGA_ALUNO.contains(statusInformado)
                && !mantemAprovacaoExistente;
        boolean tentaAlterarDataEntrega = dados.dataEntrega() != null
                && !Objects.equals(dados.dataEntrega(), ficha.getDataEntrega());
        boolean tentaAlterarAssinatura = dados.vistoAssinado() != null
                && dados.vistoAssinado() != ficha.isVistoAssinado();
        boolean tentaAlterarDataVisto = dados.dataVisto() != null
                && !Objects.equals(dados.dataVisto(), ficha.getDataVisto());
        boolean tentaAlterarParecer = dados.parecer() != null
                && !Objects.equals(dados.parecer(), ficha.getParecer());
        if (statusInvalidoParaAluno || tentaAlterarDataEntrega || tentaAlterarAssinatura
                || tentaAlterarDataVisto || tentaAlterarParecer) {
            throw new AccessDeniedException(
                    "O payload altera a data de entrega ou campos de avaliação fora das permissões do aluno");
        }
    }

    private String normalizarStatusEntrega(String status) {
        if (status == null) {
            return null;
        }
        return status.trim().toLowerCase(Locale.ROOT);
    }

    private boolean conteudoFoiAlterado(Map<String, Object> anterior, Map<String, Object> atual) {
        return anterior.entrySet().stream()
                .filter(entry -> !CAMPOS_AVALIACAO_DOCENTE.contains(entry.getKey()))
                .anyMatch(entry -> !mesmoValor(entry.getValue(), atual.get(entry.getKey())));
    }

    private boolean mesmoValor(Object anterior, Object atual) {
        if (anterior instanceof BigDecimal anteriorDecimal && atual instanceof BigDecimal atualDecimal) {
            return anteriorDecimal.compareTo(atualDecimal) == 0;
        }
        return Objects.equals(anterior, atual);
    }

    private List<Usuario> responsaveisDoCanteiro(String id) {
        return responsavelRepository.findByCanteiroIdOrderByOrdem(id).stream()
                .map(CanteiroResponsavel::getUsuario)
                .toList();
    }

    private Canteiro buscarAtivo(String id) {
        Canteiro canteiro = canteiroRepository.findById(id)
                .orElseThrow(() -> new CanteiroNotFoundException(id));
        if (!canteiro.isAtivo()) {
            throw new CanteiroNotFoundException(id);
        }
        return canteiro;
    }

    private Canteiro buscarCanteiroOlericulturaAtivo(String id) {
        Canteiro canteiro = canteiroRepository.findById(id)
                .orElseThrow(() -> new CanteiroNotFoundException(id));
        if (!Uep.OLERICULTURA.equals(canteiro.getUep())) {
            throw new AccessDeniedException("Usuario nao possui acesso a este canteiro");
        }
        if (!canteiro.isAtivo()) {
            throw new CanteiroNotFoundException(id);
        }
        return canteiro;
    }

    private TerrenoUep buscarTerrenoOlericulturaPersistido() {
        if (terrenoRepository == null) {
            throw new RecursoNaoEncontradoException("Terreno da UEP Olericultura");
        }
        return terrenoRepository.findById(Uep.OLERICULTURA)
                .orElseThrow(() -> new RecursoNaoEncontradoException("Terreno da UEP Olericultura"));
    }

    private String normalizarCodigo(String raw) {
        if (raw == null || raw.isBlank()) {
            throw new IllegalArgumentException("O codigo do canteiro e obrigatorio");
        }
        String limpo = raw.trim().toUpperCase(Locale.ROOT);
        if (!CODIGO_PATTERN.matcher(limpo).matches()) {
            throw new IllegalArgumentException(
                    "O codigo do canteiro deve conter apenas letras, numeros, hifen ou sublinhado (max. 32 caracteres)");
        }
        return limpo;
    }

    private String normalizarObrigatorio(String raw, int maxLen, String campo) {
        if (raw == null || raw.isBlank()) {
            throw new IllegalArgumentException("O campo " + campo + " e obrigatorio");
        }
        String limpo = raw.trim();
        if (limpo.length() > maxLen) {
            throw new IllegalArgumentException("O campo " + campo + " excede o limite de " + maxLen + " caracteres");
        }
        return limpo;
    }

    private String normalizarOpcional(String raw, int maxLen, String campo) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String limpo = raw.trim();
        if (limpo.length() > maxLen) {
            throw new IllegalArgumentException("O campo " + campo + " excede o limite de " + maxLen + " caracteres");
        }
        return limpo;
    }

    private TipoCanteiro exigirTipo(TipoCanteiro tipo) {
        if (tipo == null) {
            throw new IllegalArgumentException("O tipo do canteiro e obrigatorio");
        }
        return tipo;
    }

    private PosicaoNormalizada validarPosicao(PosicaoCanteiroDTO posicao) {
        if (posicao == null || posicao.x() == null || posicao.z() == null) {
            throw new IllegalArgumentException("A posicao (x, z) do canteiro e obrigatoria");
        }
        BigDecimal x = posicao.x().setScale(2, RoundingMode.HALF_UP);
        BigDecimal z = posicao.z().setScale(2, RoundingMode.HALF_UP);
        BigDecimal largura = exigirIntervalo(
                posicao.largura(), MIN_DIMENSAO_CANTEIRO, MAX_LARGURA_CANTEIRO, 2, "largura");
        BigDecimal comprimento = exigirIntervalo(
                posicao.comprimento(), MIN_DIMENSAO_CANTEIRO, MAX_COMPRIMENTO_CANTEIRO, 2, "comprimento");
        BigDecimal rotacao = posicao.rotacao() == null
                ? new BigDecimal("0.0000")
                : exigirIntervalo(posicao.rotacao(), MAX_ROTACAO_RAD.negate(), MAX_ROTACAO_RAD, 4, "rotacao");
        return new PosicaoNormalizada(x, z, largura, comprimento, rotacao);
    }

    private BigDecimal exigirIntervalo(
            BigDecimal valor,
            BigDecimal minimo,
            BigDecimal maximo,
            int escala,
            String campo
    ) {
        if (valor == null) {
            throw new IllegalArgumentException("O campo " + campo + " e obrigatorio");
        }
        if (valor.compareTo(minimo) < 0 || valor.compareTo(maximo) > 0) {
            throw new IllegalArgumentException(
                    "O campo " + campo + " deve estar entre " + minimo + " e " + maximo);
        }
        return valor.setScale(escala, RoundingMode.HALF_UP);
    }

    private void validarDentroDoTerreno(
            String codigo,
            BigDecimal posX,
            BigDecimal posZ,
            BigDecimal largura,
            BigDecimal comprimento,
            BigDecimal rotacao,
            BigDecimal origemX,
            BigDecimal origemZ,
            BigDecimal terrenoLargura,
            BigDecimal terrenoComprimento
    ) {
        double x = posX.doubleValue();
        double z = posZ.doubleValue();
        double w = largura.doubleValue();
        double l = comprimento.doubleValue();
        double rad = rotacao == null ? 0.0 : rotacao.doubleValue();

        double absCos = Math.abs(Math.cos(rad));
        double absSin = Math.abs(Math.sin(rad));
        double halfX = (w * absCos + l * absSin) / 2.0;
        double halfZ = (w * absSin + l * absCos) / 2.0;

        double minX = origemX.doubleValue();
        double maxX = minX + terrenoLargura.doubleValue();
        double minZ = origemZ.doubleValue();
        double maxZ = minZ + terrenoComprimento.doubleValue();

        if (x - halfX < minX - EPSILON_METROS || x + halfX > maxX + EPSILON_METROS
                || z - halfZ < minZ - EPSILON_METROS || z + halfZ > maxZ + EPSILON_METROS) {
            throw new IllegalArgumentException(
                    "O canteiro " + codigo + " excede os limites fisicos do terreno da UEP");
        }
    }

    private FichaCampoDTO fichaAtual(Canteiro canteiro) {
        return fichaRepository.findByCanteiroId(canteiro.getId())
                .map(FichaCampoDTO::from)
                .orElseGet(() -> new FichaCampoDTO(
                        canteiro.getId(),
                        null,
                        null,
                        canteiro.getCodigo(),
                        null,
                        null,
                        null,
                        null,
                        null,
                        null,
                        null,
                        null,
                        null,
                        null,
                        "pendente",
                        null,
                        false,
                        null,
                        null,
                        null,
                        null,
                        false,
                        null,
                        null,
                        null,
                        null
                ));
    }

    private String valorOuPadrao(String valor, String padrao) {
        return valor == null || valor.isBlank() ? padrao : valor;
    }

    private record PosicaoNormalizada(
            BigDecimal x,
            BigDecimal z,
            BigDecimal largura,
            BigDecimal comprimento,
            BigDecimal rotacao
    ) {
    }
}
