# PreSwap Check

**Paste a Solana token address, get a plain-language pre-buy safety report before you swap.**

PreSwap Check reads live onchain data from the Coingecko API and turns it into a
report anyone can understand: a verdict (**Looks OK / Caution / High risk**) that
always lists its reasons, the token's basics, and six transparent safety checks —
mint authority, freeze authority, top-10 holder concentration, largest-pool
liquidity, pool age, and recent buy/sell pressure. Checks that cannot be
verified are shown as **unknown**, never guessed.

Built for the Superteam Earn × Coingecko "Long Tail" hackathon, Consumer track.

> This tool is not financial advice. Onchain data can be incomplete or change
> at any time — always do your own research before buying any token.

## Screenshots

![Home — paste a token address or try a sample](docs/screenshots/PreSwap%20home.png)

![Report for BONK — verdict: Caution (top-10 holders 40.6%)](docs/screenshots/PreSwap%20BONK%20report.png)

![Report for a 13-hour-old pump.fun token — verdict: High risk](docs/screenshots/PreSwap%20Forge%20report.png)

## Quick start (under 2 minutes)

Requires Node.js 20+ (developed on Node 22/24). No dependencies, no build step.

```bash
git clone <this repo>
cd preswap-check
cp .env.example .env        # then paste your Coingecko API key into .env
npm start
```

Open http://localhost:3000, paste any Solana token mint address (or click a
sample token), and read the report. Every report also lives at a shareable URL:
`http://localhost:3000/check/<address>`.

**No API key?** The app still runs: without `COINGECKO_API_KEY` it falls back
to the public [GeckoTerminal](https://www.geckoterminal.com) API, which serves
the same Coingecko onchain data family without a key (rate limits are lower,
and the Pro-only per-holder list is skipped — top-10 concentration still works
via token info). With a key, set:

| Variable | Purpose |
| --- | --- |
| `COINGECKO_API_KEY` | Your Coingecko Pro/Analyst API key. Sent as the `x-cg-pro-api-key` header, server-side only. Never commit it. |
| `COINGECKO_API_BASE` | API base URL. Default `https://pro-api.coingecko.com/api/v3`. |
| `PORT` | Port to listen on. Default `3000`. |

## How Coingecko API is used

All calls happen server-side (`lib/coingecko.js`), against the onchain
endpoints for network `solana`:

| Endpoint | Used for |
| --- | --- |
| `GET /onchain/networks/solana/tokens/{address}/info` | Name, symbol, image, **mint authority**, **freeze authority**, **holder count** and **top-10 holder distribution %** |
| `GET /onchain/networks/solana/tokens/{address}` | Live price, market cap, FDV, total supply |
| `GET /onchain/networks/solana/tokens/{address}/pools` | Largest pool by USD reserves: liquidity and pool creation date (age) |
| `GET /onchain/networks/solana/pools/{pool_address}/trades` | Recent buy vs sell pressure in the largest pool |
| `GET /onchain/networks/solana/tokens/{address}/top_holders` | Pro-only fallback for top-10 concentration if token info lacks the distribution |

In keyless development mode the same calls go to the GeckoTerminal public API
(`https://api.geckoterminal.com/api/v2/networks/solana/...`), which mirrors
these endpoints and response shapes. Reports are cached in memory for
5 minutes per token to respect rate limits.

Data by Coingecko — see the [Coingecko attribution guide](https://brand.coingecko.com).

## How Solana is used

- The product is entirely about **Solana tokens**: the user pastes a Solana
  mint address (validated as base58), and every data point describes Solana
  onchain state — SPL mint/freeze authorities, holder distribution, and
  liquidity pools on Solana DEXes (pump.fun, Meteora, Raydium, Orca, …).
- Trade direction is computed against Solana pool structure: the API reports
  trade `kind` relative to a pool's base token, so counts are inverted when
  the checked token is the pool's quote token.
- Reports link out to the token on [Solscan](https://solscan.io) and to the
  largest pool, so users can keep verifying onchain themselves.

## How the verdict works

There is no hidden score. The rules are exactly these (also shown in the app):

- **High risk** — mint **and** freeze authority both still active; **or**
  top-10 holders > 60% of supply; **or** largest-pool liquidity < $5,000;
  **or** largest pool < 24 hours old with liquidity < $25,000.
- **Caution** — any single warning: one authority still active; top-10 holders
  at 40–60%; largest pool at $5,000–$50,000; pool younger than 7 days; or
  sells > 65% of recent trades.
- **Looks OK** — no check warns.
- **Unknown** checks are displayed as unknown and excluded from the verdict.

## Project layout

```
server.js          HTTP server (node:http, zero dependencies)
lib/config.js      Env loading (.env) and API mode selection
lib/coingecko.js   Coingecko onchain data layer (Pro + keyless modes)
lib/verdict.js     The verdict rules above, one flag at a time
lib/report.js      Report assembly + 5-minute in-memory cache + sample tokens
lib/render.js      Server-side rendering for shareable /check/<address> pages
public/            Static frontend (no build step): index.html, app.js, style.css
PROGRESS.md        Build log: what was verified live vs coded-but-unverified
SPEC.md            Original product spec
```

## Notes for judges

- `npm start` is the only command needed. Try the two built-in sample tokens:
  **BONK** (established; verdict Caution on holder concentration) and **Forge**
  (a recent pump.fun launch; verdict High risk).
- API responses for a report are also available as JSON at
  `/api/check/<address>`.
