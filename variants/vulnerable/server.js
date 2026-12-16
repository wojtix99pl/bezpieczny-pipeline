// ==============================================================================
// WARIANT PODATNY: Aplikacja backendowa z błędami bezpieczeństwa
// Podatności:
// 1. Wyciek informacji systemowych i zmiennych ENV z hasłami przez endpoint
// 2. Podatność na Command Injection w wywołaniach systemowych exec()
// 3. Brak rate-limitingu, brak nagłówków bezpieczeństwa (Helmet)
// 4. Proces informuje o działaniu z uprawnieniami roota (process.getuid() === 0)
// ==============================================================================
const express = require('express');
const { exec } = require('child_process');
const app = express();

// BŁĄD: Hardcoded sekrety w kodzie źródłowym
const JWT_SECRET = "mysupersecretjwttoken_not_for_production";
const STRIPE_KEY = "sk_test_51Mz000000000000000000000";

app.use(express.json());

// BŁĄD KRYTYCZNY: Endpoint ujawnia zmienne środowiskowe, hasła i tożsamość procesu
app.get('/debug/env', (req, res) => {
  res.json({
    warning: "POWAŻNY WYCIEK DANYCH",
    processUser: process.getuid ? process.getuid() : 'root',
    env: process.env, // Ujawnia API_KEY, DB_PASSWORD, AWS_KEYS!
    jwtSecret: JWT_SECRET
  });
});

// BŁĄD KRYTYCZNY: RCE (Remote Code Execution) przez Command Injection
app.get('/api/ping', (req, res) => {
  const host = req.query.host || '127.0.0.1';
  // Wykonanie nieprzefiltrowanego ciągu w powłoce shell jako root!
  exec(`ping -c 1 ${host}`, (error, stdout, stderr) => {
    res.send(`<pre>${stdout || stderr}</pre>`);
  });
});

app.listen(3000, () => {
  console.log('Vulnerable server running on port 3000 as UID: ' + (process.getuid ? process.getuid() : 0));
});
