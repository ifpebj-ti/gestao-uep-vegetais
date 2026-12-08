package com.gestao.uep.infra.auditoria;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;

import java.time.Clock;

@Configuration(proxyBeanMethods = false)
@EnableScheduling
public class AuditoriaConfiguration {

    @Bean
    Clock auditoriaClock() {
        return Clock.systemUTC();
    }
}
