package com.gestao.uep.domain.fruticultura;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.UUID;

public interface QuadraPomarResponsavelRepository extends JpaRepository<QuadraPomarResponsavel, UUID> {

    List<QuadraPomarResponsavel> findAllByQuadraIdOrderByUsuarioNome(String quadraId);

    @Query("select r from QuadraPomarResponsavel r join fetch r.usuario "
            + "where r.quadra.id = :quadraId order by r.usuario.nome asc")
    List<QuadraPomarResponsavel> findAllByQuadraIdWithUsuarioOrderByUsuarioNome(@Param("quadraId") String quadraId);

    @Query("select r from QuadraPomarResponsavel r join fetch r.usuario join fetch r.quadra "
            + "where r.quadra.id in :quadraIds order by r.quadra.id asc, r.usuario.nome asc")
    List<QuadraPomarResponsavel> findAllByQuadraIdsWithUsuarios(@Param("quadraIds") List<String> quadraIds);

    boolean existsByQuadraIdAndUsuarioId(String quadraId, UUID usuarioId);

    @Query("select case when count(r) > 0 then true else false end from QuadraPomarResponsavel r "
            + "where r.quadra.id = :quadraId and r.usuario.id = :usuarioId and r.quadra.ativo = true")
    boolean existsByQuadraIdAndUsuarioIdAndQuadraAtivoTrue(
            @Param("quadraId") String quadraId,
            @Param("usuarioId") UUID usuarioId
    );

    @Query("select case when count(r) > 0 then true else false end from QuadraPomarResponsavel r "
            + "where r.usuario.id = :usuarioId and r.quadra.ativo = true")
    boolean existsByUsuarioIdAndQuadraAtivoTrue(@Param("usuarioId") UUID usuarioId);

    List<QuadraPomarResponsavel> deleteAllByQuadraId(String quadraId);

    @Query("select r.quadra.id from QuadraPomarResponsavel r "
            + "where r.usuario.id = :usuarioId and r.quadra.ativo = true")
    List<String> findQuadraIdsByUsuarioId(@Param("usuarioId") UUID usuarioId);
}
