# PreSwap Check — Consumer track spec

**Track:** Superteam Earn / Coingecko "Long Tail: Consumer Apps"
**One-liner:** Paste a Solana token address, get a plain-language pre-buy safety report before you swap.

## User flow
1. User pastes a Solana token mint address (or picks a sample token).
2. App fetches Coingecko onchain data server-side (API key in env, never in client/committed code).
3. Report card shows:
   - Verdict badge: **Looks OK / Caution / High risk** — always with the reasons listed, never a bare score.
   - Token basics: name, symbol, price, market cap/FDV, total supply, holder count.
   - Safety flags (each shown as pass / warn / unknown — unknown stays unknown, never guessed):
     - Mint authority still active (can print more supply)
     - Freeze authority still active (can freeze wallets)
     - Top-10 holder concentration % (share of supply)
     - Largest pool liquidity (USD) and pool age (days since creation)
     - Recent trade pressure: buys vs sells in the latest trades window
   - Links out: token on Solscan, top pool.
4. Shareable report URL: /check/<address> renders the same report (server-rendered or SPA route).

## Data (Coingecko API, network `solana`) — verify each endpoint live during build
- Token info: `GET /onchain/networks/solana/tokens/{address}/info`
- Top holders: `GET /onchain/networks/solana/tokens/{address}/top_holders`
- Token pools: `GET /onchain/networks/solana/tokens/{address}/pools`
- Pool trades: `GET /onchain/networks/solana/pools/{pool_address}/trades`
- Fallback for any unavailable field: display "unknown" and exclude from verdict weighting; log it in PROGRESS.md.

## Verdict rules (transparent, shown in README + UI "How this works")
- High risk: mint authority active AND freeze authority active; or top-10 holders > 60%; or best-pool liquidity < $5k; or pool age < 24h with liquidity < $25k.
- Caution: any single warn (one authority active, top-10 40–60%, liquidity $5k–$50k, pool < 7 days, sells > 65% of recent trades).
- Looks OK: no warns. Verdict text must say "not financial advice; data can be incomplete".

## Tech
- Node 22, zero external dependencies (built-in http server + fetch). `npm start` runs it; README must let a judge run it in <2 min with only `COINGECKO_API_KEY` in `.env` (provide `.env.example`).
- In-memory cache (5 min per token) to respect rate limits.
- Static frontend (no build step), clean mobile-first design, Coingecko attribution wherever data is shown.
- Sample tokens wired in for one-click demo (one established token, one pump.fun token).

## Deliverables for submission
- Live demo URL, public GitHub repo, README (setup, "How Coingecko API is used", "How Solana is used", 2–4 screenshots), demo video ≤3 min.
- Stretch (only if core is done): Solana Actions endpoint so the check can run as a Blink.
