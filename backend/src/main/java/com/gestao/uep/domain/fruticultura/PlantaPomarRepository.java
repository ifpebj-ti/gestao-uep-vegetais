package com.gestao.uep.domain.fruticultura;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface PlantaPomarRepository extends JpaRepository<PlantaPomar, UUID> {

    List<PlantaPomar> findAllByQuadraIdAndEstadoNotOrderByLinhaAscColunaAsc(String quadraId, EstadoPlantaPomar estado);

    @Query("select p from PlantaPomar p where p.quadra.id in :quadraIds and p.estado <> :estado "
            + "order by p.quadra.id asc, p.linha asc, p.coluna asc")
    List<PlantaPomar> findAllByQuadraIdsAndEstadoNot(
            @Param("quadraIds") List<String> quadraIds,
            @Param("estado") EstadoPlantaPomar estado
    );

    @Query("select p from PlantaPomar p join fetch p.quadra where p.id = :id")
    Optional<PlantaPomar> findByIdWithQuadra(@Param("id") UUID id);

    boolean existsByQuadraIdAndCodigoIgnoreCaseAndEstadoNot(
            String quadraId, String codigo, EstadoPlantaPomar estado);

    boolean existsByQuadraIdAndCodigoIgnoreCaseAndEstadoNotAndIdNot(
            String quadraId, String codigo, EstadoPlantaPomar estado, UUID id);

    boolean existsByQuadraIdAndColunaAndLinhaAndEstadoNot(
            String quadraId, Integer coluna, Integer linha, EstadoPlantaPomar estado);

    boolean existsByQuadraIdAndColunaAndLinhaAndEstadoNotAndIdNot(
            String quadraId, Integer coluna, Integer linha, EstadoPlantaPomar estado, UUID id);

    @Query("select case when count(p) > 0 then true else false end from PlantaPomar p "
            + "where p.quadra.id = :quadraId and p.estado <> :estado "
            + "and (p.coluna >= :colunas or p.linha >= :linhas)")
    boolean existsPlantaForaDosLimites(
            @Param("quadraId") String quadraId,
            @Param("estado") EstadoPlantaPomar estado,
            @Param("colunas") int colunas,
            @Param("linhas") int linhas
    );
}
