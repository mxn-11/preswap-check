# PreSwap Check — build progress

## Stage 0 — API research & live endpoint verification ✅ DONE (2026-12-02)

All calls below were real `curl` calls against the keyless GeckoTerminal public API
(`https://api.geckoterminal.com/api/v2`, no key) unless marked otherwise.

### Verified live (keyless)
- `GET /networks/solana/tokens/{address}/info` — 200. Fields confirmed present:
  `name`, `symbol`, `decimals`, `image_url`, **`mint_authority`** ("yes"/"no"),
  **`freeze_authority`** ("yes"/"no"), `is_honeypot`, `gt_score`,
  **`holders.count`**, **`holders.distribution_percentage.top_10`** (string %).
  Verified on JUP, BONK, WIF, USDC, and 5 pump.fun tokens.
  Note: brand-new tokens (<~1h) return `holders.count = null` and
  `distribution_percentage = null` → concentration must render "unknown".
- `GET /networks/solana/tokens/{address}` — 200. Fields confirmed:
  `price_usd`, `market_cap_usd`, `fdv_usd`, `normalized_total_supply`
  (all strings; `fdv_usd`/`market_cap_usd` can be `null` for micro tokens).
- `GET /networks/solana/tokens/{address}/pools` — 200. Fields confirmed per pool:
  `address`, `name`, `reserve_in_usd` (string), `pool_created_at` (ISO),
  `relationships.base_token` / `quote_token` / `dex` (ids like `solana_<addr>`, `meteora`, `pump-fun`).
- `GET /networks/solana/pools/{pool_address}/trades` — 200, up to 300 trades.
  `attributes.kind` is `"buy"`/`"sell"` **relative to the pool's base token**
  (verified: a SOL→JUP trade in the JUP/SOL pool is `kind: "buy"`).
  The data layer inverts counts when the checked token is the quote token.
- `GET /networks/solana/new_pools` and `GET /networks/solana/dexes/pump-fun/pools`
  — 200; used only during development to find sample tokens.

### Verified NOT available keyless
- `GET /networks/solana/tokens/{address}/top_holders` — **401 Unauthorized** on the
  keyless API. The per-holder list is Pro-only. Mitigation: top-10 concentration %
  comes from the `/info` holder distribution (available in both modes, verified
  above). The `top_holders` call is implemented for Pro mode only, defensively
  parsed, and only used as a fallback if `/info` lacks the distribution.

### Coded but UNVERIFIED (pending the complimentary Analyst key)
- All Pro-mode paths: base `https://pro-api.coingecko.com/api/v3` (env
  `COINGECKO_API_BASE`), paths `/onchain/networks/solana/...`, header
  `x-cg-pro-api-key`. Shapes are assumed identical to GeckoTerminal (same API
  family) but have **not** been called with a real key yet.
- Pro `top_holders` response parsing (looks for per-holder `percentage`).

### Sample tokens (both verified live via the calls above, 2026-12-02)
- Established: **BONK** `DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263`
  — mint "no", freeze "no", top-10 40.58%, 1,020,936 holders.
  (JUP was checked first but its top-10 is 64.6%, which trips the >60% rule;
  BONK is the cleaner established sample. USDC has both authorities active.)
- Recent pump.fun: **Forge** `FF2VDBkM61ahMspg7CCMsq5f3ZC4PCqpHvLakixQpump`
  — launched on pump.fun 2026-12-01, top-10 70.61% (trips High risk),
  ~110 holders, largest pool ≈ $4.2k at verification time.

## Stage 1 — Server skeleton ✅ DONE
- `server.js` — zero-dependency `node:http` server. Routes: `/` (SPA),
  `/app.js`, `/style.css` (whitelisted static files), `/api/samples`,
  `/api/check/<address>` (JSON), `/check/<address>` (server-rendered shareable
  report). Base58 address validation (32–44 chars) → 400; unknown token → 404.
- `lib/config.js` — tiny built-in `.env` loader; `COINGECKO_API_KEY`,
  `COINGECKO_API_BASE` (default `https://pro-api.coingecko.com/api/v3`),
  `PORT` (default 3000). Key present → Pro mode (`/onchain` prefix,
  `x-cg-pro-api-key` header); no key → keyless GeckoTerminal mode.

## Stage 2 — Data layer ✅ DONE
- `lib/coingecko.js` — fetches token info, token price/supply, pools (largest by
  `reserve_in_usd`), and largest-pool trades. Trade `kind` is base-token
  relative (verified), so counts are inverted when the checked token is the
  quote token. Sub-call failures degrade to null fields ("unknown"), never a
  crashed report. `poolsKnown` distinguishes "no pool exists" from "pools call
  failed". Pro-only `top_holders` fallback implemented defensively (unverified).
- `lib/report.js` — assembles the report object; in-memory cache, 5 min/token.

## Stage 3 — Verdict engine ✅ DONE
- `lib/verdict.js` — rules exactly as in SPEC.md / README / UI "How this works":
  High risk = both authorities active, or top-10 > 60%, or liquidity < $5k,
  or pool < 24h old with liquidity < $25k. Caution = any single warn (one
  authority active, top-10 40–60%, liquidity $5k–$50k, pool < 7 days,
  sells > 65% of recent trades). Every flag is pass/warn/fail/unknown with a
  plain-language reason; unknown is excluded from weighting.

## Stage 4 — Frontend ✅ DONE
- `public/index.html` + `app.js` + `style.css` — no build step, mobile-first.
  Address form, two one-click sample tokens (BONK / Forge, from `/api/samples`),
  verdict badge with reasons, token basics, per-flag rows, Solscan + pool links,
  shareable `/check/<address>` link, "How this works", not-financial-advice
  note, Coingecko/GeckoTerminal attribution.

## Stage 5 — README + local end-to-end verification ✅ DONE
- `README.md` written: quick start (<2 min), env table, "How Coingecko API is
  used" (endpoint table), "How Solana is used", verdict rules, project layout.
- Local run verified 2026-12-02 (`node server.js`, keyless mode, port 3000):
  - `GET /` → 200; `/app.js`, `/style.css` → 200; `/api/samples` → both samples.
  - `GET /api/check/<BONK>` → 200, full live report. Verdict **Caution**
    (top-10 = 40.6% → warn band; authorities pass, liquidity $241.8k pass,
    pool age ~215 days pass, trades 174 buys / 126 sells pass).
  - `GET /api/check/<Forge>` → 200. Verdict **High risk** with three fails:
    top-10 = 70.6%, liquidity $4,159, pool 13h old with < $25k liquidity.
  - `GET /check/<Forge>` (SSR share page) → 200, renders the same report.
  - Unknown-path check with MCH (`3ed5...pump`): holder concentration rendered
    **unknown** (distribution not yet published for that token), as designed.
    Its trade-pressure flag also degraded to unknown during that run — the
    trades call hit the keyless rate limit mid-test (direct re-check of the
    same pool returned 200 with trades); the app degraded gracefully instead
    of failing, which is the intended behavior. The 5-min cache reduces this
    in real use, and Pro mode has far higher limits.
  - Errors: invalid address → 400; valid-but-untracked address → 404;
    second BONK call within 5 min → `cached: true`.

## Still unverified / TODO before submission
- [ ] Pro mode with the real Analyst key (paths, `x-cg-pro-api-key` header,
      `top_holders` fallback parsing) — re-run the two sample checks with the
      key set and confirm identical-or-better reports.
- [ ] Screenshots (2–4) for the submission README/listing.
- [ ] Demo video (≤3 min), live deployment URL, public GitHub repo.
- [ ] Stretch (only if time): Solana Actions endpoint (Blink) for the check.
