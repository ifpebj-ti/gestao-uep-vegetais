package com.gestao.uep.domain.usuario;

import jakarta.persistence.LockModeType;
import jakarta.persistence.QueryHint;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.jpa.repository.QueryHints;
import org.springframework.data.repository.query.Param;
import java.util.UUID;
import java.util.List;

/**
 * Repositório JPA para a entidade Usuario.
 * Oferece consulta por e-mail para integração com o Spring Security.
 */
public interface UsuarioRepository extends JpaRepository<Usuario, UUID> {

    /**
     * Busca um usuário pelo e-mail para autenticação.
     *
     * @param email e-mail do usuário
     * @return UserDetails correspondente ou null se não encontrado
     */
    Usuario findByEmail(String email);

    boolean existsByRole(UsuarioRole role);

    boolean existsByRoleAndAtivoTrueAndEmailVerificadoTrue(UsuarioRole role);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Usuario findByGoogleSubject(String googleSubject);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select u from Usuario u where u.email = :email")
    Usuario findByEmailForUpdate(@Param("email") String email);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select u from Usuario u where u.id = :id and u.email = :email")
    Usuario findByIdAndEmailForUpdate(@Param("id") UUID id, @Param("email") String email);

    List<Usuario> findAllByRoleOrderByNome(UsuarioRole role);

    @Query("select distinct u from Usuario u "
            + "where u.role = :role and u.ativo = true and u.emailVerificado = true "
            + "and not exists (select cr.id from CanteiroResponsavel cr "
            + "where cr.usuario.id = u.id and cr.canteiro.uep <> :uep) "
            + "and (:uep = 'fruticultura' or not exists ("
            + "select qr.id from QuadraPomarResponsavel qr "
            + "where qr.usuario.id = u.id and qr.quadra.ativo = true)) "
            + "order by u.nome")
    List<Usuario> findAllDisponiveisParaUep(
            @Param("role") UsuarioRole role,
            @Param("uep") String uep
    );

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select u from Usuario u where u.id = :id")
    Usuario findByIdForUpdate(@Param("id") UUID id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @QueryHints(@QueryHint(name = "jakarta.persistence.lock.timeout", value = "5000"))
    @Query("select u from Usuario u where u.id in :ids order by u.id asc")
    List<Usuario> findAllByIdInForUpdate(@Param("ids") List<UUID> ids);
}
