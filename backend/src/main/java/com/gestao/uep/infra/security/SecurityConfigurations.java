package com.gestao.uep.infra.security;

import com.gestao.uep.infra.auditoria.RequestId;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.security.web.csrf.CookieCsrfTokenRepository;
import org.springframework.security.web.csrf.XorCsrfTokenRequestAttributeHandler;
import org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher;
import org.springframework.security.web.util.matcher.AnyRequestMatcher;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.List;

/**
 * Configuração central do Spring Security.
 * Define a política de sessão STATELESS (JWT), rotas públicas,
 * e registra o SecurityFilter customizado.
 */
@Configuration
@EnableWebSecurity
public class SecurityConfigurations {

    private static final String DEFAULT_ALLOWED_ORIGINS = "http://localhost:5173,http://localhost";
    private static final String CSRF_HEADER = "X-XSRF-TOKEN";

    private final SecurityFilter securityFilter;

    @Value("${app.cors.allowed-origins:" + DEFAULT_ALLOWED_ORIGINS + "}")
    private String configuredAllowedOrigins;

    @Value("${app.security.csrf-cookie-secure:false}")
    private boolean csrfCookieSecure;

    public SecurityConfigurations(SecurityFilter securityFilter) {
        this.securityFilter = securityFilter;
    }

    /**
     * Configura a cadeia de filtros de segurança HTTP.
     */
    @Bean
    public SecurityFilterChain securityFilterChain(
            HttpSecurity httpSecurity, ApiSecurityErrorHandler apiErrors
    ) throws Exception {
        var csrfTokens = csrfTokenRepository(csrfCookieSecure);
        var rotasAdministrativas = PathPatternRequestMatcher.withDefaults().matcher("/api/admin/**");
        var rotasCanteiros = PathPatternRequestMatcher.withDefaults().matcher("/api/canteiros/**");
        var rotasOlericultura = PathPatternRequestMatcher.withDefaults().matcher("/api/olericultura/**");
        var rotasFruticultura = PathPatternRequestMatcher.withDefaults().matcher("/api/fruticultura/**");
        var rotaAuthMe = PathPatternRequestMatcher.withDefaults().matcher("/api/auth/me");
        var rotaAuthLogout = PathPatternRequestMatcher.withDefaults().matcher("/api/auth/logout");
        return httpSecurity
                .csrf(csrf -> csrf
                        .csrfTokenRepository(csrfTokens)
                        .csrfTokenRequestHandler(new XorCsrfTokenRequestAttributeHandler()))
                .cors(cors -> cors.configurationSource(corsConfigurationSource(configuredAllowedOrigins)))
                .headers(headers -> headers
                        .contentTypeOptions(contentTypeOptions -> { })
                        .frameOptions(frameOptions -> frameOptions.deny())
                        .httpStrictTransportSecurity(hsts -> hsts
                                .includeSubDomains(true)
                                .preload(false)
                                .maxAgeInSeconds(31536000))
                        .referrerPolicy(referrer -> referrer
                                .policy(org.springframework.security.web.header.writers.ReferrerPolicyHeaderWriter.ReferrerPolicy.STRICT_ORIGIN_WHEN_CROSS_ORIGIN))
                        .contentSecurityPolicy(csp -> csp
                                .policyDirectives("default-src 'none'; frame-ancestors 'none'; base-uri 'none'")))
                .sessionManagement(session -> session
                        .sessionCreationPolicy(SessionCreationPolicy.STATELESS)
                )
                .exceptionHandling(exceptions -> exceptions
                        .defaultAuthenticationEntryPointFor(apiErrors, rotasAdministrativas)
                        .defaultAuthenticationEntryPointFor(apiErrors, rotasCanteiros)
                        .defaultAuthenticationEntryPointFor(apiErrors, rotasOlericultura)
                        .defaultAuthenticationEntryPointFor(apiErrors, rotasFruticultura)
                        .defaultAuthenticationEntryPointFor(apiErrors, rotaAuthMe)
                        .defaultAuthenticationEntryPointFor(apiErrors, rotaAuthLogout)
                        .defaultAuthenticationEntryPointFor(
                                apiErrors.forbiddenEntryPoint(), AnyRequestMatcher.INSTANCE)
                        .accessDeniedHandler(apiErrors))
                .authorizeHttpRequests(authorize -> authorize
                        // Rotas de sessao que exigem autenticacao
                        .requestMatchers(HttpMethod.GET, "/api/auth/me").authenticated()
                        .requestMatchers(HttpMethod.POST, "/api/auth/logout").authenticated()
                        .requestMatchers(HttpMethod.POST, "/api/auth/troca-senha-inicial").authenticated()
                        .requestMatchers(HttpMethod.GET, "/api/auth/mfa/status").authenticated()
                        .requestMatchers(HttpMethod.POST, "/api/auth/mfa/setup", "/api/auth/mfa/enable",
                                "/api/auth/mfa/disable").authenticated()
                        .requestMatchers(HttpMethod.POST, "/api/auth/mfa/verify-login").permitAll()
                        // Rotas publicas de autenticacao
                        .requestMatchers(HttpMethod.POST, "/api/auth/**").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/auth/csrf", "/api/auth/confirmar-email",
                                "/api/auth/confirmacao", "/api/auth/confirmacao-script").permitAll()
                        // Actuator health check (usado pelo Docker)
                        .requestMatchers(HttpMethod.GET, "/actuator/health").permitAll()
                        // Metricas sao acessiveis somente na rede interna do backend.
                        // O Caddy preserva o prefixo /api, portanto a rota publica continua protegida.
                        .requestMatchers(HttpMethod.GET, "/actuator/prometheus", "/actuator/metrics",
                                "/actuator/metrics/**").permitAll()
                        .requestMatchers(rotasAdministrativas).hasRole("ADMIN")
                        // Todas as demais rotas exigem autenticacao
                        .anyRequest().authenticated()
                )
                .addFilterBefore(securityFilter, UsernamePasswordAuthenticationFilter.class)
                .build();
    }

    static CookieCsrfTokenRepository csrfTokenRepository(boolean secureCookie) {
        var csrfTokens = new CookieCsrfTokenRepository();
        csrfTokens.setHeaderName(CSRF_HEADER);
        csrfTokens.setCookieCustomizer(cookie -> cookie.path("/api").sameSite("Lax").secure(secureCookie));
        return csrfTokens;
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource(
            @Value("${app.cors.allowed-origins:http://localhost:5173,http://localhost}")
            String allowedOrigins
    ) {
        CorsConfiguration configuration = new CorsConfiguration();
        List<String> origins = List.of((allowedOrigins == null ? DEFAULT_ALLOWED_ORIGINS : allowedOrigins).split(","))
                .stream()
                .map(String::trim)
                .filter(origin -> !origin.isBlank())
                .peek(origin -> {
                    if ("*".equals(origin)) {
                        throw new IllegalArgumentException("CORS cannot accept wildcard origin '*'");
                    }
                })
                .toList();
        configuration.setAllowedOrigins(origins);
        configuration.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        configuration.setAllowedHeaders(List.of("Authorization", "Content-Type", "Accept", "Origin", CSRF_HEADER,
                RequestId.HEADER));
        configuration.setExposedHeaders(List.of(RequestId.HEADER));
        configuration.setAllowCredentials(true);
        configuration.setMaxAge(3600L);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", configuration);
        return source;
    }

    /**
     * Expõe o AuthenticationManager como bean para uso no AuthController.
     */
    @Bean
    public AuthenticationManager authenticationManager(
            AuthenticationConfiguration authenticationConfiguration
    ) throws Exception {
        return authenticationConfiguration.getAuthenticationManager();
    }

    /**
     * Bean do BCryptPasswordEncoder para hash de senhas.
     */
    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }
}
