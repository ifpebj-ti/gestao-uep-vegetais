package com.gestao.uep.domain.fruticultura;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface QuadraPomarRepository extends JpaRepository<QuadraPomar, String> {

    List<QuadraPomar> findAllByAtivoTrueOrderByCodigoAsc();

    boolean existsByCodigoIgnoreCase(String codigo);
}
