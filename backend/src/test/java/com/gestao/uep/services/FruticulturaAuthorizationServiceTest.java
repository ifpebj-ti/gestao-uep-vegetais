package com.gestao.uep.services;

import com.gestao.uep.domain.fruticultura.QuadraPomar;
import com.gestao.uep.domain.fruticultura.QuadraPomarResponsavelRepository;
import com.gestao.uep.domain.fruticultura.TipoFruteira;
import com.gestao.uep.domain.fruticultura.TipoQuadraPomar;
import com.gestao.uep.domain.usuario.Usuario;
import com.gestao.uep.domain.usuario.UsuarioRole;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.security.access.AccessDeniedException;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class FruticulturaAuthorizationServiceTest {

    @Mock
    private QuadraPomarResponsavelRepository responsavelRepository;

    private FruticulturaAuthorizationService service;
    private QuadraPomar quadra;

    @BeforeEach
    void setUp() {
        service = new FruticulturaAuthorizationService(responsavelRepository);
        quadra = new QuadraPomar(
                "banana", "BA", "Banana", TipoQuadraPomar.FRUTEIRA, TipoFruteira.BANANA,
                List.of("Banana"), 1, 1, 4, 2,
                BigDecimal.ONE, BigDecimal.ONE, BigDecimal.ONE, BigDecimal.ONE, BigDecimal.ZERO
        );
    }

    @Test
    void permiteProfessorDaFruticultura() {
        Usuario professor = new Usuario("Prof", "prof@ifpe.edu.br", "hash", UsuarioRole.PROFESSOR);
        professor.alterarUep("fruticultura");

        assertThat(service.podeLer(quadra, professor)).isTrue();
        assertThat(service.podeEditar(quadra, professor)).isTrue();
    }

    @Test
    void bloqueiaProfessorDeOutraUep() {
        Usuario professor = new Usuario("Prof", "prof@ifpe.edu.br", "hash", UsuarioRole.PROFESSOR);

        assertThat(service.podeLer(quadra, professor)).isFalse();
        assertThatThrownBy(() -> service.exigirLeitura(quadra, professor))
                .isInstanceOf(AccessDeniedException.class);
    }

    @Test
    void permiteAlunoSomenteComVinculoPersistido() {
        Usuario aluno = new Usuario(
                UUID.fromString("00000000-0000-0000-0000-000000000701"),
                "Aluno", "aluno@ifpe.edu.br", "hash", null, UsuarioRole.ALUNO, true
        );
        aluno.alterarUep("fruticultura");
        when(responsavelRepository.existsByQuadraIdAndUsuarioId(quadra.getId(), aluno.getId())).thenReturn(true);

        assertThat(service.podeLer(quadra, aluno)).isTrue();
    }

    @Test
    void adminTemAcessoTransversal() {
        Usuario admin = new Usuario("Admin", "admin@ifpe.edu.br", "hash", UsuarioRole.ADMIN);

        assertThat(service.podeLer(quadra, admin)).isTrue();
        assertThat(service.podeEditar(quadra, admin)).isTrue();
    }
}
