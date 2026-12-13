package com.gestao.uep.domain.canteiro;

import jakarta.persistence.LockModeType;
import jakarta.persistence.QueryHint;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.jpa.repository.QueryHints;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface CanteiroRepository extends JpaRepository<Canteiro, String> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @QueryHints(@QueryHint(name = "jakarta.persistence.lock.timeout", value = "5000"))
    @Query("select canteiro from Canteiro canteiro where canteiro.id = :id")
    Optional<Canteiro> findByIdForUpdate(@Param("id") String id);

    List<Canteiro> findAllByOrderByCodigoAsc();

    List<Canteiro> findAllByUepOrderByCodigoAsc(String uep);

    List<Canteiro> findAllByUepAndAtivoTrueOrderByCodigoAsc(String uep);

    Optional<Canteiro> findByIdAndAtivoTrue(String id);

    boolean existsByUepAndCodigoIgnoreCaseAndAtivoTrue(String uep, String codigo);

    boolean existsByUepAndCodigoIgnoreCaseAndAtivoTrueAndIdNot(String uep, String codigo, String id);
}
