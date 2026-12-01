package com.gestao.uep.domain.fruticultura;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.UUID;

public interface QuadraPomarResponsavelRepository extends JpaRepository<QuadraPomarResponsavel, UUID> {

    List<QuadraPomarResponsavel> findAllByQuadraIdOrderByUsuarioNome(String quadraId);

    boolean existsByQuadraIdAndUsuarioId(String quadraId, UUID usuarioId);

    void deleteAllByQuadraId(String quadraId);

    @Query("select r.quadra.id from QuadraPomarResponsavel r where r.usuario.id = :usuarioId")
    List<String> findQuadraIdsByUsuarioId(@Param("usuarioId") UUID usuarioId);
}
