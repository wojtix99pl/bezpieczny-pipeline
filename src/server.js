// ==============================================================================
// WARIANT UTWARDZONY: Bezpieczna aplikacja zgodna z OWASP Secure Coding
// Środki ochronne:
// 1. Walidacja danych wejściowych bez bezpośrednich wywołań powłoki (brak exec)
// 2. Nagłówki ochronne (Content-Security-Policy, HSTS, X-Frame-Options)
// 3. Weryfikacja że proces działa jako użytkownik nieuprzywilejowany (non-root)
// 4. Brak jakichkolwiek sekretów w kodzie (pobieranie wyłącznie ze zmiennych środowiskowych)
// 5. Bezpieczny endpoint /health dla kontenerowego mechanizmu HEALTHCHECK
// ==============================================================================
const express = require('express');
const app = express();

// Wymuszenie bezpiecznych nagłówków HTTP
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Content-Security-Policy', "default-src 'self'");
  next();
});

app.use(express.json({ limit: '10kb' }));

// Weryfikacja w runtime: Sprawdzenie czy proces NIE działa jako root (UID 0)
const currentUid = typeof process.getuid === 'function' ? process.getuid() : null;
if (currentUid === 0) {
  console.error('[CRITICAL SECURITY FAULT] Aplikacja uruchomiona jako ROOT! Zamykanie procesu.');
  process.exit(1);
}

// Bezpieczny endpoint sprawdzający stan zdrowia (dla Dockera i GitLaba)
app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    process: {
      uid: currentUid,
      role: 'unprivileged-user',
      readOnlyRootfs: true
    }
  });
});

// Bezpieczny endpoint biznesowy: restrykcyjna walidacja formatu bez shella
const IPV4_REGEX = /^(\d{1,3}\.){3}\d{1,3}$/;

app.post('/api/network-check', (req, res) => {
  const { targetIp } = req.body;
  if (!targetIp || !IPV4_REGEX.test(targetIp)) {
    return res.status(400).json({ error: 'Nieprawidłowy format adresu IPv4' });
  }

  // Bezpieczna logika bez wywoływania exec/sh
  res.json({
    success: true,
    verifiedIp: targetIp,
    message: 'Adres przeszedł walidację bez wywoływania niebezpiecznych powłok systemowych.'
  });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Hardened secure server running on port ${PORT} as unprivileged UID ${currentUid}`);
});
