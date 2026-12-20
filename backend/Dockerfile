# =============================================================================
# Backend Dockerfile — Java / Spring Boot (Multi-Stage Build)
# =============================================================================
# Estágio 0: Contexto opcional de seed do cache Maven (vazio por padrão)
# Estágio 1: Build Maven com cache BuildKit e retry com backoff para HTTP 429
# Estágio 2: Imagem final JRE 25 (Ubuntu Noble, usuário não-root)
# =============================================================================

# ---- Estágio 0: Seed opcional de cache Maven ----
# Em builds locais permanece vazio; no CI pode ser sobreposto via
# `--build-context m2cache=/caminho/.m2/repository` para reutilizar o cache GHA.
FROM scratch AS m2cache

# ---- Estágio 1: Build da aplicação com Maven ----
FROM maven:3.10.2-eclipse-temurin-27 AS builder

WORKDIR /app

# Helper de retry com backoff exponencial exclusivamente para erros transitórios (ex.: HTTP 429)
COPY .mvn/mvn-retry.sh /usr/local/bin/mvn-retry.sh
RUN chmod +x /usr/local/bin/mvn-retry.sh

# Copia apenas o pom.xml primeiro para pré-aquecer dependências e plugins no cache BuildKit
COPY pom.xml .
RUN --mount=type=cache,id=gestao-uep-m2,target=/root/.m2/repository \
    --mount=type=bind,from=m2cache,source=.,target=/tmp/m2-seed \
    if [ -d /tmp/m2-seed ] && [ -n "$(ls -A /tmp/m2-seed 2>/dev/null)" ]; then \
      cp -rn /tmp/m2-seed/. /root/.m2/repository/ 2>/dev/null || true; \
    fi \
    && find /root/.m2/repository -name '*.lastUpdated' -type f -delete 2>/dev/null || true \
    && /usr/local/bin/mvn-retry.sh dependency:go-offline dependency:resolve-plugins -nsu

# Copia o código-fonte e empacota o JAR reutilizando o cache BuildKit sem downloads redundantes
COPY src ./src
RUN --mount=type=cache,id=gestao-uep-m2,target=/root/.m2/repository \
    /usr/local/bin/mvn-retry.sh package -DskipTests -nsu

# ---- Estágio 2: Imagem final de produção ----
FROM eclipse-temurin:25-jre-noble AS production

WORKDIR /app

# Atualiza os pacotes de segurança da base Ubuntu (ex.: glibc/libc6/libc-bin/locales)
# e limpa caches/índices do APT na mesma camada para manter a imagem enxuta e atualizada.
RUN apt-get update \
    && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends wget libc-bin libc6 locales \
    && DEBIAN_FRONTEND=noninteractive apt-get dist-upgrade -y --no-install-recommends \
    && apt-get autoremove -y --purge \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists/*

# Crie um usuário não-root para segurança
RUN groupadd --system appgroup \
    && useradd --system --no-create-home --gid appgroup appuser

# Copie o JAR do estágio builder
COPY --from=builder /app/target/*.jar app.jar

# Altere para o usuário não-root
USER appuser

# Exponha a porta da API
EXPOSE 8080

# Health check via Spring Boot Actuator
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD wget --no-verbose --tries=1 -O /dev/null http://localhost:8080/actuator/health || exit 1

# Comando de inicialização
CMD ["java", "-jar", "app.jar"]
