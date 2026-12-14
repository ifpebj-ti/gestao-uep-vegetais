package com.gestao.uep.services;

import com.gestao.uep.domain.canteiro.Canteiro;
import com.gestao.uep.domain.canteiro.CanteiroRepository;
import com.gestao.uep.domain.canteiro.CanteiroResponsavel;
import com.gestao.uep.domain.canteiro.CanteiroResponsavelRepository;
import com.gestao.uep.domain.canteiro.FichaCampo;
import com.gestao.uep.domain.canteiro.FichaCampoCiclo;
import com.gestao.uep.domain.canteiro.FichaCampoCicloRepository;
import com.gestao.uep.domain.canteiro.StatusFichaCampo;
import com.gestao.uep.domain.canteiro.FichaCampoRepository;
import com.gestao.uep.domain.canteiro.HistoricoFichaCampoRepository;
import com.gestao.uep.domain.canteiro.TerrenoUep;
import com.gestao.uep.domain.canteiro.TerrenoUepRepository;
import com.gestao.uep.domain.canteiro.dto.AlunoResumoDTO;
import com.gestao.uep.domain.canteiro.dto.AtualizarCanteiroDTO;
import com.gestao.uep.domain.canteiro.dto.AtualizarFichaCampoDTO;
import com.gestao.uep.domain.canteiro.dto.AtualizarTerrenoUepDTO;
import com.gestao.uep.domain.canteiro.dto.AprovarFichaCampoDTO;
import com.gestao.uep.domain.canteiro.dto.CanteiroDetalheDTO;
import com.gestao.uep.domain.canteiro.dto.CanteiroResumoDTO;
import com.gestao.uep.domain.canteiro.dto.CriarCanteiroDTO;
import com.gestao.uep.domain.canteiro.dto.DevolverFichaCampoDTO;
import com.gestao.uep.domain.canteiro.dto.FichaCampoCicloDTO;
import com.gestao.uep.domain.canteiro.dto.FichaCampoDTO;
import com.gestao.uep.domain.canteiro.dto.HistoricoFichaCampoDTO;
import com.gestao.uep.domain.canteiro.dto.ReabrirFichaCampoDTO;
import com.gestao.uep.domain.canteiro.dto.ResponsaveisDTO;
import com.gestao.uep.domain.canteiro.dto.ResponsaveisRespostaDTO;
import com.gestao.uep.domain.canteiro.dto.TerrenoUepDTO;
import com.gestao.uep.domain.canteiro.dto.PosicaoCanteiroDTO;
import com.gestao.uep.domain.usuario.Usuario;
import com.gestao.uep.domain.usuario.UsuarioRepository;
import com.gestao.uep.domain.usuario.UsuarioRole;
import com.gestao.uep.domain.usuario.Uep;
import com.gestao.uep.domain.canteiro.TipoCanteiro;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.Map;
import java.util.Locale;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

@Service
public class CanteiroService {

    private static final ZoneId ZONA_RECIFE = ZoneId.of("America/Recife");
    private static final BigDecimal MIN_TERRENO_DIM = new BigDecimal("10.00");
    private static final BigDecimal MAX_TERRENO_LARGURA = new BigDecimal("200.00");
    private static final BigDecimal MAX_TERRENO_COMPRIMENTO = new BigDecimal("300.00");
    private static final BigDecimal MIN_DIMENSAO_CANTEIRO = new BigDecimal("0.50");
    private static final BigDecimal MAX_LARGURA_CANTEIRO = new BigDecimal("50.00");
    private static final BigDecimal MAX_COMPRIMENTO_CANTEIRO = new BigDecimal("100.00");
    private static final BigDecimal MAX_ROTACAO_RAD = new BigDecimal("6.2832");
    private static final BigDecimal MIN_GRADE = new BigDecimal("0.10");
    private static final BigDecimal MAX_GRADE = new BigDecimal("5.00");
    private static final double EPSILON_METROS = 1e-4;
    private static final Pattern CODIGO_PATTERN = Pattern.compile("^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$");
    private static final List<Short> ORDENS_RESPONSAVEIS = List.of((short) 1, (short) 2, (short) 3);

    private static final Set<String> CAMPOS_AVALIACAO_DOCENTE = Set.of(
            "statusEntrega", "dataEntrega", "vistoAssinado", "dataVisto", "parecer",
            "previsaoCalculadaEm", "cicloProducao", "justificativaDevolucao", "dataDevolucao",
            "justificativaReabertura", "dataReabertura", "responsaveis"
    );

    private final CanteiroRepository canteiroRepository;
    private final CanteiroResponsavelRepository responsavelRepository;
    private final FichaCampoRepository fichaRepository;
    private final FichaCampoCicloRepository cicloRepository;
    private final UsuarioRepository usuarioRepository;
    private final CanteiroAuthorizationService authorizationService;
    private final PrevisaoColheitaService previsaoColheitaService;
    private final FichaCampoHistoricoService historicoService;
    private final HistoricoFichaCampoRepository historicoRepository;
    private final AuditoriaService auditoria;
    private final Clock clock;
    private final TerrenoUepRepository terrenoRepository;

    @Autowired
    public CanteiroService(
            CanteiroRepository canteiroRepository,
            CanteiroResponsavelRepository responsavelRepository,
            FichaCampoRepository fichaRepository,
            FichaCampoCicloRepository cicloRepository,
            UsuarioRepository usuarioRepository,
            CanteiroAuthorizationService authorizationService,
            PrevisaoColheitaService previsaoColheitaService,
            FichaCampoHistoricoService historicoService,
            HistoricoFichaCampoRepository historicoRepository,
            Clock clock,
            AuditoriaService auditoria,
            TerrenoUepRepository terrenoRepository
    ) {
        this.canteiroRepository = canteiroRepository;
        this.responsavelRepository = responsavelRepository;
        this.fichaRepository = fichaRepository;
        this.cicloRepository = cicloRepository;
        this.usuarioRepository = usuarioRepository;
        this.authorizationService = authorizationService;
        this.previsaoColheitaService = previsaoColheitaService;
        this.historicoService = historicoService;
        this.historicoRepository = historicoRepository;
        this.clock = clock == null ? Clock.system(ZONA_RECIFE) : clock.withZone(ZONA_RECIFE);
        this.auditoria = auditoria;
        this.terrenoRepository = terrenoRepository;
    }

    public CanteiroService(
            CanteiroRepository canteiroRepository,
            CanteiroResponsavelRepository responsavelRepository,
            FichaCampoRepository fichaRepository,
            FichaCampoCicloRepository cicloRepository,
            UsuarioRepository usuarioRepository,
            CanteiroAuthorizationService authorizationService,
            PrevisaoColheitaService previsaoColheitaService,
            FichaCampoHistoricoService historicoService,
            HistoricoFichaCampoRepository historicoRepository,
            Clock clock
    ) {
        this(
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
                null,
                null
        );
    }

    public CanteiroService(
            CanteiroRepository canteiroRepository,
            CanteiroResponsavelRepository responsavelRepository,
            FichaCampoRepository fichaRepository,
            FichaCampoCicloRepository cicloRepository,
            UsuarioRepository usuarioRepository,
            CanteiroAuthorizationService authorizationService,
            PrevisaoColheitaService previsaoColheitaService,
            FichaCampoHistoricoService historicoService,
            HistoricoFichaCampoRepository historicoRepository,
            Clock clock,
            AuditoriaService auditoria
    ) {
        this(canteiroRepository, responsavelRepository, fichaRepository, cicloRepository,
                usuarioRepository, authorizationService, previsaoColheitaService,
                historicoService, historicoRepository, clock, auditoria, null);
    }

    public CanteiroService(
            CanteiroRepository canteiroRepository,
            CanteiroResponsavelRepository responsavelRepository,
            FichaCampoRepository fichaRepository,
            UsuarioRepository usuarioRepository,
            CanteiroAuthorizationService authorizationService,
            PrevisaoColheitaService previsaoColheitaService,
            FichaCampoHistoricoService historicoService,
            HistoricoFichaCampoRepository historicoRepository,
            Clock clock
    ) {
        this(
                canteiroRepository,
                responsavelRepository,
                fichaRepository,
                null,
                usuarioRepository,
                authorizationService,
                previsaoColheitaService,
                historicoService,
                historicoRepository,
                clock,
                null,
                null
        );
    }

    public CanteiroService(
            CanteiroRepository canteiroRepository,
            CanteiroResponsavelRepository responsavelRepository,
            FichaCampoRepository fichaRepository,
            UsuarioRepository usuarioRepository,
            CanteiroAuthorizationService authorizationService,
            PrevisaoColheitaService previsaoColheitaService,
            FichaCampoHistoricoService historicoService,
            HistoricoFichaCampoRepository historicoRepository,
            AuditoriaService auditoria
    ) {
        this(
                canteiroRepository,
                responsavelRepository,
                fichaRepository,
                null,
                usuarioRepository,
                authorizationService,
                previsaoColheitaService,
                historicoService,
                historicoRepository,
                Clock.system(ZONA_RECIFE),
                auditoria,
                null
        );
    }

    @Transactional(readOnly = true)
    public List<CanteiroResumoDTO> listar(Usuario usuario) {
        if (usuario == null) {
            return List.of();
        }
        if (!usuario.isEnabled()) {
            throw new AccessDeniedException("Usuario nao autenticado ou desabilitado");
        }
        if (authorizationService.eAdmin(usuario)) {
            throw new AccessDeniedException("Administrador nao possui acesso pedagogico aos canteiros");
        }
        List<Canteiro> canteiros;
        if (usuario.getRole() == UsuarioRole.PROFESSOR) {
            if (!Uep.OLERICULTURA.equals(usuario.getUep())) {
                throw new AccessDeniedException("Professor nao possui acesso a UEP Olericultura");
            }
            canteiros = canteiroRepository.findAllByUepOrderByCodigoAsc(usuario.getUep()).stream()
                    .filter(Canteiro::isAtivo)
                    .toList();
        } else if (usuario.getRole() == UsuarioRole.ALUNO && usuario.getId() != null) {
            if (authorizationService.podeVisualizarLayout(usuario)) {
                canteiros = canteiroRepository.findAllByUepAndAtivoTrueOrderByCodigoAsc(Uep.OLERICULTURA);
            } else {
                List<String> idsVinculados = responsavelRepository.findCanteiroIdsByUsuarioId(usuario.getId());
                if (idsVinculados.isEmpty()) {
                    throw new AccessDeniedException("Usuario nao possui acesso a UEP Olericultura");
                }
                canteiros = canteiroRepository.findAllById(idsVinculados);
                canteiros.sort(Comparator.comparing(Canteiro::getCodigo));
            }
        } else {
            throw new AccessDeniedException("Usuario nao possui acesso a UEP Olericultura");
        }
        if (canteiros.isEmpty()) return List.of();

        List<String> canteiroIds = canteiros.stream().map(Canteiro::getId).toList();
        Map<String, FichaCampo> fichas = fichaRepository.findAllByCanteiroIdIn(canteiroIds).stream()
                .collect(Collectors.toMap(ficha -> ficha.getCanteiro().getId(), ficha -> ficha));
        Map<String, List<AlunoResumoDTO>> responsaveis = responsavelRepository
                .findAllByCanteiroIdsWithUsuarios(canteiroIds).stream()
                .collect(Collectors.groupingBy(
                        vinculo -> vinculo.getCanteiro().getId(),
                        Collectors.mapping(vinculo -> AlunoResumoDTO.from(vinculo.getUsuario()), Collectors.toList())
                ));
        LocalDate hoje = LocalDate.now(clock);
        return canteiros.stream()
                .map(canteiro -> CanteiroResumoDTO.from(
                        canteiro,
                        fichas.get(canteiro.getId()),
                        responsaveisVisiveis(canteiro, usuario, responsaveis),
                        hoje
                ))
                .toList();
    }

    @Transactional(readOnly = true)
    public CanteiroDetalheDTO buscarDetalhe(String id, Usuario usuario) {
        Canteiro canteiro;
        try {
            canteiro = buscar(id);
        } catch (CanteiroNotFoundException notFound) {
            // Usuarios sem acesso ao modulo nao devem conseguir distinguir um ID
            // inexistente de um recurso fora do proprio escopo.
            boolean acessoAmplo = authorizationService.eProfessorOlericultura(usuario)
                    || authorizationService.podeVisualizarLayout(usuario);
            if (!acessoAmplo) {
                throw new AccessDeniedException("Usuario nao possui acesso ao modulo de Olericultura");
            }
            throw notFound;
        }
        if (!canteiro.isAtivo()) {
            throw new CanteiroNotFoundException(id);
        }
        boolean leituraCompleta = authorizationService.podeLer(canteiro, usuario);
        if (!leituraCompleta) {
            try {
                authorizationService.exigirLeitura(canteiro, usuario);
                leituraCompleta = true;
            } catch (AccessDeniedException denied) {
                if (!authorizationService.podeVisualizarLayout(canteiro, usuario)) {
                    throw denied;
                }
            }
        }
        FichaCampoDTO ficha = leituraCompleta ? fichaAtual(canteiro, usuario) : null;
        StatusFichaCampo status = ficha == null ? null : StatusFichaCampo.from(ficha.statusEntrega());
        boolean podeEditar = leituraCompleta && authorizationService.podeEditar(canteiro, usuario)
                && status != null
                && status.podeEditarProducao();
        Map<String, List<AlunoResumoDTO>> responsaveisDetalhe = leituraCompleta
                && usuario != null
                && usuario.getRole() == UsuarioRole.PROFESSOR
                ? Map.of(id, responsaveisDoCanteiro(id).stream().map(AlunoResumoDTO::from).toList())
                : Map.of();
        return CanteiroDetalheDTO.from(
                canteiro,
                leituraCompleta ? responsaveisVisiveis(canteiro, usuario, responsaveisDetalhe) : List.of(),
                ficha,
                podeEditar
        );
    }

    @Transactional(readOnly = true)
    public List<FichaCampoCicloDTO> listarCiclos(String id, Usuario usuario) {
        Canteiro canteiro = buscarAtivo(id);
        authorizationService.exigirLeitura(canteiro, usuario);
        if (cicloRepository == null) {
            return List.of();
        }
        return cicloRepository.findAllByCanteiroIdOrderByCicloProducaoDesc(id).stream()
                .map(FichaCampoCicloDTO::from)
                .toList();
    }

    @Transactional(readOnly = true)
    public FichaCampoDTO buscarFicha(String id, Usuario usuario) {
        Canteiro canteiro = buscarAtivo(id);
        authorizationService.exigirLeitura(canteiro, usuario);
        return fichaAtual(canteiro, usuario);
    }

    @Transactional(readOnly = true)
    public List<HistoricoFichaCampoDTO> buscarHistorico(String id, Usuario usuario) {
        Canteiro canteiro = buscarAtivo(id);
        authorizationService.exigirLeitura(canteiro, usuario);
        return historicoRepository.findTop100ByCanteiroIdOrderByDataHoraDesc(id).stream()
                .map(HistoricoFichaCampoDTO::from)
                .toList();
    }

    @Transactional
    public FichaCampoDTO atualizarFicha(String id, AtualizarFichaCampoDTO dados, Usuario usuario) {
        if (dados == null || dados.estaVazio()) {
            throw new IllegalArgumentException("Informe ao menos um campo de produção para atualizar");
        }
        Canteiro canteiro = buscarParaAtualizacao(id);
        authorizationService.exigirEdicao(canteiro, usuario);

        FichaCampo ficha = fichaRepository.findByCanteiroIdForUpdate(id).orElseGet(() -> new FichaCampo(canteiro));
        StatusFichaCampo statusAnterior = StatusFichaCampo.from(ficha.getStatusEntrega());
        if (statusAnterior == StatusFichaCampo.APROVADO) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Ficha já aprovada não pode ser alterada pelo fluxo de edição");
        }
        if (statusAnterior == StatusFichaCampo.ENTREGUE) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Ficha entregue não pode ser alterada; aguarde avaliação ou devolução docente");
        }
        if (statusAnterior == null || !statusAnterior.podeEditarProducao()) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Estado atual da ficha não permite edição");
        }
        String dataPlantio = normalizarDataPlantio(dados.dataPlantio());

        Map<String, Object> snapshot = historicoService.snapshot(ficha);
        ficha.setGrupo(dados.grupo());
        if (dados.turma() != null) {
            ficha.setTurma(dados.turma().isBlank() ? null : dados.turma().trim());
        }
        ficha.setCanteiroCodigo(valorOuPadrao(dados.canteiroCodigo(), canteiro.getCodigo()));
        ficha.setCultura(dados.cultura());
        ficha.setDataPlantio(dataPlantio);
        ficha.setEspacamento(dados.espacamento());
        ficha.setPlantasPorCanteiro(dados.plantasPorCanteiro());
        ficha.setAdubacao(dados.adubacao());
        ficha.setControlePragas(dados.controlePragas());
        ficha.setLimpaCapina(dados.limpaCapina());
        ficha.setObs(dados.obs());
        previsaoColheitaService.aplicar(ficha, dados, usuario);

        boolean conteudoAlterado = conteudoFoiAlterado(snapshot, historicoService.snapshot(ficha));
        if (ficha.getProduzidoPor() == null && (conteudoAlterado || ficha.getId() == null)) {
            ficha.setProduzidoPor(usuario);
        }
        ficha.setUpdatedAt(Instant.now(clock));
        ficha.setUpdatedBy(usuario);
        ficha = fichaRepository.save(ficha);
        historicoService.registrarDiferencas(snapshot, ficha, usuario);
        return dtoComPermissoes(canteiro, ficha, usuario);
    }

    @Transactional
    public FichaCampoDTO entregarFicha(String id, Usuario usuario) {
        Canteiro canteiro = buscarParaAtualizacao(id);
        authorizationService.exigirEntrega(canteiro, usuario);

        FichaCampo ficha = fichaRepository.findByCanteiroIdForUpdate(id).orElseGet(() -> new FichaCampo(canteiro));
        StatusFichaCampo statusAnterior = StatusFichaCampo.from(ficha.getStatusEntrega());
        if (statusAnterior == StatusFichaCampo.APROVADO) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Ficha já aprovada não pode ser entregue novamente");
        }
        if (statusAnterior == null || !statusAnterior.podeEntregar()) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "A ficha já foi entregue");
        }

        Map<String, Object> snapshot = historicoService.snapshot(ficha);
        ficha.setStatusEntrega(StatusFichaCampo.ENTREGUE.valor());
        ficha.setDataEntrega(LocalDate.now(clock).toString());
        if (ficha.getProduzidoPor() == null) {
            ficha.setProduzidoPor(usuario);
        }
        ficha.setEntreguePor(usuario);
        ficha.setUpdatedAt(Instant.now(clock));
        ficha.setUpdatedBy(usuario);
        ficha = fichaRepository.save(ficha);
        historicoService.registrarDiferencas(snapshot, ficha, usuario);
        return dtoComPermissoes(canteiro, ficha, usuario);
    }

    @Transactional
    public FichaCampoDTO devolverFicha(String id, DevolverFichaCampoDTO dados, Usuario usuario) {
        Canteiro canteiro = buscarParaAtualizacao(id);
        authorizationService.exigirAprovacaoDocente(canteiro, usuario);

        FichaCampo ficha = fichaRepository.findByCanteiroIdForUpdate(id)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.CONFLICT, "A ficha ainda não foi entregue"));
        StatusFichaCampo status = StatusFichaCampo.from(ficha.getStatusEntrega());
        if (status != StatusFichaCampo.ENTREGUE) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Somente fichas entregues podem ser devolvidas");
        }

        Map<String, Object> snapshot = historicoService.snapshot(ficha);
        ficha.setStatusEntrega(StatusFichaCampo.DEVOLVIDA.valor());
        ficha.setJustificativaDevolucao(dados.justificativa().trim());
        ficha.setDevolvidoPor(usuario);
        ficha.setDataDevolucao(LocalDate.now(clock).toString());
        ficha.setUpdatedAt(Instant.now(clock));
        ficha.setUpdatedBy(usuario);
        ficha = fichaRepository.save(ficha);
        historicoService.registrarDiferencas(snapshot, ficha, usuario);
        return dtoComPermissoes(canteiro, ficha, usuario);
    }

    @Transactional
    public FichaCampoDTO aprovarFicha(String id, AprovarFichaCampoDTO dados, Usuario usuario) {
        Canteiro canteiro = buscarParaAtualizacao(id);
        authorizationService.exigirAprovacaoDocente(canteiro, usuario);

        FichaCampo ficha = fichaRepository.findByCanteiroIdForUpdate(id)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.CONFLICT, "A ficha ainda não foi entregue"));
        StatusFichaCampo status = StatusFichaCampo.from(ficha.getStatusEntrega());
        if (status == StatusFichaCampo.APROVADO) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "A ficha já foi aprovada");
        }
        if (status != StatusFichaCampo.ENTREGUE) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Somente fichas entregues podem ser aprovadas");
        }
        if (participouDaProducao(ficha, usuario)) {
            throw new AccessDeniedException(
                    "A aprovação deve ser realizada por uma pessoa diferente de quem editou a ficha");
        }

        Map<String, Object> snapshot = historicoService.snapshot(ficha);
        ficha.setStatusEntrega(StatusFichaCampo.APROVADO.valor());
        ficha.setVistoAssinado(true);
        ficha.setDataVisto(LocalDate.now(clock).toString());
        ficha.setParecer(dados.parecer().trim());
        ficha.setAprovadoPor(usuario);
        ficha.setUpdatedAt(Instant.now(clock));
        ficha.setUpdatedBy(usuario);
        ficha = fichaRepository.save(ficha);
        historicoService.registrarDiferencas(snapshot, ficha, usuario);
        return dtoComPermissoes(canteiro, ficha, usuario);
    }

    @Transactional
    public FichaCampoDTO reabrirFicha(String id, ReabrirFichaCampoDTO dados, Usuario usuario) {
        Canteiro canteiro = buscarParaAtualizacao(id);
        authorizationService.exigirAprovacaoDocente(canteiro, usuario);

        FichaCampo ficha = fichaRepository.findByCanteiroIdForUpdate(id)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.CONFLICT, "Somente fichas aprovadas podem ser reabertas"));
        StatusFichaCampo status = StatusFichaCampo.from(ficha.getStatusEntrega());
        if (status != StatusFichaCampo.APROVADO) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Somente fichas aprovadas podem ser reabertas");
        }

        String justificativa = dados.justificativa().trim();
        String dataReabertura = LocalDate.now(clock).toString();
        Instant agora = Instant.now(clock);

        if (cicloRepository != null) {
            String responsaveisSnapshot = responsavelRepository.findByCanteiroIdOrderByOrdem(id).stream()
                    .map(vinculo -> vinculo.getUsuario().getEmail())
                    .collect(Collectors.joining(", "));
            cicloRepository.save(FichaCampoCiclo.from(
                    ficha,
                    responsaveisSnapshot.isBlank() ? null : responsaveisSnapshot,
                    usuario,
                    dataReabertura,
                    justificativa,
                    agora
            ));
        }

        Map<String, Object> snapshot = historicoService.snapshot(ficha);
        Integer cicloAnterior = cicloAtual(ficha);
        ficha.setCicloProducao(cicloAnterior + 1);
        ficha.setStatusEntrega(StatusFichaCampo.EM_ANDAMENTO.valor());
        // Reinicializa todos os campos operacionais de producao para o novo ciclo,
        // preservando os dados estruturais do canteiro (canteiroCodigo e turma).
        ficha.setGrupo(null);
        ficha.setCultura(null);
        ficha.setDataPlantio(null);
        ficha.setEspacamento(null);
        ficha.setPlantasPorCanteiro(null);
        ficha.setPlantasPorHa(null);
        ficha.setPrevisaoColheita(null);
        ficha.setAdubacao(null);
        ficha.setControlePragas(null);
        ficha.setLimpaCapina(null);
        ficha.setObs(null);
        ficha.setModeloCultivo(null);
        ficha.setAreaCanteiroM2(null);
        ficha.setPlantasPorCanteiroValor(null);
        ficha.setPlantasPorHaValor(null);
        ficha.setPrevisaoPlantas(null);
        ficha.setPrevisaoColheitaKg(null);
        ficha.setPrevisaoFatorAproveitamento(null);
        ficha.setPrevisaoCalculadaEm(null);
        ficha.setPrevisaoAviso(null);
        ficha.setPrevisaoModeloNome(null);
        ficha.setPrevisaoEspacamentoLinhasM(null);
        ficha.setPrevisaoEspacamentoPlantasM(null);
        ficha.setPrevisaoUnidadeProducao(null);
        ficha.setPrevisaoProdutividadeKgPorPlanta(null);
        ficha.setPrevisaoPesoMedioKgPorUnidade(null);
        ficha.setPrevisaoPesoMedioKgPorPlanta(null);
        ficha.setDataEntrega(null);
        ficha.setVistoAssinado(false);
        ficha.setDataVisto(null);
        ficha.setParecer(null);
        ficha.setProduzidoPor(null);
        ficha.setEntreguePor(null);
        ficha.setAprovadoPor(null);
        ficha.setJustificativaDevolucao(null);
        ficha.setDevolvidoPor(null);
        ficha.setDataDevolucao(null);
        ficha.setJustificativaReabertura(justificativa);
        ficha.setReabertoPor(usuario);
        ficha.setDataReabertura(dataReabertura);
        ficha.setUpdatedAt(agora);
        ficha.setUpdatedBy(usuario);
        ficha = fichaRepository.save(ficha);
        historicoService.registrarDiferencas(snapshot, ficha, usuario, cicloAnterior);
        return dtoComPermissoes(canteiro, ficha, usuario);
    }

    private FichaCampoDTO dtoComPermissoes(Canteiro canteiro, FichaCampo ficha, Usuario usuario) {
        return FichaCampoDTO.from(
                ficha,
                podeAprovar(canteiro, ficha, usuario),
                podeDevolver(canteiro, ficha, usuario),
                podeReabrir(canteiro, ficha, usuario)
        );
    }

    private boolean podeAprovar(Canteiro canteiro, FichaCampo ficha, Usuario usuario) {
        if (!authorizationService.podeAprovarDocente(canteiro, usuario)
                || StatusFichaCampo.from(ficha.getStatusEntrega()) != StatusFichaCampo.ENTREGUE) {
            return false;
        }
        return !participouDaProducao(ficha, usuario);
    }

    private boolean podeDevolver(Canteiro canteiro, FichaCampo ficha, Usuario usuario) {
        return authorizationService.podeAprovarDocente(canteiro, usuario)
                && StatusFichaCampo.from(ficha.getStatusEntrega()) == StatusFichaCampo.ENTREGUE;
    }

    private boolean podeReabrir(Canteiro canteiro, FichaCampo ficha, Usuario usuario) {
        return authorizationService.podeAprovarDocente(canteiro, usuario)
                && StatusFichaCampo.from(ficha.getStatusEntrega()) == StatusFichaCampo.APROVADO;
    }

    private boolean participouDaProducao(FichaCampo ficha, Usuario usuario) {
        if (usuario == null || usuario.getId() == null) {
            return true;
        }
        UUID usuarioId = usuario.getId();
        UUID produzidoPorId = ficha.getProduzidoPor() == null ? null : ficha.getProduzidoPor().getId();
        UUID entreguePorId = ficha.getEntreguePor() == null ? null : ficha.getEntreguePor().getId();
        if (usuarioId.equals(produzidoPorId) || usuarioId.equals(entreguePorId)) {
            return true;
        }
        Set<UUID> autoresProducao = autoresDaProducao(ficha);
        if (autoresProducao.contains(usuarioId)) {
            return true;
        }
        UUID autorAtual = ficha.getUpdatedBy() == null ? null : ficha.getUpdatedBy().getId();
        return produzidoPorId == null && autoresProducao.isEmpty() && usuarioId.equals(autorAtual);
    }

    private Set<UUID> autoresDaProducao(FichaCampo ficha) {
        Set<UUID> autores = historicoRepository.findAutoresProducaoByCanteiroIdAndCiclo(
                ficha.getCanteiro().getId(),
                cicloAtual(ficha),
                CAMPOS_AVALIACAO_DOCENTE
        );
        return autores == null ? Set.of() : autores;
    }

    private String normalizarDataPlantio(String valor) {
        if (valor == null || valor.isBlank()) return null;
        LocalDate data;
        try {
            data = LocalDate.parse(valor.trim());
        } catch (java.time.format.DateTimeParseException isoErro) {
            try {
                data = LocalDate.parse(valor.trim(), java.time.format.DateTimeFormatter.ofPattern("d/M/uuuu")
                        .withResolverStyle(java.time.format.ResolverStyle.STRICT));
            } catch (java.time.format.DateTimeParseException formatoErro) {
                throw new IllegalArgumentException("A data de plantio deve usar o formato AAAA-MM-DD ou D/M/AAAA");
            }
        }
        if (data.isBefore(LocalDate.of(1900, 1, 1)) || data.isAfter(LocalDate.now(clock).plusDays(365))) {
            throw new IllegalArgumentException("A data de plantio está fora do intervalo plausível");
        }
        return data.toString();
    }

    private Integer cicloAtual(FichaCampo ficha) {
        return ficha.getCicloProducao() == null || ficha.getCicloProducao() < 1
                ? 1
                : ficha.getCicloProducao();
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

    @Transactional(readOnly = true)
    public List<Usuario> responsaveis(String id) {
        buscar(id);
        return responsavelRepository.findByCanteiroIdOrderByOrdem(id).stream()
                .map(CanteiroResponsavel::getUsuario)
                .toList();
    }

    @Transactional(readOnly = true)
    public ResponsaveisRespostaDTO buscarResponsaveis(String id, Usuario usuario) {
        Canteiro canteiro = buscar(id);
        authorizationService.exigirLeitura(canteiro, usuario);
        return new ResponsaveisRespostaDTO(
                responsavelRepository.findByCanteiroIdOrderByOrdem(id).stream()
                        .map(vinculo -> AlunoResumoDTO.from(vinculo.getUsuario())).toList(),
                canteiro.getResponsaveisVersao()
        );
    }

    @Transactional
    public List<Usuario> substituirResponsaveis(String id, ResponsaveisDTO dados, Usuario professor) {
        Canteiro canteiro = buscarParaAtualizacao(id);
        authorizationService.exigirAdministracao(canteiro, professor);

        FichaCampo fichaExistente = fichaRepository.findByCanteiroIdForUpdate(id).orElse(null);
        if (fichaExistente != null
                && StatusFichaCampo.from(fichaExistente.getStatusEntrega()) == StatusFichaCampo.APROVADO) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Não é permitido alterar responsáveis de uma ficha aprovada; reabra o ciclo antes");
        }

        if (dados == null || dados.alunoIds() == null || dados.versao() == null) {
            throw new IllegalArgumentException("Informe a equipe e a versão atual dos responsáveis");
        }
        List<UUID> alunoIds = dados.alunoIds();
        if (alunoIds.size() > 3
                || alunoIds.stream().anyMatch(java.util.Objects::isNull)
                || alunoIds.stream().distinct().count() != alunoIds.size()) {
            throw new IllegalArgumentException("Um canteiro deve possuir de zero a tres alunos sem duplicidade");
        }

        if (dados.versao() != canteiro.getResponsaveisVersao()) {
            throw new org.springframework.web.server.ResponseStatusException(
                    org.springframework.http.HttpStatus.CONFLICT,
                    "A equipe foi alterada por outra sessão; recarregue os dados antes de salvar");
        }
        List<CanteiroResponsavel> atuais = responsavelRepository.findByCanteiroIdOrderByOrdem(id);
        List<UUID> idsAtuais = atuais.stream().map(v -> v.getUsuario().getId()).toList();
        Set<UUID> novosIds = Set.copyOf(alunoIds);
        long removidos = idsAtuais.stream().filter(idAtual -> !novosIds.contains(idAtual)).count();
        if (removidos > 1 && !dados.confirmarRemocao()) {
            throw new IllegalArgumentException("Confirme a remoção de múltiplos responsáveis antes de salvar");
        }
        if (alunoIds.isEmpty() && !atuais.isEmpty() && !dados.confirmarRemocao()) {
            throw new IllegalArgumentException("Confirme a remoção de todos os responsáveis antes de salvar");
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
                throw new org.springframework.security.access.AccessDeniedException(
                        "Aluno fora do escopo da UEP do canteiro");
            }
            alunos.add(aluno);
        }

        String responsaveisAnteriores = atuais.stream()
                .map(vinculo -> vinculo.getUsuario().getEmail())
                .collect(Collectors.joining(", "));
        String responsaveisNovos = alunos.stream()
                .map(Usuario::getEmail)
                .collect(Collectors.joining(", "));
        if (alunos.size() > ORDENS_RESPONSAVEIS.size()) {
            throw new IllegalArgumentException(
                    "Quantidade de responsaveis excede o limite suportado pelo canteiro");
        }
        responsavelRepository.deleteByCanteiroId(id);
        // Garante que os vínculos antigos sejam removidos antes de inserir
        // novamente os responsáveis, respeitando a restrição única do banco.
        responsavelRepository.flush();
        var ordens = ORDENS_RESPONSAVEIS.iterator();
        for (Usuario aluno : alunos) {
            responsavelRepository.save(new CanteiroResponsavel(
                    canteiro, aluno, ordens.next()));
        }
        if (!idsAtuais.equals(alunoIds)) {
            canteiro.incrementarVersaoResponsaveis();
            historicoService.registrarAlteracaoManual(
                    canteiro,
                    fichaExistente == null ? 1 : cicloAtual(fichaExistente),
                    professor,
                    "responsaveis",
                    responsaveisAnteriores.isBlank() ? null : responsaveisAnteriores,
                    responsaveisNovos.isBlank() ? null : responsaveisNovos
            );
            if (auditoria != null) {
                auditoria.registrar(professor, "canteiro.responsaveis.alterados", "canteiro", id,
                        Map.of("alunoIds", idsAtuais), Map.of("alunoIds", List.copyOf(alunoIds)), "SUCESSO");
            }
        }
        return alunos;
    }

    @Transactional
    public ResponsaveisRespostaDTO substituirResponsaveisComResposta(String id, ResponsaveisDTO dados, Usuario professor) {
        List<Usuario> atuais = substituirResponsaveis(id, dados, professor);
        Canteiro canteiro = buscar(id);
        return new ResponsaveisRespostaDTO(
                atuais.stream().map(AlunoResumoDTO::from).toList(),
                canteiro.getResponsaveisVersao()
        );
    }

    @Transactional(readOnly = true)
    public List<AlunoResumoDTO> listarAlunos(Usuario professor) {
        authorizationService.exigirProfessor(professor);
        List<Usuario> alunos = !Uep.valida(professor.getUep())
                ? List.of()
                : usuarioRepository.findAllDisponiveisParaUep(UsuarioRole.ALUNO, professor.getUep());
        return alunos.stream()
                .map(AlunoResumoDTO::from)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<CanteiroResumoDTO> listarPorLayout(Usuario usuario) {
        authorizationService.exigirLeituraOlericultura(usuario);
        List<Canteiro> canteiros = canteiroRepository.findAllByUepAndAtivoTrueOrderByCodigoAsc(Uep.OLERICULTURA);
        Map<String, FichaCampo> fichas = fichaRepository.findAllByCanteiroIdIn(
                        canteiros.stream().map(Canteiro::getId).toList()).stream()
                .collect(Collectors.toMap(ficha -> ficha.getCanteiro().getId(), ficha -> ficha));
        Map<String, List<AlunoResumoDTO>> responsaveis = responsavelRepository
                .findAllByCanteiroIdsWithUsuarios(canteiros.stream().map(Canteiro::getId).toList()).stream()
                .collect(Collectors.groupingBy(v -> v.getCanteiro().getId(), Collectors.mapping(
                        v -> AlunoResumoDTO.from(v.getUsuario()), Collectors.toList())));
        return canteiros.stream()
                .map(c -> CanteiroResumoDTO.from(c, fichas.get(c.getId()),
                        responsaveis.getOrDefault(c.getId(), List.of()), LocalDate.now(clock)))
                .toList();
    }

    @Transactional
    public CanteiroResumoDTO criar(CriarCanteiroDTO dados, Usuario usuario) {
        authorizationService.exigirGestaoOlericultura(usuario);
        if (dados == null) throw new IllegalArgumentException("Os dados do canteiro sao obrigatorios");
        String codigo = normalizarCodigo(dados.codigo());
        String nome = normalizarObrigatorio(dados.nome(), 255, "nome");
        TipoCanteiro tipo = dados.tipo();
        if (tipo == null || tipo.eInfraestrutura()) {
            throw new IllegalArgumentException("Somente canteiros de cultivo podem ser criados");
        }
        PosicaoNormalizada posicao = validarPosicao(dados.posicao());
        TerrenoUep terreno = buscarTerrenoOlericulturaPersistido();
        validarDentroDoTerreno(codigo, posicao.x(), posicao.z(), posicao.largura(), posicao.comprimento(),
                posicao.rotacao(), terreno.getOrigemX(), terreno.getOrigemZ(), terreno.getLarguraM(), terreno.getComprimentoM());
        if (canteiroRepository.existsByUepAndCodigoIgnoreCaseAndAtivoTrue(Uep.OLERICULTURA, codigo)) {
            throw CanteiroConflictException.duplicidade("Ja existe um canteiro ativo com o codigo: " + codigo);
        }
        Canteiro novo = new Canteiro("c-" + UUID.randomUUID(), codigo, nome, Uep.OLERICULTURA,
                tipo, dados.setor(), posicao.x(), posicao.z(), posicao.largura(), posicao.comprimento(),
                posicao.rotacao(), usuario);
        Canteiro salvo = canteiroRepository.saveAndFlush(novo);
        return CanteiroResumoDTO.from(salvo, null, List.of(), LocalDate.now(clock));
    }

    @Transactional
    public CanteiroResumoDTO atualizar(String id, AtualizarCanteiroDTO dados, Usuario usuario) {
        authorizationService.exigirGestaoOlericultura(usuario);
        if (dados == null) throw new IllegalArgumentException("Os dados de atualizacao do canteiro sao obrigatorios");
        Canteiro canteiro = buscarCanteiroOlericulturaAtivo(id);
        if (dados.versao() == null || dados.versao() != canteiro.getVersao()) {
            throw CanteiroConflictException.versao("O canteiro foi alterado por outra sessao; recarregue os dados antes de tentar novamente");
        }
        String codigo = normalizarCodigo(dados.codigo());
        String nome = normalizarObrigatorio(dados.nome(), 255, "nome");
        TipoCanteiro tipo = dados.tipo();
        if (tipo == null || tipo.eInfraestrutura()) throw new IllegalArgumentException("Tipo de canteiro invalido");
        PosicaoNormalizada posicao = validarPosicao(dados.posicao());
        TerrenoUep terreno = buscarTerrenoOlericulturaPersistido();
        validarDentroDoTerreno(codigo, posicao.x(), posicao.z(), posicao.largura(), posicao.comprimento(),
                posicao.rotacao(), terreno.getOrigemX(), terreno.getOrigemZ(), terreno.getLarguraM(), terreno.getComprimentoM());
        if (!codigo.equalsIgnoreCase(canteiro.getCodigo())
                && canteiroRepository.existsByUepAndCodigoIgnoreCaseAndAtivoTrueAndIdNot(Uep.OLERICULTURA, codigo, id)) {
            throw CanteiroConflictException.duplicidade("Ja existe um canteiro ativo com o codigo: " + codigo);
        }
        canteiro.atualizarLayout(codigo, nome, tipo, dados.setor(), posicao.x(), posicao.z(), posicao.largura(),
                posicao.comprimento(), posicao.rotacao(), usuario);
        Canteiro salvo = canteiroRepository.saveAndFlush(canteiro);
        fichaRepository.findByCanteiroIdForUpdate(id).ifPresent(ficha -> {
            ficha.setCanteiroCodigo(codigo);
            fichaRepository.save(ficha);
        });
        return CanteiroResumoDTO.from(salvo, fichaRepository.findByCanteiroId(id).orElse(null),
                responsaveisDoCanteiro(id).stream().map(AlunoResumoDTO::from).toList(), LocalDate.now(clock));
    }

    @Transactional
    public void desativar(String id, Long versaoEsperada, Usuario usuario) {
        authorizationService.exigirGestaoOlericultura(usuario);
        Canteiro canteiro = buscarCanteiroOlericulturaAtivo(id);
        if (canteiro.getTipo() != null && canteiro.getTipo().eInfraestrutura()) {
            throw new IllegalArgumentException("Canteiros de infraestrutura nao podem ser desativados por esta rota");
        }
        if (versaoEsperada == null) {
            throw new IllegalArgumentException("Informe a versao atual do canteiro");
        }
        if (versaoEsperada != canteiro.getVersao()) {
            throw CanteiroConflictException.versao("O canteiro foi alterado por outra sessao; recarregue os dados antes de tentar novamente");
        }
        canteiro.desativar(usuario);
        canteiroRepository.saveAndFlush(canteiro);
    }

    @Transactional(readOnly = true)
    public List<AlunoResumoDTO> listarResponsaveis(String id, Usuario usuario) {
        Canteiro canteiro = buscarCanteiroOlericulturaAtivo(id);
        authorizationService.exigirLeitura(canteiro, usuario);
        return responsaveisDoCanteiro(id).stream().map(AlunoResumoDTO::from).toList();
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

        for (Canteiro canteiro : canteiroRepository.findAllByUepAndAtivoTrueOrderByCodigoAsc(Uep.OLERICULTURA)) {
            validarDentroDoTerreno(
                    canteiro.getCodigo(), canteiro.getPosX(), canteiro.getPosZ(), canteiro.getLarguraM(),
                    canteiro.getComprimentoM(), canteiro.getRotacaoRad(), terreno.getOrigemX(), terreno.getOrigemZ(),
                    largura, comprimento
            );
        }

        terreno.atualizar(nomeArea, largura, comprimento, espacamentoGrade, dados.tipoFormato(), usuario);
        return TerrenoUepDTO.from(terrenoRepository.saveAndFlush(terreno));
    }

    private TerrenoUep buscarTerrenoOlericulturaPersistido() {
        if (terrenoRepository == null) {
            throw new RecursoNaoEncontradoException("Terreno da UEP Olericultura");
        }
        return terrenoRepository.findById(Uep.OLERICULTURA)
                .orElseThrow(() -> new RecursoNaoEncontradoException("Terreno da UEP Olericultura"));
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

    private String normalizarCodigo(String raw) {
        if (raw == null || raw.isBlank()) throw new IllegalArgumentException("O codigo do canteiro e obrigatorio");
        String limpo = raw.trim().toUpperCase(Locale.ROOT);
        if (!CODIGO_PATTERN.matcher(limpo).matches()) {
            throw new IllegalArgumentException("O codigo do canteiro deve conter apenas letras, numeros, hifen ou sublinhado (max. 32 caracteres)");
        }
        return limpo;
    }

    private PosicaoNormalizada validarPosicao(PosicaoCanteiroDTO posicao) {
        if (posicao == null || posicao.x() == null || posicao.z() == null) {
            throw new IllegalArgumentException("A posicao (x, z) do canteiro e obrigatoria");
        }
        BigDecimal x = posicao.x().setScale(2, RoundingMode.HALF_UP);
        BigDecimal z = posicao.z().setScale(2, RoundingMode.HALF_UP);
        BigDecimal largura = exigirIntervalo(posicao.largura(), MIN_DIMENSAO_CANTEIRO, MAX_LARGURA_CANTEIRO, 2, "largura");
        BigDecimal comprimento = exigirIntervalo(posicao.comprimento(), MIN_DIMENSAO_CANTEIRO, MAX_COMPRIMENTO_CANTEIRO, 2, "comprimento");
        BigDecimal rotacao = posicao.rotacao() == null
                ? BigDecimal.ZERO.setScale(4)
                : exigirIntervalo(posicao.rotacao(), MAX_ROTACAO_RAD.negate(), MAX_ROTACAO_RAD, 4, "rotacao");
        return new PosicaoNormalizada(x, z, largura, comprimento, rotacao);
    }

    private Canteiro buscarCanteiroOlericulturaAtivo(String id) {
        Canteiro canteiro = canteiroRepository.findByIdAndAtivoTrue(id)
                .orElseThrow(() -> new CanteiroNotFoundException(id));
        if (!Uep.OLERICULTURA.equals(canteiro.getUep())) {
            throw new AccessDeniedException("Usuario nao possui acesso a este canteiro");
        }
        return canteiro;
    }

    private Canteiro buscarAtivo(String id) {
        Canteiro canteiro = buscar(id);
        if (!canteiro.isAtivo()) {
            throw new CanteiroNotFoundException(id);
        }
        return canteiro;
    }

    private List<Usuario> responsaveisDoCanteiro(String id) {
        return responsavelRepository.findByCanteiroIdOrderByOrdem(id).stream()
                .map(CanteiroResponsavel::getUsuario)
                .toList();
    }

    private List<AlunoResumoDTO> responsaveisVisiveis(
            Canteiro canteiro,
            Usuario usuario,
            Map<String, List<AlunoResumoDTO>> responsaveisPorCanteiro
    ) {
        List<AlunoResumoDTO> todos = responsaveisPorCanteiro.get(canteiro.getId());
        if (usuario.getRole() == UsuarioRole.PROFESSOR) {
            return todos == null ? List.of() : todos;
        }
        return responsavelRepository.existsByCanteiroIdAndUsuarioId(canteiro.getId(), usuario.getId())
                ? List.of(AlunoResumoDTO.from(usuario))
                : List.of();
    }

    private BigDecimal exigirIntervalo(
            BigDecimal valor, BigDecimal minimo, BigDecimal maximo, int escala, String campo) {
        if (valor == null || valor.compareTo(minimo) < 0 || valor.compareTo(maximo) > 0) {
            throw new IllegalArgumentException("O campo " + campo + " deve estar entre " + minimo + " e " + maximo);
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
        double halfX = (w * Math.abs(Math.cos(rad)) + l * Math.abs(Math.sin(rad))) / 2.0;
        double halfZ = (w * Math.abs(Math.sin(rad)) + l * Math.abs(Math.cos(rad))) / 2.0;
        double minX = origemX.doubleValue();
        double maxX = minX + terrenoLargura.doubleValue();
        double minZ = origemZ.doubleValue();
        double maxZ = minZ + terrenoComprimento.doubleValue();
        if (x - halfX < minX - EPSILON_METROS || x + halfX > maxX + EPSILON_METROS
                || z - halfZ < minZ - EPSILON_METROS || z + halfZ > maxZ + EPSILON_METROS) {
            throw new IllegalArgumentException("O canteiro " + codigo + " excede os limites fisicos do terreno da UEP");
        }
    }

    private record PosicaoNormalizada(
            BigDecimal x,
            BigDecimal z,
            BigDecimal largura,
            BigDecimal comprimento,
            BigDecimal rotacao
    ) {
    }

    private Canteiro buscar(String id) {
        return canteiroRepository.findById(id).orElseThrow(() -> new CanteiroNotFoundException(id));
    }

    private Canteiro buscarParaAtualizacao(String id) {
        return canteiroRepository.findByIdForUpdate(id).orElseThrow(() -> new CanteiroNotFoundException(id));
    }

    private FichaCampoDTO fichaAtual(Canteiro canteiro, Usuario usuario) {
        return fichaRepository.findByCanteiroId(canteiro.getId())
                .map(ficha -> dtoComPermissoes(canteiro, ficha, usuario))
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
                        null,
                        null,
                        null,
                        1,
                        null,
                        null,
                        null,
                        null,
                        null,
                        null,
                        false,
                        null,
                        null,
                        null,
                        null,
                        false,
                        false,
                        false
                ));
    }

    private String valorOuPadrao(String valor, String padrao) {
        return valor == null || valor.isBlank() ? padrao : valor;
    }
}
