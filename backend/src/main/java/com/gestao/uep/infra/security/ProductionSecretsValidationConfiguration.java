package com.gestao.uep.infra.security;

import org.springframework.beans.factory.config.BeanFactoryPostProcessor;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.core.env.Environment;

/** Validates production secrets before Spring creates datasource and Flyway beans. */
@Configuration(proxyBeanMethods = false)
@Profile("prod")
public class ProductionSecretsValidationConfiguration {

    @Bean
    static BeanFactoryPostProcessor validateProductionSecrets(Environment environment) {
        return beanFactory -> {
            ProductionSecretsValidator.validarJwtSecret(
                    environment.getRequiredProperty("api.security.token.secret"));
            ProductionSecretsValidator.validarDatabasePassword(
                    environment.getRequiredProperty("spring.datasource.password"));
        };
    }
}
