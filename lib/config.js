'use strict';

const fs = require('node:fs');
const path = require('node:path');

// Minimal .env loader (zero dependencies). Real environment variables win.
function loadDotEnv() {
  const envPath = path.join(__dirname, '..', '.env');
  let raw;
  try {
    raw = fs.readFileSync(envPath, 'utf8');
  } catch {
    return; // no .env file — fine, env vars / keyless mode still work
  }
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (key && process.env[key] === undefined) process.env[key] = value;
  }
}

loadDotEnv();

const apiKey = (process.env.COINGECKO_API_KEY || '').trim();
const proBase = (
  process.env.COINGECKO_API_BASE || 'https://pro-api.coingecko.com/api/v3'
).replace(/\/+$/, '');

// Keyless development mode uses the public GeckoTerminal API, which exposes
// the same Coingecko onchain data family without a key.
const KEYLESS_BASE = 'https://api.geckoterminal.com/api/v2';

const config = {
  port: Number(process.env.PORT || 3000),
  apiKey,
  hasKey: apiKey.length > 0,
  // In Pro mode paths are /onchain/networks/... under the Pro base URL.
  // In keyless mode paths are /networks/... under the GeckoTerminal base URL.
  baseUrl: apiKey ? proBase : KEYLESS_BASE,
  pathPrefix: apiKey ? '/onchain' : '',
  dataMode: apiKey ? 'coingecko-pro' : 'keyless-geckoterminal',
  cacheTtlMs: 5 * 60 * 1000,
  upstreamTimeoutMs: 15000,
};

module.exports = config;
