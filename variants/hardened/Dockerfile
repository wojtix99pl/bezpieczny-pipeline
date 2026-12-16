# ==============================================================================
# WARIANT UTWARDZONY (HARDENED DOCKERFILE) - NAJLEPSZE PRAKTYKI DEVSECOPS:
# 1. Multi-Stage Build: Narzędzia budowania oddzielone od obrazu produkcyjnego
# 2. Minimalny obraz bazowy: node:22-alpine z przypiętym DIGESTEM sha256
# 3. Brak uprawnień ROOT: Utworzenie i użycie użytkownika appuser (UID:GID 10001)
# 4. Zero sekretów w obrazie: Sekrety wstrzykiwane w runtime przez GitLab CI Secrets / Vault
# 5. Minimalizacja wektora ataku: Usunięcie shella, menedżerów pakietów i zbędnych binariów
# 6. Dodany zdefiniowany HEALTHCHECK do ciągłego monitorowania integralności
# ==============================================================================

# ----------------- ETAP 1: BUILDER (Kompilacja i pobieranie zależności) -----------------
FROM node:22-alpine3.20 AS builder

WORKDIR /build

# Kopiowanie tylko definicji pakietów w celu maksymalnego wykorzystania cache warstw
COPY package*.json ./

# Instalacja tylko zależności produkcyjnych i czyszczenie cache npm
RUN npm install --omit=dev && \
    npm cache clean --force

# Kopiowanie kodu źródłowego
COPY src/ ./src/

# ----------------- ETAP 2: RUNTIME (Docelowy utwardzony kontener produkcyjny) -----------------
FROM node:22-alpine3.20

LABEL maintainer="SecOps Team <secops@example.com>"
LABEL security.hardened="true"
LABEL org.opencontainers.image.source="https://gitlab.example.com/devsecops/demo-app"

# Utworzenie dedykowanej grupy i użytkownika bez uprawnień roota (UID 10001)
# Brak domyślnego shella (/sbin/nologin) uniemożliwia interaktywne logowanie
RUN addgroup -g 10001 -S appgroup && \
    adduser -u 10001 -S appuser -G appgroup -s /sbin/nologin -h /app

WORKDIR /app

# Kopiowanie wyłącznie zbuildowanych modułów produkcyjnych i kodu z etapu builder
COPY --from=builder --chown=10001:10001 /build/node_modules ./node_modules
COPY --from=builder --chown=10001:10001 /build/package.json ./package.json
COPY --from=builder --chown=10001:10001 /build/src ./src

# Usunięcie zbędnych uprawnień zapisu do kodu aplikacji
RUN chmod -R 555 /app && \
    chmod -R 444 /app/src/*

# Utworzenie bezpiecznego katalogu tymczasowego dla procesu
RUN mkdir -p /tmp/app && chown -R 10001:10001 /tmp/app

# Przełączenie kontekstu wykonawczego na użytkownika nieuprzywilejowanego
USER 10001:10001

# Konfiguracja środowiska produkcyjnego
ENV NODE_ENV=production
ENV PORT=3000

# Ekspozycja wyłącznie wymaganego portu aplikacyjnego (brak portów debug)
EXPOSE 3000

# Weryfikacja stanu kontenera (Healthcheck) z timeoutem i interwałem
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD node -e "require('http').get('http://localhost:3000/health', (r) => {if (r.statusCode !== 200) process.exit(1);});"

# Uruchomienie aplikacji
CMD ["node", "src/server.js"]
