package com.gestao.uep.infra.security;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.Http403ForbiddenEntryPoint;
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

    public SecurityConfigurations(SecurityFilter securityFilter) {
        this.securityFilter = securityFilter;
    }

    /**
     * Configura a cadeia de filtros de segurança HTTP.
     */
    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity httpSecurity) throws Exception {
        var csrfTokens = new CookieCsrfTokenRepository();
        csrfTokens.setHeaderName(CSRF_HEADER);
        csrfTokens.setCookieCustomizer(cookie -> cookie.path("/api").sameSite("Lax"));
        var rotasAdministrativas = PathPatternRequestMatcher.withDefaults().matcher("/api/admin/**");
        var rotasFruticultura = PathPatternRequestMatcher.withDefaults().matcher("/api/fruticultura/**");
        var rotasCanteiros = PathPatternRequestMatcher.withDefaults().matcher("/api/canteiros/**");
        var rotasOlericultura = PathPatternRequestMatcher.withDefaults().matcher("/api/olericultura/**");
        var rotasModelosCultivo = PathPatternRequestMatcher.withDefaults().matcher("/api/modelos-cultivo/**");
        var rotaUsuariosAlunos = PathPatternRequestMatcher.withDefaults().matcher("/api/usuarios/alunos");
        var rotaAuthMe = PathPatternRequestMatcher.withDefaults().matcher("/api/auth/me");
        var rotaAuthLogout = PathPatternRequestMatcher.withDefaults().matcher("/api/auth/logout");

        org.springframework.security.web.AuthenticationEntryPoint bearerEntryPoint = (request, response, exception) -> {
            response.setHeader(HttpHeaders.WWW_AUTHENTICATE, "Bearer");
            response.setStatus(HttpStatus.UNAUTHORIZED.value());
        };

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
                        .defaultAuthenticationEntryPointFor(bearerEntryPoint, rotasAdministrativas)
                        .defaultAuthenticationEntryPointFor(bearerEntryPoint, rotasFruticultura)
                        .defaultAuthenticationEntryPointFor(bearerEntryPoint, rotasCanteiros)
                        .defaultAuthenticationEntryPointFor(bearerEntryPoint, rotasOlericultura)
                        .defaultAuthenticationEntryPointFor(bearerEntryPoint, rotasModelosCultivo)
                        .defaultAuthenticationEntryPointFor(bearerEntryPoint, rotaUsuariosAlunos)
                        .defaultAuthenticationEntryPointFor(bearerEntryPoint, rotaAuthMe)
                        .defaultAuthenticationEntryPointFor(bearerEntryPoint, rotaAuthLogout)
                        .defaultAuthenticationEntryPointFor(new Http403ForbiddenEntryPoint(), AnyRequestMatcher.INSTANCE))
                .authorizeHttpRequests(authorize -> authorize
                        // Rotas de sessao que exigem autenticacao
                        .requestMatchers(HttpMethod.GET, "/api/auth/me").authenticated()
                        .requestMatchers(HttpMethod.POST, "/api/auth/logout").authenticated()
                        // Rotas publicas de autenticacao
                        .requestMatchers(HttpMethod.POST, "/api/auth/**").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/auth/csrf", "/api/auth/confirmar-email").permitAll()
                        // Actuator health check (usado pelo Docker)
                        .requestMatchers(HttpMethod.GET, "/actuator/health").permitAll()
                        .requestMatchers(rotasAdministrativas).hasRole("ADMIN")
                        // Todas as demais rotas exigem autenticacao
                        .anyRequest().authenticated()
                )
                .addFilterBefore(securityFilter, UsernamePasswordAuthenticationFilter.class)
                .build();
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
        configuration.setAllowedHeaders(List.of("Authorization", "Content-Type", "Accept", "Origin", CSRF_HEADER));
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
