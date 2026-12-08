package com.gestao.uep.infra.security;

import java.util.concurrent.atomic.AtomicBoolean;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class ProductionSecretsValidatorTest {

    @Test
    void perfilProdValidaSegredosAntesDeInstanciarBeansDaAplicacao() {
        var beanCriado = new AtomicBoolean(false);
        new ApplicationContextRunner()
                .withUserConfiguration(ProductionSecretsValidationConfiguration.class)
                .withPropertyValues(
                        "spring.profiles.active=prod",
                        "api.security.token.secret=curto",
                        "spring.datasource.password=5d8a1f3e9c4b7a20f6e1d3c8")
                .withBean("databaseMarker", Object.class, () -> {
                    beanCriado.set(true);
                    return new Object();
                })
                .run(context -> {
                    assertThat(context).hasFailed();
                    assertThat(context.getStartupFailure()).hasMessage(
                            "JWT_SECRET deve ter pelo menos 32 bytes e nao pode ser um valor de exemplo");
                    assertThat(beanCriado).isFalse();
                });
    }

    @Test
    void perfilProdAceitaSegredosValidosNoContexto() {
        new ApplicationContextRunner()
                .withUserConfiguration(ProductionSecretsValidationConfiguration.class)
                .withPropertyValues(
                        "spring.profiles.active=prod",
                        "api.security.token.secret=a3e15c7f09b2486ad4e61c02f8b73a5c6d0e91f4b2a87c35e60d1f9a4b7c2e58",
                        "spring.datasource.password=5d8a1f3e9c4b7a20f6e1d3c8")
                .run(context -> assertThat(context).hasNotFailed());
    }

    @Test
    void aceitaSegredoComPeloMenos256BitsEAparenciaNaoExemplar() {
        assertThatCode(() -> ProductionSecretsValidator.validarJwtSecret(
                "a3e15c7f09b2486ad4e61c02f8b73a5c6d0e91f4b2a87c35e60d1f9a4b7c2e58"))
                .doesNotThrowAnyException();
        assertThatCode(() -> ProductionSecretsValidator.validarDatabasePassword(
                "5d8a1f3e9c4b7a20f6e1d3c8"))
                .doesNotThrowAnyException();
    }

    @Test
    void rejeitaSegredoJwtAusenteCurtoDeExemploOuDeBaixaDiversidadeSemRevelarValor() {
        for (String secret : new String[]{null, "curto", "SUA_CHAVE_JWT_SECRETA_AQUI", "a".repeat(64)}) {
            assertThatThrownBy(() -> ProductionSecretsValidator.validarJwtSecret(secret))
                    .isInstanceOf(IllegalStateException.class)
                    .hasMessage("JWT_SECRET deve ter pelo menos 32 bytes e nao pode ser um valor de exemplo");
        }
    }

    @Test
    void rejeitaSenhaDoBancoAusenteCurtaDeExemploOuPadrao() {
        for (String secret : new String[]{null, "curto", "SUA_SENHA_SEGURA_AQUI", "postgres"}) {
            assertThatThrownBy(() -> ProductionSecretsValidator.validarDatabasePassword(secret))
                    .isInstanceOf(IllegalStateException.class)
                    .hasMessage("DB_PASS deve ter pelo menos 24 bytes e nao pode ser um valor de exemplo");
        }
    }
}
