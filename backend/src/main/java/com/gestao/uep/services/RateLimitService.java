package com.gestao.uep.services;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.scheduling.annotation.Scheduled;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.net.InetAddress;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.time.Duration;
import java.time.Instant;
import java.util.HexFormat;
import java.util.List;

@Service
public class RateLimitService {

    private static final String UPSERT_AND_READ = """
            INSERT INTO auth_rate_limit_buckets
                (bucket_key, window_started_at, request_count, failed_attempts, locked_until, updated_at)
            VALUES (?, CURRENT_TIMESTAMP, 1, 0, NULL, CURRENT_TIMESTAMP)
            ON CONFLICT (bucket_key) DO UPDATE SET
                window_started_at = CASE
                    WHEN auth_rate_limit_buckets.window_started_at <= CURRENT_TIMESTAMP - (? * INTERVAL '1 second')
                    THEN CURRENT_TIMESTAMP ELSE auth_rate_limit_buckets.window_started_at END,
                request_count = CASE
                    WHEN auth_rate_limit_buckets.window_started_at <= CURRENT_TIMESTAMP - (? * INTERVAL '1 second')
                    THEN 1 ELSE LEAST(auth_rate_limit_buckets.request_count + 1, ?) END,
                failed_attempts = CASE
                    WHEN auth_rate_limit_buckets.window_started_at <= CURRENT_TIMESTAMP - (? * INTERVAL '1 second')
                    THEN 0 ELSE auth_rate_limit_buckets.failed_attempts END,
                locked_until = CASE
                    WHEN auth_rate_limit_buckets.locked_until <= CURRENT_TIMESTAMP THEN NULL
                    ELSE auth_rate_limit_buckets.locked_until END,
                updated_at = CURRENT_TIMESTAMP
            RETURNING window_started_at, request_count, locked_until
            """;

    private static final String RECORD_LOGIN_FAILURE = """
            INSERT INTO auth_rate_limit_buckets
                (bucket_key, window_started_at, request_count, failed_attempts, locked_until, updated_at)
            VALUES (?, CURRENT_TIMESTAMP, 0, 1, NULL, CURRENT_TIMESTAMP)
            ON CONFLICT (bucket_key) DO UPDATE SET
                failed_attempts = CASE
                    WHEN auth_rate_limit_buckets.window_started_at <= CURRENT_TIMESTAMP - (? * INTERVAL '1 second')
                    THEN 1 ELSE auth_rate_limit_buckets.failed_attempts + 1 END,
                locked_until = CASE
                    WHEN (CASE
                        WHEN auth_rate_limit_buckets.window_started_at <= CURRENT_TIMESTAMP - (? * INTERVAL '1 second')
                        THEN 1 ELSE auth_rate_limit_buckets.failed_attempts + 1 END) >= 5
                    THEN GREATEST(
                        COALESCE(auth_rate_limit_buckets.locked_until, CURRENT_TIMESTAMP),
                        CURRENT_TIMESTAMP + make_interval(secs => LEAST(900.0, 60.0 * power(2.0,
                            GREATEST((CASE
                                WHEN auth_rate_limit_buckets.window_started_at <= CURRENT_TIMESTAMP - (? * INTERVAL '1 second')
                                THEN 1 ELSE auth_rate_limit_buckets.failed_attempts + 1 END) - 5, 0)))::double precision)
                    )
                    WHEN auth_rate_limit_buckets.locked_until <= CURRENT_TIMESTAMP THEN NULL
                    ELSE auth_rate_limit_buckets.locked_until END,
                window_started_at = CASE
                    WHEN auth_rate_limit_buckets.window_started_at <= CURRENT_TIMESTAMP - (? * INTERVAL '1 second')
                    THEN CURRENT_TIMESTAMP ELSE auth_rate_limit_buckets.window_started_at END,
                updated_at = CURRENT_TIMESTAMP
            RETURNING failed_attempts, locked_until
            """;

    private static final Duration LOGIN_FAILURE_WINDOW = Duration.ofMinutes(15);
    private static final String LOGIN_IDENTITY_SCOPE = "auth-login:identity";

    private final JdbcTemplate jdbc;
    private final byte[] hmacKey;
    private final List<Cidr> trustedProxies;

    public RateLimitService(
            JdbcTemplate jdbc,
            @Value("${api.security.token.secret}") String hmacSecret,
            @Value("${app.rate-limit.trusted-proxy-cidrs:10.0.0.0/8,172.16.0.0/12,192.168.0.0/16,127.0.0.0/8,::1/128,fd00::/8}") String trustedProxyCidrs
    ) {
        this.jdbc = jdbc;
        this.hmacKey = hmacSecret.getBytes(StandardCharsets.UTF_8);
        this.trustedProxies = List.of(trustedProxyCidrs.split(",")).stream()
                .map(String::trim)
                .filter(value -> !value.isEmpty())
                .map(Cidr::parse)
                .toList();
    }

    public void requireAllowed(
            String scope,
            String clientIp,
            String identity,
            int ipLimit,
            int identityLimit,
            Duration window
    ) {
        requireAllowed(scope + ":ip", clientIp, ipLimit, window);
        if (identity != null && !identity.isBlank()) {
            requireAllowed(scope + ":identity", identity.trim().toLowerCase(), identityLimit, window);
        }
    }

    public void requireAllowed(String scope, String value, int limit, Duration window) {
        if (value == null || value.isBlank()) {
            value = "unknown";
        }
        long windowSeconds = Math.max(1, window.toSeconds());
        BucketSnapshot snapshot = jdbc.queryForObject(
                UPSERT_AND_READ,
                (result, row) -> new BucketSnapshot(
                        result.getTimestamp("window_started_at").toInstant(),
                        result.getInt("request_count"),
                        result.getTimestamp("locked_until") == null
                                ? null
                                : result.getTimestamp("locked_until").toInstant()
                ),
                key(scope, value), windowSeconds, windowSeconds, limit + 1, windowSeconds
        );
        if (snapshot == null) {
            throw new IllegalStateException("Não foi possível consultar o limite de requisições");
        }

        Instant now = Instant.now();
        long windowRetry = Math.max(1, Duration.between(now, snapshot.windowStartedAt().plus(window)).toSeconds());
        long lockRetry = snapshot.lockedUntil() == null
                ? 0
                : Math.max(0, Duration.between(now, snapshot.lockedUntil()).toSeconds());
        if (lockRetry > 0) {
            throw new RateLimitExceededException(lockRetry);
        }
        if (snapshot.requestCount() > limit) {
            throw new RateLimitExceededException(windowRetry);
        }
    }

    public void recordLoginFailure(String normalizedEmail) {
        long windowSeconds = LOGIN_FAILURE_WINDOW.toSeconds();
        LoginFailureState state = jdbc.queryForObject(
                RECORD_LOGIN_FAILURE,
                (result, row) -> new LoginFailureState(
                        result.getInt("failed_attempts"),
                        result.getTimestamp("locked_until") == null
                                ? null
                                : result.getTimestamp("locked_until").toInstant()
                ),
                key(LOGIN_IDENTITY_SCOPE, normalizedEmail),
                windowSeconds, windowSeconds, windowSeconds, windowSeconds
        );
        if (state != null && state.failedAttempts() >= 5 && state.lockedUntil() != null) {
            long retryAfter = Duration.between(Instant.now(), state.lockedUntil()).toSeconds();
            if (retryAfter > 0) {
                throw new RateLimitExceededException(retryAfter);
            }
        }
    }

    public void recordLoginSuccess(String normalizedEmail) {
        jdbc.update("""
                UPDATE auth_rate_limit_buckets
                SET failed_attempts = 0, locked_until = NULL, updated_at = CURRENT_TIMESTAMP
                WHERE bucket_key = ?
                """, key(LOGIN_IDENTITY_SCOPE, normalizedEmail));
    }

    @Scheduled(fixedDelayString = "${app.rate-limit.cleanup-ms:3600000}")
    public void removerBucketsExpirados() {
        jdbc.update("""
                DELETE FROM auth_rate_limit_buckets
                WHERE updated_at < CURRENT_TIMESTAMP - INTERVAL '48 hours'
                """);
    }

    public String clientIp(HttpServletRequest request) {
        String remoteAddress = request.getRemoteAddr();
        if (!isTrustedProxy(remoteAddress)) {
            return remoteAddress;
        }

        String forwardedFor = request.getHeader("X-Forwarded-For");
        if (forwardedFor == null || forwardedFor.isBlank() || forwardedFor.contains(",")) {
            return remoteAddress;
        }
        String candidate = forwardedFor.trim();
        if (!candidate.matches("[0-9a-fA-F:.]+")) {
            return remoteAddress;
        }
        try {
            return InetAddress.getByName(candidate).getHostAddress();
        } catch (Exception ignored) {
            return remoteAddress;
        }
    }

    private boolean isTrustedProxy(String address) {
        if (address == null || address.isBlank()) return false;
        try {
            byte[] candidate = InetAddress.getByName(address).getAddress();
            return trustedProxies.stream().anyMatch(cidr -> cidr.contains(candidate));
        } catch (Exception ignored) {
            return false;
        }
    }

    private String key(String scope, String value) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(hmacKey, "HmacSHA256"));
            byte[] digest = mac.doFinal((scope + ":" + value).getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (GeneralSecurityException exception) {
            throw new IllegalStateException("HMAC não está disponível", exception);
        }
    }

    private record BucketSnapshot(Instant windowStartedAt, int requestCount, Instant lockedUntil) {}

    private record LoginFailureState(int failedAttempts, Instant lockedUntil) {}

    private record Cidr(byte[] network, int prefixBits) {
        private static Cidr parse(String value) {
            String[] parts = value.split("/", 2);
            try {
                byte[] address = InetAddress.getByName(parts[0]).getAddress();
                int bits = parts.length == 2 ? Integer.parseInt(parts[1]) : address.length * 8;
                if (bits < 0 || bits > address.length * 8) {
                    throw new IllegalArgumentException("Prefixo CIDR inválido: " + value);
                }
                return new Cidr(address, bits);
            } catch (Exception exception) {
                throw new IllegalArgumentException("CIDR de proxy confiável inválido: " + value, exception);
            }
        }

        private boolean contains(byte[] address) {
            if (network.length != address.length) return false;
            int fullBytes = prefixBits / 8;
            int remainingBits = prefixBits % 8;
            for (int index = 0; index < fullBytes; index++) {
                if (network[index] != address[index]) return false;
            }
            if (remainingBits == 0) return true;
            int mask = 0xff << (8 - remainingBits);
            return (network[fullBytes] & mask) == (address[fullBytes] & mask);
        }
    }
}
