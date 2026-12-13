package com.gestao.uep.services;

import com.gestao.uep.domain.turma.Turma;
import com.gestao.uep.domain.turma.TurmaRepository;
import com.gestao.uep.domain.turma.dto.CriarTurmaDTO;
import com.gestao.uep.domain.turma.dto.EntrarTurmaDTO;
import com.gestao.uep.domain.turma.dto.TurmaDTO;
import com.gestao.uep.domain.usuario.Usuario;
import com.gestao.uep.domain.usuario.UsuarioRepository;
import com.gestao.uep.domain.usuario.UsuarioRole;
import com.gestao.uep.domain.usuario.Uep;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;

@Service
public class TurmaService {
    private static final String ALFABETO_CODIGO = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
    private static final SecureRandom RANDOM = new SecureRandom();

    private final TurmaRepository turmaRepository;
    private final UsuarioRepository usuarioRepository;
    private final AlunoUepVinculoService alunoUepVinculoService;
    private final AuditoriaService auditoria;

    public TurmaService(TurmaRepository turmaRepository, UsuarioRepository usuarioRepository) {
        this(turmaRepository, usuarioRepository, null, null);
    }

    public TurmaService(TurmaRepository turmaRepository, UsuarioRepository usuarioRepository,
                        AlunoUepVinculoService alunoUepVinculoService) {
        this(turmaRepository, usuarioRepository, alunoUepVinculoService, null);
    }

    public TurmaService(TurmaRepository turmaRepository, UsuarioRepository usuarioRepository,
                        AuditoriaService auditoria) {
        this(turmaRepository, usuarioRepository, null, auditoria);
    }

    @Autowired
    public TurmaService(
            TurmaRepository turmaRepository,
            UsuarioRepository usuarioRepository,
            AlunoUepVinculoService alunoUepVinculoService,
            AuditoriaService auditoria
    ) {
        this.turmaRepository = turmaRepository;
        this.usuarioRepository = usuarioRepository;
        this.alunoUepVinculoService = alunoUepVinculoService;
        this.auditoria = auditoria;
    }

    @Transactional
    public TurmaDTO criar(Usuario professor, CriarTurmaDTO dados) {
        exigirProfessor(professor);
        Turma turma = new Turma();
        turma.setCodigo(gerarCodigo());
        turma.setNome(dados.nome().trim());
        turma.setProfessor(professor);
        turma.setUep(professor.getUep());
        turma.setAnoSemestre(dados.anoSemestre().trim());
        Turma salva = turmaRepository.save(turma);
        auditoria.registrar(professor, "turma.criada", "turma", salva.getId().toString(), null, Map.of(
                "professorId", professor.getId(),
                "uep", salva.getUep(),
                "anoSemestre", salva.getAnoSemestre()
        ), "SUCESSO");
        return TurmaDTO.from(salva);
    }

    @Transactional(readOnly = true)
    public List<TurmaDTO> listar(Usuario usuario) {
        if (usuario == null) throw new AccessDeniedException("Usuário não autenticado");
        List<Turma> turmas;
        if (usuario.getRole() == UsuarioRole.PROFESSOR) {
            turmas = Uep.valida(usuario.getUep())
                    ? turmaRepository.findAllByProfessorIdAndUepOrderByCriadaEmDesc(usuario.getId(), usuario.getUep())
                    : List.of();
        } else if (usuario.getRole() == UsuarioRole.ALUNO) {
            turmas = turmaRepository.findAllByAlunos_IdOrderByCriadaEmDesc(usuario.getId());
        } else {
            throw new AccessDeniedException("Acesso restrito a professores e alunos");
        }
        return turmas.stream().map(TurmaDTO::from).toList();
    }

    @Transactional
    public TurmaDTO entrar(Usuario alunoAutenticado, EntrarTurmaDTO dados) {
        if (alunoAutenticado == null || alunoAutenticado.getRole() != UsuarioRole.ALUNO) {
            throw new AccessDeniedException("Somente alunos podem entrar em uma turma");
        }
        Usuario aluno = usuarioRepository.findByIdForUpdate(alunoAutenticado.getId());
        if (aluno == null || !aluno.isEnabled()) {
            throw new AccessDeniedException("Conta de aluno indisponível");
        }
        String codigo = dados.codigo().trim().toUpperCase(Locale.ROOT);
        Turma turma = turmaRepository.findByCodigoForUpdate(codigo)
                .orElseThrow(() -> new RecursoNaoEncontradoException("Turma"));
        if (!Uep.valida(turma.getUep())) {
            throw new IllegalStateException("Turma com UEP inválida");
        }
        String uepAnterior = aluno.getUep();
        if (alunoUepVinculoService != null
                && !alunoUepVinculoService.possuiVinculoCompativelComUep(aluno.getId(), turma.getUep())) {
            throw new AccessDeniedException("Aluno ja possui vinculo ativo em outra UEP");
        }
        aluno.alterarUep(turma.getUep());
        boolean novoVinculo = turma.getAlunos().add(aluno);
        usuarioRepository.save(aluno);
        Turma salva = turmaRepository.save(turma);
        if (novoVinculo || !Objects.equals(uepAnterior, aluno.getUep())) {
            auditoria.registrar(alunoAutenticado, "turma.aluno.vinculado", "turma", salva.getId().toString(),
                    estadoVinculo(salva, aluno.getId(), uepAnterior, !novoVinculo),
                    estadoVinculo(salva, aluno.getId(), aluno.getUep(), true), "SUCESSO");
        }
        return TurmaDTO.from(salva);
    }

    private Map<String, Object> estadoVinculo(Turma turma, UUID alunoId, String alunoUep, boolean vinculado) {
        Map<String, Object> estado = new LinkedHashMap<>();
        estado.put("alunoId", alunoId);
        estado.put("uep", turma.getUep());
        estado.put("anoSemestre", turma.getAnoSemestre());
        estado.put("alunoUep", alunoUep);
        estado.put("vinculado", vinculado);
        return estado;
    }

    private void exigirProfessor(Usuario usuario) {
        if (usuario == null || usuario.getRole() != UsuarioRole.PROFESSOR || !Uep.valida(usuario.getUep())) {
            throw new AccessDeniedException("Somente professor com UEP válida pode criar turma");
        }
    }

    private String gerarCodigo() {
        for (int tentativa = 0; tentativa < 20; tentativa++) {
            StringBuilder codigo = new StringBuilder(8);
            for (int i = 0; i < 8; i++) {
                codigo.append(ALFABETO_CODIGO.charAt(RANDOM.nextInt(ALFABETO_CODIGO.length())));
            }
            if (!turmaRepository.existsByCodigo(codigo.toString())) return codigo.toString();
        }
        throw new IllegalStateException("Não foi possível gerar um código único de turma");
    }
}
