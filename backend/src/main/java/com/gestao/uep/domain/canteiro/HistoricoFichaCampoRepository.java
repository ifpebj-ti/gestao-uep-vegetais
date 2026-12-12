package com.gestao.uep.domain.canteiro;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Set;
import java.util.UUID;

public interface HistoricoFichaCampoRepository extends JpaRepository<HistoricoFichaCampo, UUID> {

    List<HistoricoFichaCampo> findAllByCanteiroIdOrderByDataHoraDesc(String canteiroId);

    List<HistoricoFichaCampo> findTop100ByCanteiroIdOrderByDataHoraDesc(String canteiroId);

    @Query("""
            select distinct evento.usuario.id
            from HistoricoFichaCampo evento
            join evento.alteracoes alteracao
            where evento.canteiro.id = :canteiroId
              and evento.usuario is not null
              and (
                    evento.cicloProducao = :cicloProducao
                    or (:cicloProducao = 1 and evento.cicloProducao is null)
                  )
              and alteracao.campo not in :camposAvaliacao
            """)
    Set<UUID> findAutoresProducaoByCanteiroIdAndCiclo(
            @Param("canteiroId") String canteiroId,
            @Param("cicloProducao") Integer cicloProducao,
            @Param("camposAvaliacao") Collection<String> camposAvaliacao
    );
}
