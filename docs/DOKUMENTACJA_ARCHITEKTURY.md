## 1. Cel i Zakres Projektu
*Wprowadzenie do metodyki DevSecOps w ekosystemie Docker i GitLab CI/CD*


### Wprowadzenie
W tradycyjnych modelach wytwarzania oprogramowania bezpieczeństwo było weryfikowane pod koniec cyklu życia projektu (tzw. "Gatekeeping"). Projekt ten realizuje paradygmat **Shift-Left Security**, integrując rygorystyczne bramki bezpieczeństwa (Quality Gates) bezpośrednio w pipeline CI/CD GitLab.

### Główne cele inżynierskie:
1. **Opracowanie dwóch wariantów aplikacji:** 
   - Wersja podatna (*Vulnerable*) obrazująca typowe błędy popełniane przez deweloperów (root, zahardcodowane hasła, bloated image, brak izolacji).
   - Wersja utwardzona (*Hardened*) spełniająca wymogi **CIS Docker Benchmark**, **NIST SP 800-190** oraz **OWASP Container Security Top 10**.
2. **Automatyzacja kontroli bezpieczeństwa w GitLab CI/CD:**
   - Wykrywanie wycieków haseł i sekretów w kodzie i commitach (**Gitleaks**).
   - Statyczna analiza poprawności i konfiguracji Dockerfile (**Hadolint**).
   - Skanowanie konfiguracji infrastruktury jako kodu / compose (**Trivy Config**).
   - Analiza podatności bibliotek aplikacyjnych (**npm audit / SCA**).
   - Skanowanie podatności binarnych i pakietów systemu operacyjnego kontenera (**Trivy Image Scan**).
   - Audyt uprawnień i zgodności ze standardem CIS (**Dockle**).
3. **Wdrożenie utwardzonego środowiska uruchomieniowego:**
   - Eliminacja uprawnień superużytkownika (Rootless container z UID 10001).
   - Redukcja wektora ataku poprzez Multi-Stage Build i obrazy minimalne (Alpine / Distroless).
   - Drastyczne ograniczenie przywilejów jądra (*Kernel Capabilities Dropping*: `cap_drop: [ALL]`, `no-new-privileges: true`).
   - Niezmienny system plików w trybie tylko do odczytu (`read_only: true` z izolowanym `tmpfs`).
   - Izolacja sieciowa w dedykowanej podsieci typu bridge.


---

## 2. Analiza Zagrożeń i Wektorów Ataku
*Matryca podatności: co grozi nieutwardzonemu kontenerowi?*


Poniższa tabela przedstawia mechanizmy ataku na podatny kontener oraz odpowiadające im środki zaradcze wdrożone w naszym utwardzonym wariancie:

| Wektor Zagrożenia | Opis Podatności w Wariancie Podatnym | Środek Zaradczy w Wariancie Utwardzonym | Standard / Norma |
| :--- | :--- | :--- | :--- |
| **Container Breakout (Ucieczka z kontenera)** | Proces kontenera uruchomiony jako root (UID 0). W przypadku podatności jądra atakujący uzyskuje prawa roota na maszynie fizycznej (hoście). | Wymuszenie nieuprzywilejowanego UID (`USER 10001:10001`) oraz odebranie flagi setuid (`no-new-privileges: true`). | CIS Docker 4.1 |
| **Przejęcie Demona Dockera** | Montowanie `/var/run/docker.sock` do wnętrza kontenera. Pozwala na bezpośrednie wydawanie poleceń demonowi i tworzenie uprzywilejowanych kontenerów na hoście. | Całkowity zakaz montowania socketu Dockera oraz usunięcie trybu `privileged: true`. | CIS Docker 5.31 |
| **Modyfikacja Binariów w Runtime** | Zapisywalny system plików kontenera umożliwia pobranie trojana, rootkita lub modyfikację plików konfiguracyjnych w czasie działania. | Niezmienny rootfs (`read_only: true`). Jedynie katalog `/tmp` jest montowany jako `tmpfs` z flagami `noexec, nosuid`. | CIS Docker 5.12 |
| **Eskalacja Przywilejów Jądra** | Domyślny kontener posiada kilkanaście uprawnień (Linux Capabilities), m.in. `CAP_NET_RAW`, `CAP_SYS_CHROOT`, `CAP_MKNOD`. | Zrzucenie wszystkich capabilities: `cap_drop: [ALL]`. Aplikacja backendowa nie potrzebuje żadnych uprawnień jądra. | CIS Docker 5.3 |
| **Wyciek Danych Uwierzytelniających** | Klucze API i hasła bazy danych umieszczone w instrukcjach `ENV` w Dockerfile są trwale zapisane w metadanych obrazu. | Weryfikacja przez **Gitleaks** w etapie CI; sekrety przekazywane w runtime jako Masked CI Variables lub Vault. | OWASP Secrets |
| **Supply Chain & Złośliwe Zależności** | Stosowanie pływającego tagu `latest` lub podatnych starych obrazów (np. `node:16` z 84 znanymi podatnościami CVE). | Przypięcie sumy kontrolnej SHA256 (`node:22-alpine@sha256:...`) oraz automatyczny skan **Trivy** w CI. | NIST SP 800-190 |


---

## 3. Architektura Bezpiecznego Pipeline CI/CD
*Szczegółowy opis etapów, narzędzi i logiki Quality Gates w GitLab CI*


Pipeline został zaprojektowany z zasadą **Fast-Fail** — najszybsze i najbardziej krytyczne skany (wykrywanie haseł i analiza statyczna) wykonują się jako pierwsze, oszczędzając zasoby serwerów GitLab Runner.

### Etap 1: secret-detection (Gitleaks)
- **Cel:** Zablokowanie commitów zawierających klucze dostępu, hasła lub tokeny.
- **Narzędzie:** Gitleaks v8 zintegrowany z GitLab Security Dashboard.
- **Zasada działania:** Analizuje repozytorium przy użyciu wyrażeń regularnych i analizy entropii Shannona.
- **Parametr blokady:** `allow_failure: false`. W przypadku wykrycia choć jednego sekretu pipeline natychmiast kończy się błędem (Exit Code 1).

### Etap 2: lint-and-misconfig (Hadolint & Trivy Config)
- **Hadolint:** Parser Dockerfile oparty na Haskellu, weryfikujący zgodność z regułami CIS Docker. Sprawdza brak dyrektywy `USER`, użycie `ADD`, nieprzypięte tagi oraz brak flagi `--no-cache`.
- **Trivy Config:** Analizuje deklaracje `docker-compose.yml` oraz manifesty pod kątem niebezpiecznych uprawnień (`privileged: true`, `network_mode: host`).

### Etap 3: dependency-scan (SCA)
- **Narzędzie:** `npm audit` lub `trivy fs`.
- **Cel:** Identyfikacja podatności w zewnętrznych modułach aplikacji (Software Bill of Materials - SBOM).

### Etap 4: build-and-scan-image (Docker + Trivy Image)
- **Budowanie:** Wykorzystanie Multi-Stage Build.
- **Skanowanie:** Trivy skanuje pakiety systemu operacyjnego kontenera i biblioteki języka.
- **Bramka Jakościowa (Quality Gate):** Flagi `--severity CRITICAL,HIGH --exit-code 1` przerywają proces w przypadku znalezienia chociaż jednej krytycznej luki.
- **Push:** Obraz trafia do GitLab Container Registry wyłącznie po pomyślnym skanie.

### Etap 5: container-hardening-audit (Dockle)
- **Narzędzie:** Dockle (Container Image Linter for Security).
- **Weryfikacja:** Sprawdza m.in. czy ostatnim użytkownikiem nie jest root (CIS-DI-0001), czy w warstwach nie ma plików `.npmrc` lub `.dockercfg` oraz flag setuid.

### Etap 6: deploy (Wdrożenie produkcyjne)
- **Warunek:** Uruchamia się wyłącznie na gałęzi `main` i tylko wtedy, gdy wszystkie poprzednie etapy zakończyły się sukcesem (kod wyjścia 0).
- **Zabezpieczenia runtime:** Wdrożenie kontenera z parametrami `--read-only --cap-drop ALL --security-opt no-new-privileges:true`.


---

## 4. Techniki Utwardzania Środowiska Uruchomieniowego
*Szczegółowa konfiguracja jądra, uprawnień użytkownika i sieci*


### 1. Eliminacja uprawnień ROOT (Rootless Container)
W kontenerze Linux użytkownik `root` (UID 0) wewnątrz przestrzeni nazw kontenera domyślnie mapuje się na roota (UID 0) systemu operacyjnego hosta. W razie luki w silniku Docker (np. RunC CVE-2024-21626 / Leaky Vessels) proces przejmuje serwer.
**Wdrożone rozwiązanie:**
```dockerfile
RUN addgroup -g 10001 -S appgroup && \
    adduser -u 10001 -S appuser -G appgroup -s /sbin/nologin -h /app
USER 10001:10001
```

### 2. Ograniczenie przywilejów jądra (Capabilities & Seccomp)
Nawet nieuprzywilejowany proces może próbować eskalować uprawnienia, jeśli posiada wybrane Linux Capabilities.
**Wdrożone rozwiązanie w docker-compose.yml:**
```yaml
cap_drop:
  - ALL
security_opt:
  - no-new-privileges:true
```
Flaga `no-new-privileges:true` blokuje możliwość użycia binariów z bitem `setuid` (np. su, sudo, passwd) w celu podniesienia praw w trakcie działania.

### 3. Niezmienny system plików (Read-Only Rootfs)
Aby uniemożliwić atakującemu zapisanie powłoki webowej (Web Shell) lub pobranie złośliwego pliku binarnego:
```yaml
read_only: true
tmpfs:
  - /tmp:rw,noexec,nosuid,nodev,size=64m
```
Dzięki fladze `noexec` w montowaniu pamięci RAM `/tmp`, żaden plik umieszczony w katalogu tymczasowym nie może zostać wykonany jako program.

### 4. Izolacja sieciowa (Network Isolation)
- Aplikacja nie korzysta z `network_mode: host`.
- Tworzona jest izolowana sieć bridge (`app_internal_net`).
- Port aplikacji bindowany jest wyłącznie do pętli zwrotnej (`127.0.0.1:3000`), skąd ruch kierowany jest przez zabezpieczony Reverse Proxy (np. NGINX lub Traefik) z filtrowaniem TLS i WAF.


---

## 5. Instrukcja Wdrożenia w Środowisku GitLab
*Krok po kroku: jak uruchomić ten projekt we własnym GitLabie*


### Krok 1: Klonowanie i struktura plików
Pobierz archiwum ZIP wygenerowane przez to narzędzie i rozpakuj w katalogu projektu:
```bash
git init
git remote add origin https://gitlab.example.com/moj-zespol/bezpieczny-pipeline.git
git checkout -b main
```

### Krok 2: Konfiguracja zmiennych CI/CD w GitLabie
Przejdź w interfejsie GitLab do: **Settings > CI/CD > Variables**:
1. `CI_REGISTRY_USER` oraz `CI_REGISTRY_PASSWORD` (lub skorzystaj z wbudowanego tokenu `$CI_JOB_TOKEN`).
2. Wszelkie klucze API (np. hasła bazy danych) oznacz flagami **Masked** oraz **Protected**.

### Krok 3: Rejestracja GitLab Runnera
Upewnij się, że zarejestrowany runner posiada uprawnienia do obsługi Dockera:
```bash
gitlab-runner register \
  --url "https://gitlab.example.com/" \
  --registration-token "$REGISTRATION_TOKEN" \
  --executor "docker" \
  --docker-image "docker:24.0.5" \
  --docker-privileged=false
```

### Krok 4: Weryfikacja działania bramek
1. Wyślij branch z plikiem `Dockerfile.vulnerable`:
   - Zauważysz, że **Gitleaks** zablokuje pipeline w 1. etapie.
2. Podmień plik na `Dockerfile.hardened` oraz utwardzony `.gitlab-ci.yml`:
   - Wszystkie 6 etapów zakończy się zielonym znacznikiem (Success).
   - Obraz trafi do GitLab Container Registry i zostanie bezpiecznie wdrożony!


---
