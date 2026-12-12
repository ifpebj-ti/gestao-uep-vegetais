package com.gestao.uep.services;

import com.gestao.uep.domain.usuario.Usuario;
import com.gestao.uep.domain.usuario.UsuarioRepository;
import com.gestao.uep.domain.usuario.UsuarioRole;
import com.gestao.uep.domain.usuario.dto.DadosProfessorDTO;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.server.ResponseStatusException;

import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ProfessorAdminServiceTest {

    @Mock
    private UsuarioRepository usuarios;

    @Mock
    private ConviteProfessorService convites;

    @Mock
    private PasswordEncoder passwordEncoder;

    @Mock
    private AuditoriaService auditoria;

    private final Usuario administrador = new Usuario(
            UUID.randomUUID(), "Admin", "admin@example.org", "hash-admin", null, UsuarioRole.ADMIN, true);

    private ProfessorAdminService service() {
        return new ProfessorAdminService(usuarios, convites, new EmailInstitucionalService(), passwordEncoder, auditoria);
    }

    @Test
    void listaProfessoresComIndicadorDeConvite() {
        Usuario professor = professor("Ana", "ana@belojardim.ifpe.edu.br");
        when(usuarios.findAllByRoleOrderByNome(UsuarioRole.PROFESSOR)).thenReturn(List.of(professor));
        when(convites.convitePendente(professor)).thenReturn(true);

        var resultado = service().listar();

        assertThat(resultado).hasSize(1);
        assertThat(resultado.getFirst().convitePendente()).isTrue();
        assertThat(resultado.getFirst().email()).isEqualTo(professor.getEmail());
    }

    @Test
    void criaProfessorDesativadoEEmiteConvite() {
        when(passwordEncoder.encode(any())).thenReturn("senha-hash");
        when(usuarios.saveAndFlush(any(Usuario.class))).thenAnswer(invocacao -> {
            Usuario usuario = invocacao.getArgument(0);
            ReflectionTestUtils.setField(usuario, "id", UUID.randomUUID());
            return usuario;
        });

        var resultado = service().criar(administrador, dados("Ana", " ANA@belojardim.ifpe.edu.br ", "fruticultura"));

        ArgumentCaptor<Usuario> captor = ArgumentCaptor.forClass(Usuario.class);
        verify(usuarios).saveAndFlush(captor.capture());
        Usuario salvo = captor.getValue();
        assertThat(salvo.getNome()).isEqualTo("Ana");
        assertThat(salvo.getEmail()).isEqualTo("ana@belojardim.ifpe.edu.br");
        assertThat(salvo.getRole()).isEqualTo(UsuarioRole.PROFESSOR);
        assertThat(salvo.getUep()).isEqualTo("fruticultura");
        assertThat(salvo.isAtivo()).isFalse();
        assertThat(salvo.isEmailVerificado()).isFalse();
        assertThat(resultado.professor().convitePendente()).isTrue();
        verify(convites).enviarConvite(salvo, administrador, false);
        verify(auditoria).registrar(administrador, "professor.conta.criada", "professor", salvo.getId().toString(),
                null, Map.of("ativo", false, "verificado", false, "uep", "fruticultura", "convitePendente", true),
                "SUCESSO");
    }

    @Test
    void rejeitaEmailForaDoDominioInstitucionalDocente() {
        assertThatThrownBy(() -> service().criar(administrador, dados("Ana", "ana@gmail.com", "olericultura")))
                .isInstanceOf(ResponseStatusException.class)
                .extracting(exception -> ((ResponseStatusException) exception).getStatusCode())
                .isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
        verifyNoInteractions(usuarios, convites, passwordEncoder, auditoria);
    }

    @Test
    void rejeitaEmailJaCadastrado() {
        when(usuarios.findByEmail("ana@belojardim.ifpe.edu.br"))
                .thenReturn(professor("Outra Ana", "ana@belojardim.ifpe.edu.br"));

        assertThatThrownBy(() -> service().criar(administrador, dados("Ana", "ana@belojardim.ifpe.edu.br", "olericultura")))
                .isInstanceOf(ResponseStatusException.class)
                .extracting(exception -> ((ResponseStatusException) exception).getStatusCode())
                .isEqualTo(HttpStatus.CONFLICT);
        verifyNoInteractions(auditoria);
    }

    @Test
    void atualizaDadosSemReenviarEmailQuandoEnderecoNaoMuda() {
        Usuario professor = professor("Ana", "ana@belojardim.ifpe.edu.br");
        when(usuarios.findByIdForUpdate(professor.getId())).thenReturn(professor);
        when(convites.convitePendente(professor)).thenReturn(false);

        var resultado = service().atualizar(administrador, professor.getId(), dados("Ana Silva", professor.getEmail(), "fruticultura"));

        assertThat(resultado.envio()).isNull();
        assertThat(resultado.professor().nome()).isEqualTo("Ana Silva");
        assertThat(resultado.professor().uep()).isEqualTo("fruticultura");
        verifyNoInteractions(passwordEncoder);
        verify(auditoria).registrar(administrador, "professor.perfil.atualizado", "professor",
                professor.getId().toString(), Map.of("verificado", true, "reconfirmacaoPendente", false,
                        "convitePendente", false), Map.of("verificado", true, "reconfirmacaoPendente", false,
                        "convitePendente", false, "identificacaoAlterada", true, "contatoAlterado", false), "SUCESSO");
        verify(auditoria).registrar(administrador, "professor.uep.alterada", "professor",
                professor.getId().toString(), Collections.singletonMap("uep", null),
                Map.of("uep", "fruticultura"), "SUCESSO");
    }

    @Test
    void permiteEditarProfessorLegadoSemAlterarEmailDiscente() {
        Usuario professor = professor("Italo", "ifl1@discente.ifpe.edu.br");
        when(usuarios.findByIdForUpdate(professor.getId())).thenReturn(professor);
        when(convites.convitePendente(professor)).thenReturn(false);

        var resultado = service().atualizar(administrador, professor.getId(),
                dados("Italo Silva", professor.getEmail(), "fruticultura"));

        assertThat(resultado.professor().nome()).isEqualTo("Italo Silva");
        assertThat(resultado.professor().email()).isEqualTo("ifl1@discente.ifpe.edu.br");
        assertThat(resultado.envio()).isNull();
    }

    @Test
    void rejeitaTrocaDeEmailLegadoParaDominioDiscente() {
        Usuario professor = professor("Italo", "ifl1@discente.ifpe.edu.br");
        when(usuarios.findByIdForUpdate(professor.getId())).thenReturn(professor);

        assertThatThrownBy(() -> service().atualizar(administrador, professor.getId(),
                dados("Italo", "novo@discente.ifpe.edu.br", "fruticultura")))
                .isInstanceOf(ResponseStatusException.class)
                .extracting(exception -> ((ResponseStatusException) exception).getStatusCode())
                .isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
    }

    @Test
    void trocaEmailDeConvitePendenteEEmiteNovoConvite() {
        Usuario professor = professor("Ana", "ana@belojardim.ifpe.edu.br");
        professor.desativar();
        when(usuarios.findByIdForUpdate(professor.getId())).thenReturn(professor);
        when(convites.convitePendente(professor)).thenReturn(true);
        when(usuarios.findByEmail("ana.silva@belojardim.ifpe.edu.br")).thenReturn(null);

        var resultado = service().atualizar(administrador, professor.getId(), dados("Ana", "ana.silva@belojardim.ifpe.edu.br", "olericultura"));

        assertThat(resultado.professor().email()).isEqualTo("ana.silva@belojardim.ifpe.edu.br");
        assertThat(resultado.professor().convitePendente()).isTrue();
        verify(usuarios).saveAndFlush(professor);
        verify(convites).enviarConvite(professor, administrador, false);
    }

    @Test
    void trocaEmailAtivoEExigeConfirmacaoNoNovoEndereco() {
        Usuario professor = professor("Ana", "ana@belojardim.ifpe.edu.br");
        when(usuarios.findByIdForUpdate(professor.getId())).thenReturn(professor);
        when(convites.convitePendente(professor)).thenReturn(false);
        when(usuarios.findByEmail("ana.silva@belojardim.ifpe.edu.br")).thenReturn(null);
        when(convites.enviarConfirmacaoDeNovoEmail(professor, administrador)).thenAnswer(invocacao -> {
            professor.exigirConfirmacaoDoNovoEmail();
            return null;
        });

        var resultado = service().atualizar(administrador, professor.getId(), dados("Ana", "ana.silva@belojardim.ifpe.edu.br", "olericultura"));

        assertThat(resultado.professor().emailVerificado()).isFalse();
        verify(convites).enviarConfirmacaoDeNovoEmail(professor, administrador);
        verify(auditoria).registrar(administrador, "professor.perfil.atualizado", "professor",
                professor.getId().toString(),
                Map.of("verificado", true, "reconfirmacaoPendente", false, "convitePendente", false),
                Map.of("verificado", false, "reconfirmacaoPendente", true, "convitePendente", false,
                        "identificacaoAlterada", false, "contatoAlterado", true), "SUCESSO");
    }

    @Test
    void alteraUepValidandoProfessor() {
        Usuario professor = professor("Ana", "ana@belojardim.ifpe.edu.br");
        when(usuarios.findByIdForUpdate(professor.getId())).thenReturn(professor);
        when(convites.convitePendente(professor)).thenReturn(false);

        var resultado = service().alterarUep(administrador, professor.getId(), "fruticultura");

        assertThat(resultado.uep()).isEqualTo("fruticultura");
        assertThatThrownBy(() -> service().alterarUep(administrador, professor.getId(), "horta"))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("UEP inválida");
        verify(auditoria).registrar(administrador, "professor.uep.alterada", "professor",
                professor.getId().toString(), Collections.singletonMap("uep", null),
                Map.of("uep", "fruticultura"), "SUCESSO");
        org.mockito.Mockito.verifyNoMoreInteractions(auditoria);
    }

    @Test
    void respondeNotFoundParaContaAusenteOuQueNaoEProfessor() {
        UUID id = UUID.randomUUID();
        when(usuarios.findByIdForUpdate(id)).thenReturn(null);
        assertThatThrownBy(() -> service().alterarStatus(administrador, id, false))
                .isInstanceOf(ResponseStatusException.class)
                .extracting(exception -> ((ResponseStatusException) exception).getStatusCode())
                .isEqualTo(HttpStatus.NOT_FOUND);
        verifyNoInteractions(auditoria);

        Usuario aluno = new Usuario(id, "Aluno", "aluno@discente.ifpe.edu.br", "hash", null, UsuarioRole.ALUNO, true);
        when(usuarios.findByIdForUpdate(id)).thenReturn(aluno);
        assertThatThrownBy(() -> service().alterarStatus(administrador, id, false))
                .isInstanceOf(ResponseStatusException.class)
                .extracting(exception -> ((ResponseStatusException) exception).getStatusCode())
                .isEqualTo(HttpStatus.NOT_FOUND);
    }

    @Test
    void bloqueiaReenvioDeConviteQuandoNaoHaConvitePendente() {
        Usuario professor = professor("Ana", "ana@belojardim.ifpe.edu.br");
        when(usuarios.findByIdForUpdate(professor.getId())).thenReturn(professor);
        when(convites.convitePendente(professor)).thenReturn(false);

        assertThatThrownBy(() -> service().reenviarConvite(administrador, professor.getId()))
                .isInstanceOf(ResponseStatusException.class)
                .extracting(exception -> ((ResponseStatusException) exception).getStatusCode())
                .isEqualTo(HttpStatus.CONFLICT);
        verifyNoInteractions(auditoria);
    }

    @Test
    void auditaReenvioDeConvitePendenteQuandoTokenFoiEmitido() {
        Usuario professor = professor("Ana", "ana@belojardim.ifpe.edu.br");
        when(usuarios.findByIdForUpdate(professor.getId())).thenReturn(professor);
        when(convites.convitePendente(professor)).thenReturn(true);

        assertThat(service().reenviarConvite(administrador, professor.getId()).professor().convitePendente()).isTrue();

        verify(convites).enviarConvite(professor, administrador, true);
    }

    @Test
    void bloqueiaMudancaDeStatusAteAceiteDoConvite() {
        Usuario professor = professor("Ana", "ana@belojardim.ifpe.edu.br");
        when(usuarios.findByIdForUpdate(professor.getId())).thenReturn(professor);
        when(convites.convitePendente(professor)).thenReturn(true);

        assertThatThrownBy(() -> service().alterarStatus(administrador, professor.getId(), false))
                .isInstanceOf(ResponseStatusException.class)
                .extracting(exception -> ((ResponseStatusException) exception).getStatusCode())
                .isEqualTo(HttpStatus.CONFLICT);
        verifyNoInteractions(auditoria);
    }

    @Test
    void desativaEReativaProfessorJaConvidado() {
        Usuario professor = professor("Ana", "ana@belojardim.ifpe.edu.br");
        when(usuarios.findByIdForUpdate(professor.getId())).thenReturn(professor);
        when(convites.convitePendente(professor)).thenReturn(false);

        assertThat(service().alterarStatus(administrador, professor.getId(), false).ativo()).isFalse();
        assertThat(professor.isEnabled()).isFalse();
        assertThat(service().alterarStatus(administrador, professor.getId(), true).ativo()).isTrue();
        assertThat(professor.isEnabled()).isTrue();
        verify(auditoria).registrar(administrador, "professor.status.alterado", "professor",
                professor.getId().toString(), Map.of("ativo", true), Map.of("ativo", false), "SUCESSO");
        verify(auditoria).registrar(administrador, "professor.status.alterado", "professor",
                professor.getId().toString(), Map.of("ativo", false), Map.of("ativo", true), "SUCESSO");
    }

    @Test
    void naoAuditaEdicoesSemMudancaDeDados() {
        Usuario professor = professor("Ana", "ana@belojardim.ifpe.edu.br");
        professor.alterarUep("fruticultura");
        when(usuarios.findByIdForUpdate(professor.getId())).thenReturn(professor);

        service().atualizar(administrador, professor.getId(), dados(professor.getNome(), professor.getEmail(),
                professor.getUep()));
        service().alterarUep(administrador, professor.getId(), professor.getUep());
        service().alterarStatus(administrador, professor.getId(), true);

        verifyNoInteractions(auditoria);
    }

    private static DadosProfessorDTO dados(String nome, String email, String uep) {
        return new DadosProfessorDTO(nome, email, uep);
    }

    private static Usuario professor(String nome, String email) {
        return new Usuario(UUID.randomUUID(), nome, email, "hash", null, UsuarioRole.PROFESSOR, true);
    }
}
