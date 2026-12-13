package com.gestao.uep.domain.usuario;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

public interface MfaLoginChallengeRepository extends JpaRepository<MfaLoginChallenge, UUID> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from MfaLoginChallenge c where c.desafioHash = :hash "
            + "and c.consumidoEm is null and c.expiraEm > :agora")
    Optional<MfaLoginChallenge> findAtivoForUpdate(
            @Param("hash") String hash,
            @Param("agora") Instant agora
    );

    void deleteAllByExpiraEmBeforeOrConsumidoEmBefore(Instant expiraAntes, Instant consumidoAntes);
}
