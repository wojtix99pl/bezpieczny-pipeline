# ==============================================================================
# WARIANT PODATNY (VULNERABLE DOCKERFILE) - ZAGROŻENIA KONTENERA:
# 1. Obraz bazowy: 'node:16' (przestarzały, nieprzypięty digest, 80+ znanych CVE)
# 2. Uprawnienia: Domyślny użytkownik 'root' (UID 0) - ryzyko Container Breakout
# 3. Sekrety: Hardcoded tokeny i hasła w instrukcjach ENV (widoczne w docker inspect/history)
# 4. Zbędne narzędzia: Instalacja curl, netcat, gcc, vim ułatwiająca eskalację ataku
# 5. Brak multi-stage build: Artefakty deweloperskie i kompilator w obrazie produkcyjnym
# 6. Brak instrukcji HEALTHCHECK i brak flagi non-root
# ==============================================================================
FROM node:16

# [BŁĄD KRYTYCZNY: Wyciek sekretów w warstwach obrazu]
ENV API_KEY="sk_live_98374928374982374982739487"
ENV DB_PASSWORD="SuperSecretProductionPassword2024!"
ENV AWS_SECRET_ACCESS_KEY="AKIAIOSFODNN7EXAMPLE"

# [BŁĄD: Zbyt szerokie uprawnienia i instalacja narzędzi ofensywnych]
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    netcat-openbsd \
    gcc \
    g++ \
    make \
    vim \
    wget && \
    rm -rf /var/lib/apt/lists/*

WORKDIR /app

# [BŁĄD: Kopiowanie całego katalogu bez .dockerignore (kopiuje .git, .env, klucze SSH)]
COPY . .

# [BŁĄD: Instalacja wszystkich zależności włącznie z devDependencies]
RUN npm install

# [BŁĄD: Ekspozycja portów debugera Node.js bez autoryzacji]
EXPOSE 3000 9229

# [BŁĄD: Proces działa jako ROOT (UID 0), brak dyrektywy USER]
CMD ["node", "server.js"]
