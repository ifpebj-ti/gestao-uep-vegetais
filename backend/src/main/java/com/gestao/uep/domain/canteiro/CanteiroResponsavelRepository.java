package com.gestao.uep.domain.canteiro;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.UUID;

public interface CanteiroResponsavelRepository extends JpaRepository<CanteiroResponsavel, UUID> {

    List<CanteiroResponsavel> findByCanteiroIdOrderByOrdem(String canteiroId);

    boolean existsByCanteiroIdAndUsuarioId(String canteiroId, UUID usuarioId);

    @Query("select case when count(cr) > 0 then true else false end from CanteiroResponsavel cr "
            + "where cr.canteiro.id = :canteiroId and cr.usuario.id = :usuarioId and cr.canteiro.ativo = true")
    boolean existsByCanteiroIdAndUsuarioIdAndCanteiroAtivoTrue(
            @Param("canteiroId") String canteiroId,
            @Param("usuarioId") UUID usuarioId
    );

    @Query("select case when count(cr) > 0 then true else false end from CanteiroResponsavel cr "
            + "where cr.canteiro.id = :canteiroId and cr.usuario.id = :usuarioId "
            + "and cr.canteiro.ativo = true and cr.canteiro.uep = :uep")
    boolean existsByCanteiroIdAndUsuarioIdAndCanteiroAtivoTrueAndUep(
            @Param("canteiroId") String canteiroId,
            @Param("usuarioId") UUID usuarioId,
            @Param("uep") String uep
    );

    @Query("select case when count(cr) > 0 then true else false end from CanteiroResponsavel cr "
            + "where cr.usuario.id = :usuarioId and cr.canteiro.ativo = true")
    boolean existsByUsuarioId(@Param("usuarioId") UUID usuarioId);

    @Query("select case when count(cr) > 0 then true else false end from CanteiroResponsavel cr "
            + "where cr.usuario.id = :usuarioId and cr.canteiro.uep = :uep and cr.canteiro.ativo = true")
    boolean existsByUsuarioIdAndUep(@Param("usuarioId") UUID usuarioId, @Param("uep") String uep);

    @Query("select case when count(cr) > 0 then true else false end from CanteiroResponsavel cr "
            + "where cr.usuario.id = :usuarioId and cr.canteiro.uep <> :uep and cr.canteiro.ativo = true")
    boolean existsByUsuarioIdAndUepNot(@Param("usuarioId") UUID usuarioId, @Param("uep") String uep);

    void deleteByCanteiroId(String canteiroId);

    @Query("select cr.canteiro.id from CanteiroResponsavel cr "
            + "where cr.usuario.id = :usuarioId and cr.canteiro.ativo = true order by cr.canteiro.codigo")
    List<String> findCanteiroIdsByUsuarioId(@Param("usuarioId") UUID usuarioId);

    @Query("select distinct cr.canteiro.uep from CanteiroResponsavel cr "
            + "where cr.usuario.id = :usuarioId and cr.canteiro.ativo = true")
    List<String> findUepsByUsuarioId(@Param("usuarioId") UUID usuarioId);

    @Query("select cr from CanteiroResponsavel cr join fetch cr.usuario join fetch cr.canteiro "
            + "where cr.canteiro.id in :canteiroIds order by cr.canteiro.codigo, cr.ordem")
    List<CanteiroResponsavel> findAllByCanteiroIdsWithUsuarios(@Param("canteiroIds") List<String> canteiroIds);
}
