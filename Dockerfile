# ----------------- ETAP 1: BUILDER -----------------
FROM node:24-alpine3.23 AS builder

WORKDIR /build
COPY package*.json ./
RUN npm install --omit=dev && \
    npm cache clean --force
COPY src/ ./src/

# ----------------- ETAP 2: RUNTIME (UTWARDZONY) -----------------
FROM node:24-alpine3.23

LABEL maintainer="SecOps Team <secops@example.com>"
LABEL security.hardened="true"

# Aktualizacja pakietów OS (łatanie CVE) + usunięcie menedżerów pakietów + user non-root
RUN apk upgrade --no-cache && \
    rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx /opt/yarn* && \
    addgroup -g 10001 -S appgroup && \
    adduser -u 10001 -S appuser -G appgroup -s /sbin/nologin -h /app

WORKDIR /app

COPY --from=builder --chown=10001:10001 /build/node_modules ./node_modules
COPY --from=builder --chown=10001:10001 /build/package.json ./package.json
COPY --from=builder --chown=10001:10001 /build/src ./src

RUN chmod -R 555 /app && \
    chmod -R 444 /app/src/* && \
    mkdir -p /tmp/app && chown -R 10001:10001 /tmp/app

USER 10001:10001

ENV NODE_ENV=production
ENV PORT=3000
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD node -e "require('http').get('http://localhost:3000/health', (r) => {if (r.statusCode !== 200) process.exit(1);});"

CMD ["node", "src/server.js"]
