package com.gestao.uep.infra.security;

import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import org.springframework.boot.env.YamlPropertySourceLoader;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.web.csrf.DefaultCsrfToken;
import org.springframework.web.cors.CorsConfiguration;

import java.io.IOException;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;

class SecurityConfigurationsTest {

    private final SecurityConfigurations configuration =
            new SecurityConfigurations(mock(SecurityFilter.class));

    @Test
    void corsRestringeOrigensEPermiteCredenciaisParaCsrf() {
        var source = configuration.corsConfigurationSource(
                "https://app.example.edu.br, https://admin.example.edu.br");
        CorsConfiguration cors = source.getCorsConfiguration(
                new MockHttpServletRequest("GET", "/api/usuarios"));

        assertThat(cors).isNotNull();
        assertThat(cors.checkOrigin("https://app.example.edu.br")).isEqualTo("https://app.example.edu.br");
        assertThat(cors.checkOrigin("https://evil.example")).isNull();
        assertThat(cors.getAllowCredentials()).isTrue();
        assertThat(cors.getAllowedMethods()).containsExactly("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS");
        assertThat(cors.getAllowedHeaders())
                .containsExactly("Authorization", "Content-Type", "Accept", "Origin", "X-XSRF-TOKEN",
                        "X-Request-Id");
        assertThat(cors.getExposedHeaders()).containsExactly("X-Request-Id");
        assertThat(cors.getMaxAge()).isEqualTo(3600L);
    }

    @Test
    void corsRejeitaOrigemCuringa() {
        assertThatThrownBy(() -> configuration.corsConfigurationSource("*"))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("wildcard");
    }

    @Test
    void profileProdValidaSchemaExigeSegredosEInterpretaHeadersDoProxy() throws IOException {
        var propertySource = new YamlPropertySourceLoader().load(
                "application-prod", new ClassPathResource("application-prod.yml")).getFirst();

        assertThat(propertySource.getProperty("spring.jpa.hibernate.ddl-auto")).isEqualTo("validate");
        assertThat(propertySource.getProperty("spring.flyway.clean-disabled")).isEqualTo(true);
        assertThat(propertySource.getProperty("server.forward-headers-strategy")).isEqualTo("framework");
        assertThat(propertySource.getProperty("app.security.csrf-cookie-secure")).isEqualTo(true);
        assertThat(propertySource.getProperty("spring.datasource.password")).isEqualTo("${DB_PASS}");
        assertThat(propertySource.getProperty("api.security.token.secret")).isEqualTo("${JWT_SECRET}");
    }

    @Test
    void cookieCsrfUsaSecureApenasQuandoProfileSolicita() {
        var request = new MockHttpServletRequest();
        var secureResponse = new MockHttpServletResponse();
        SecurityConfigurations.csrfTokenRepository(true).saveToken(
                new DefaultCsrfToken("X-XSRF-TOKEN", "XSRF-TOKEN", "csrf-value"), request, secureResponse);
        var developmentResponse = new MockHttpServletResponse();
        SecurityConfigurations.csrfTokenRepository(false).saveToken(
                new DefaultCsrfToken("X-XSRF-TOKEN", "XSRF-TOKEN", "csrf-value"), request, developmentResponse);

        assertThat(secureResponse.getCookie("XSRF-TOKEN")).isNotNull().satisfies(cookie ->
                assertThat(cookie.getSecure()).isTrue());
        assertThat(developmentResponse.getCookie("XSRF-TOKEN")).isNotNull().satisfies(cookie ->
                assertThat(cookie.getSecure()).isFalse());
    }
}
