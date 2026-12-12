package com.gestao.uep;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.scheduling.annotation.EnableScheduling;

import java.time.Clock;
import java.time.ZoneId;

@SpringBootApplication
@EnableScheduling
public class GestaoUepApplication {

    public static final ZoneId ZONA_PADRAO = ZoneId.of("America/Recife");

    public static void main(String[] args) {
        SpringApplication.run(GestaoUepApplication.class, args);
    }

    @Bean
    @Primary
    public Clock appClock() {
        return Clock.system(ZONA_PADRAO);
    }
}
