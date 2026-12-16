# Bezpieczny Pipeline CI/CD w GitLabie do Automatycznego Skanowania, Utwardzania i Wdrażania Aplikacji w Dockerze

## Spis Treści
1. [Wprowadzenie](#wprowadzenie)
2. [Warianty Aplikacji](#warianty-aplikacji)
3. [Narzędzia Bezpieczeństwa w Pipeline](#narzędzia-bezpieczeństwa-w-pipeline)
4. [Utwardzanie Kontenera (Hardening)](#utwardzanie-kontenera-hardening)
5. [Instrukcja Uruchomienia](#instrukcja-uruchomienia)

---

### Wprowadzenie
Kompletny projekt demonstracyjny i produkcyjny szablon GitLaba wdrażający podejście **DevSecOps** dla aplikacji kontenerowych.
Projekt zawiera wariant z podatnościami (do testowania wykrywania) oraz wariant w pełni utwardzony (zgodny z CIS Docker Benchmark).

### Szybkie uruchomienie lokalne:
```bash
# 1. Uruchomienie wersji utwardzonej z ograniczeniami jądra:
docker-compose up -d

# 2. Sprawdzenie stanu zdrowia:
curl http://127.0.0.1:3000/health

# 3. Sprawdzenie UID procesu (powinno być 10001, a nie root 0):
docker exec hardened_app id
```

Wygenerowano automatycznie przez DevSecOps GitLab CI/CD Docker Workbench.
