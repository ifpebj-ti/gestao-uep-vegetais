# =============================================================================
# Frontend Dockerfile — Multi-Stage Build com Nginx
# =============================================================================
# Este Dockerfile utiliza multi-stage build para:
#   1. Instalar dependências e compilar a aplicação frontend
#   2. Servir os arquivos estáticos via Nginx (imagem final leve)
#
# Compatível com: React, Next.js (export estático), Vue, Angular, Vite
# =============================================================================

# ---- Estágio 1: Instalação de dependências ----
FROM node:26-alpine AS deps

WORKDIR /app

# Copie os arquivos de manifesto de dependências
COPY package*.json ./

# Instale exatamente as dependências travadas no lockfile
RUN npm ci

# ---- Estágio 2: Build da aplicação ----
FROM node:26-alpine AS builder

WORKDIR /app

ARG VITE_GOOGLE_CLIENT_ID
ARG VITE_API_URL=/api
ENV VITE_GOOGLE_CLIENT_ID=$VITE_GOOGLE_CLIENT_ID
ENV VITE_API_URL=$VITE_API_URL

# Copie as dependências instaladas
COPY --from=deps /app/node_modules ./node_modules

# Copie o código-fonte
COPY . .

# Execute o build da aplicação
RUN npm run build

# ---- Estágio 3: Servir com Nginx ----
FROM nginx:stable-alpine-slim AS production

# Atualize os pacotes da camada final para incorporar correções de segurança
# publicadas após a criação da imagem base (BusyBox, OpenSSL e similares).
RUN apk upgrade --no-cache

# Garanta o diretório de PID e instale a configuração customizada no diretório
# efetivamente incluído no bloco http do /etc/nginx/nginx.conf (conf.d na imagem
# oficial Nginx ou http.d caso o apk upgrade substitua pelo pacote Nginx do Alpine).
COPY nginx.conf /tmp/nginx-default.conf
RUN mkdir -p /run/nginx \
    && rm -f /etc/nginx/conf.d/default.conf /etc/nginx/http.d/default.conf \
    && if grep -Eq '^[[:space:]]*include[[:space:]]+/etc/nginx/http\.d/\*\.conf;' /etc/nginx/nginx.conf; then \
         mkdir -p /etc/nginx/http.d && mv /tmp/nginx-default.conf /etc/nginx/http.d/default.conf; \
       else \
         mkdir -p /etc/nginx/conf.d && mv /tmp/nginx-default.conf /etc/nginx/conf.d/default.conf; \
       fi

# Copie os arquivos estáticos gerados pelo build
COPY --from=builder /app/dist /usr/share/nginx/html

# Exponha a porta HTTP padrão
EXPOSE 80

# Health check usando opções suportadas pelo wget do BusyBox/Alpine (IPv4 loopback)
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD wget -q -T 4 --spider http://127.0.0.1:80/ || exit 1

# Nginx roda em foreground
CMD ["nginx", "-g", "daemon off;"]
