package com.gestao.uep.domain.canteiro;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface CanteiroRepository extends JpaRepository<Canteiro, String> {

    List<Canteiro> findAllByOrderByCodigoAsc();

    List<Canteiro> findAllByUepOrderByCodigoAsc(String uep);

    List<Canteiro> findAllByUepAndAtivoTrueOrderByCodigoAsc(String uep);

    Optional<Canteiro> findByIdAndAtivoTrue(String id);

    boolean existsByUepAndCodigoIgnoreCaseAndAtivoTrue(String uep, String codigo);

    boolean existsByUepAndCodigoIgnoreCaseAndAtivoTrueAndIdNot(String uep, String codigo, String id);
}
