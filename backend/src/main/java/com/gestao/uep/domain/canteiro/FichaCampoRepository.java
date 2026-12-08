package com.gestao.uep.domain.canteiro;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import jakarta.persistence.LockModeType;

import java.util.Optional;
import java.util.Collection;
import java.util.List;
import java.util.UUID;

public interface FichaCampoRepository extends JpaRepository<FichaCampo, UUID> {

    Optional<FichaCampo> findByCanteiroId(String canteiroId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select ficha from FichaCampo ficha where ficha.canteiro.id = :canteiroId")
    Optional<FichaCampo> findByCanteiroIdForUpdate(@Param("canteiroId") String canteiroId);

    List<FichaCampo> findAllByCanteiroIdIn(Collection<String> canteiroIds);
}
