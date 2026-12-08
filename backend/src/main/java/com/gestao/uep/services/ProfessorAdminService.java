package com.gestao.uep.services;

import com.gestao.uep.domain.usuario.Usuario;
import com.gestao.uep.domain.usuario.UsuarioRepository;
import com.gestao.uep.domain.usuario.UsuarioRole;
import com.gestao.uep.domain.usuario.dto.DadosProfessorDTO;
import com.gestao.uep.domain.usuario.dto.ProfessorAdminDTO;
import com.gestao.uep.services.ConviteProfessorService.EnvioEmail;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.sql.SQLException;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;

@Service
public class ProfessorAdminService {

    private static final String SQLSTATE_UNIQUE_VIOLATION = "23505";

    private final UsuarioRepository usuarios;
    private final ConviteProfessorService convites;
    private final EmailInstitucionalService emailInstitucional;
    private final PasswordEncoder passwordEncoder;
    private final AuditoriaService auditoria;

    public ProfessorAdminService(
            UsuarioRepository usuarios,
            ConviteProfessorService convites,
            EmailInstitucionalService emailInstitucional,
            PasswordEncoder passwordEncoder,
            AuditoriaService auditoria
    ) {
        this.usuarios = usuarios;
        this.convites = convites;
        this.emailInstitucional = emailInstitucional;
        this.passwordEncoder = passwordEncoder;
        this.auditoria = auditoria;
    }

    @Transactional(readOnly = true)
    public List<ProfessorAdminDTO> listar() {
        return usuarios.findAllByRoleOrderByNome(UsuarioRole.PROFESSOR).stream()
                .map(usuario -> paraDto(usuario, convites.convitePendente(usuario)))
                .toList();
    }

    @Transactional
    public ResultadoAlteracao criar(Usuario administrador, DadosProfessorDTO dados) {
        String email = validarEmail(dados.email());
        verificarEmailDisponivel(email);

        Usuario usuario = new Usuario(
                dados.nome(), email, passwordEncoder.encode(UUID.randomUUID().toString()),
                UsuarioRole.PROFESSOR, false
        );
        usuario.alterarUep(dados.uep());
        usuario.desativar();
        salvarComEmail(usuario);

        EnvioEmail envio = convites.enviarConvite(usuario);
        auditar(administrador, usuario, "professor.conta.criada", null, Map.of(
                "uep", usuario.getUep(),
                "ativo", usuario.isAtivo(),
                "verificado", usuario.isEmailVerificado(),
                "convitePendente", true
        ), "SUCESSO");
        auditarConvite(administrador, usuario, "professor.convite.emitido", false);
        return new ResultadoAlteracao(paraDto(usuario, true), envio);
    }

    @Transactional
    public ResultadoAlteracao atualizar(Usuario administrador, UUID id, DadosProfessorDTO dados) {
        Usuario usuario = buscarProfessorComBloqueio(id);
        String email = validarEmail(dados.email());
        boolean convitePendente = convites.convitePendente(usuario);
        boolean identificacaoAlterada = !Objects.equals(usuario.getNome(), dados.nome());
        boolean contatoAlterado = !usuario.getEmail().equals(email);
        Map<String, Object> antes = estadoDoPerfil(usuario, convitePendente);

        usuario.alterarNome(dados.nome());
        String uepAnterior = usuario.getUep();
        usuario.alterarUep(dados.uep());

        EnvioEmail envio = null;
        if (contatoAlterado) {
            verificarEmailDisponivel(email);
            usuario.alterarEmail(email);
            salvarComEmail(usuario);
            if (convitePendente) {
                envio = convites.enviarConvite(usuario);
                auditarConvite(administrador, usuario, "professor.convite.emitido", true);
            } else {
                envio = convites.enviarConfirmacaoDeNovoEmail(usuario);
            }
        }
        if (identificacaoAlterada || contatoAlterado) {
            Map<String, Object> depois = new LinkedHashMap<>(estadoDoPerfil(usuario, convitePendente));
            depois.put("identificacaoAlterada", identificacaoAlterada);
            depois.put("contatoAlterado", contatoAlterado);
            auditar(administrador, usuario, "professor.perfil.atualizado", antes, depois, "SUCESSO");
        }
        auditarUep(administrador, usuario, uepAnterior);
        return new ResultadoAlteracao(paraDto(usuario, convitePendente), envio);
    }

    @Transactional
    public ProfessorAdminDTO alterarUep(Usuario administrador, UUID id, String uep) {
        Usuario usuario = buscarProfessorComBloqueio(id);
        String uepAnterior = usuario.getUep();
        usuario.alterarUep(uep);
        auditarUep(administrador, usuario, uepAnterior);
        return paraDto(usuario, convites.convitePendente(usuario));
    }

    @Transactional
    public ResultadoAlteracao reenviarConvite(Usuario administrador, UUID id) {
        Usuario usuario = buscarProfessorComBloqueio(id);
        if (!convites.convitePendente(usuario)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "O professor não tem convite pendente");
        }

        EnvioEmail envio = convites.enviarConvite(usuario);
        auditarConvite(administrador, usuario, "professor.convite.reenvio.solicitado", true);
        return new ResultadoAlteracao(paraDto(usuario, true), envio);
    }

    @Transactional
    public ProfessorAdminDTO alterarStatus(Usuario administrador, UUID id, boolean ativo) {
        Usuario usuario = buscarProfessorComBloqueio(id);
        if (convites.convitePendente(usuario)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "O professor precisa aceitar o convite primeiro");
        }

        boolean ativoAntes = usuario.isAtivo();
        if (ativo) {
            usuario.ativar();
        } else {
            usuario.desativar();
        }
        if (ativoAntes != usuario.isAtivo()) {
            auditar(administrador, usuario, "professor.status.alterado",
                    Map.of("ativo", ativoAntes), Map.of("ativo", usuario.isAtivo()), "SUCESSO");
        }
        return paraDto(usuario, false);
    }

    private void auditarUep(Usuario administrador, Usuario usuario, String uepAnterior) {
        if (!Objects.equals(uepAnterior, usuario.getUep())) {
            auditar(administrador, usuario, "professor.uep.alterada",
                    Collections.singletonMap("uep", uepAnterior),
                    Map.of("uep", usuario.getUep()), "SUCESSO");
        }
    }

    private void auditarConvite(Usuario administrador, Usuario usuario, String acao, boolean pendenteAntes) {
        auditar(administrador, usuario, acao,
                Map.of("convitePendente", pendenteAntes), Map.of("convitePendente", true), "SOLICITADO");
    }

    private void auditar(Usuario administrador, Usuario usuario, String acao,
                         Map<String, Object> antes, Map<String, Object> depois, String resultado) {
        auditoria.registrar(administrador, acao, "professor", usuario.getId().toString(), antes, depois, resultado);
    }

    private static Map<String, Object> estadoDoPerfil(Usuario usuario, boolean convitePendente) {
        return Map.of(
                "verificado", usuario.isEmailVerificado(),
                "reconfirmacaoPendente", usuario.isConfirmacaoNovoEmailPendente(),
                "convitePendente", convitePendente
        );
    }

    private Usuario buscarProfessorComBloqueio(UUID id) {
        Usuario usuario = usuarios.findByIdForUpdate(id);
        if (usuario == null || usuario.getRole() != UsuarioRole.PROFESSOR) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Professor não encontrado");
        }
        return usuario;
    }

    private String validarEmail(String email) {
        String normalizado = emailInstitucional.normalizar(email);
        if (!emailInstitucional.aceitaEmailDocenteAdministrativo(normalizado)) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,
                    "Use um e-mail institucional docente do IFPE");
        }
        return normalizado;
    }

    private void verificarEmailDisponivel(String email) {
        if (usuarios.findByEmail(email) != null) {
            throw emailJaCadastrado();
        }
    }

    private void salvarComEmail(Usuario usuario) {
        try {
            usuarios.saveAndFlush(usuario);
        } catch (DataIntegrityViolationException exception) {
            // A restrição única resolve a corrida entre a consulta e a gravação do e-mail.
            if (exception.getMostSpecificCause() instanceof SQLException sqlException
                    && SQLSTATE_UNIQUE_VIOLATION.equals(sqlException.getSQLState())) {
                throw emailJaCadastrado();
            }
            throw exception;
        }
    }

    private static ResponseStatusException emailJaCadastrado() {
        return new ResponseStatusException(HttpStatus.CONFLICT, "E-mail já cadastrado");
    }

    private static ProfessorAdminDTO paraDto(Usuario usuario, boolean convitePendente) {
        return new ProfessorAdminDTO(
                usuario.getId(), usuario.getNome(), usuario.getEmail(), usuario.getUep(),
                usuario.getCriadoEm(), usuario.isAtivo(), usuario.isEmailVerificado(), convitePendente
        );
    }

    public record ResultadoAlteracao(ProfessorAdminDTO professor, EnvioEmail envio) {
    }
}
