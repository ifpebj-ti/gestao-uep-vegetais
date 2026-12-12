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
import com.gestao.uep.domain.canteiro.dto.AlunoResumoDTO;
import com.gestao.uep.domain.canteiro.dto.AtualizarFichaCampoDTO;
import com.gestao.uep.domain.canteiro.dto.AprovarFichaCampoDTO;
import com.gestao.uep.domain.canteiro.dto.CanteiroDetalheDTO;
import com.gestao.uep.domain.canteiro.dto.CanteiroResumoDTO;
import com.gestao.uep.domain.canteiro.dto.DevolverFichaCampoDTO;
import com.gestao.uep.domain.canteiro.dto.FichaCampoCicloDTO;
import com.gestao.uep.domain.canteiro.dto.FichaCampoDTO;
import com.gestao.uep.domain.canteiro.dto.HistoricoFichaCampoDTO;
import com.gestao.uep.domain.canteiro.dto.ReabrirFichaCampoDTO;
import com.gestao.uep.domain.canteiro.dto.ResponsaveisDTO;
import com.gestao.uep.domain.canteiro.dto.ResponsaveisRespostaDTO;
import com.gestao.uep.domain.usuario.Usuario;
import com.gestao.uep.domain.usuario.UsuarioRepository;
import com.gestao.uep.domain.usuario.UsuarioRole;
import com.gestao.uep.domain.usuario.Uep;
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
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.Map;
import java.util.stream.Collectors;

@Service
public class CanteiroService {

    private static final ZoneId ZONA_RECIFE = ZoneId.of("America/Recife");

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
            AuditoriaService auditoria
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
                auditoria
        );
    }

    @Transactional(readOnly = true)
    public List<CanteiroResumoDTO> listar(Usuario usuario) {
        if (authorizationService.eAdmin(usuario)) {
            throw new AccessDeniedException("Administrador nao possui acesso pedagogico aos canteiros");
        }
        List<Canteiro> canteiros;
        if (usuario != null && usuario.getRole() == UsuarioRole.PROFESSOR
                && Uep.valida(usuario.getUep())) {
            canteiros = canteiroRepository.findAllByUepOrderByCodigoAsc(usuario.getUep());
        } else if (usuario != null && usuario.getRole() == UsuarioRole.ALUNO
                && usuario.getId() != null) {
            canteiros = canteiroRepository.findAllById(
                    responsavelRepository.findCanteiroIdsByUsuarioId(usuario.getId())
            );
            canteiros.sort(Comparator.comparing(Canteiro::getCodigo));
        } else {
            return List.of();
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
                        responsaveis.getOrDefault(canteiro.getId(), List.of()),
                        hoje
                ))
                .toList();
    }

    @Transactional(readOnly = true)
    public CanteiroDetalheDTO buscarDetalhe(String id, Usuario usuario) {
        Canteiro canteiro = buscar(id);
        authorizationService.exigirLeitura(canteiro, usuario);
        FichaCampoDTO ficha = fichaAtual(canteiro, usuario);
        StatusFichaCampo status = StatusFichaCampo.from(ficha.statusEntrega());
        boolean podeEditar = authorizationService.podeEditar(canteiro, usuario)
                && status != null
                && status.podeEditarProducao();
        return CanteiroDetalheDTO.from(
                canteiro,
                responsaveis(id).stream().map(AlunoResumoDTO::from).toList(),
                ficha,
                podeEditar
        );
    }

    @Transactional(readOnly = true)
    public List<FichaCampoCicloDTO> listarCiclos(String id, Usuario usuario) {
        Canteiro canteiro = buscar(id);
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
        Canteiro canteiro = buscar(id);
        authorizationService.exigirLeitura(canteiro, usuario);
        return fichaAtual(canteiro, usuario);
    }

    @Transactional(readOnly = true)
    public List<HistoricoFichaCampoDTO> buscarHistorico(String id, Usuario usuario) {
        Canteiro canteiro = buscar(id);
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
        responsavelRepository.deleteByCanteiroId(id);
        // Garante que os vínculos antigos sejam removidos antes de inserir
        // novamente os responsáveis, respeitando a restrição única do banco.
        responsavelRepository.flush();
        for (short ordem = 1; ordem <= alunos.size(); ordem++) {
            responsavelRepository.save(new CanteiroResponsavel(canteiro, alunos.get(ordem - 1), ordem));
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
