package com.gestao.uep.domain.canteiro;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface CanteiroRepository extends JpaRepository<Canteiro, String> {

    List<Canteiro> findAllByOrderByCodigoAsc();

    List<Canteiro> findAllByUepOrderByCodigoAsc(String uep);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from Canteiro c where c.id = :id")
    java.util.Optional<Canteiro> findByIdForUpdate(@Param("id") String id);
}
