'use strict';

// Data layer for Coingecko onchain data (Solana).
//
// Two modes, same response shapes:
//  - Pro mode (COINGECKO_API_KEY set): base = COINGECKO_API_BASE
//    (default https://pro-api.coingecko.com/api/v3), paths prefixed with
//    /onchain, auth header `x-cg-pro-api-key`.
//  - Keyless mode: public GeckoTerminal API
//    (https://api.geckoterminal.com/api/v2), no key. The per-holder
//    top_holders endpoint returns 401 here (verified 2026-12-02), so it is
//    only attempted in Pro mode; top-10 concentration comes from the token
//    info holder distribution, which is available in both modes.

const config = require('./config');

const NETWORK = 'solana';

class UpstreamError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

async function apiGet(pathname) {
  const url = `${config.baseUrl}${config.pathPrefix}${pathname}`;
  const headers = { Accept: 'application/json' };
  if (config.hasKey) headers['x-cg-pro-api-key'] = config.apiKey;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.upstreamTimeoutMs);
  let res;
  try {
    res = await fetch(url, { headers, signal: controller.signal });
  } catch (err) {
    throw new UpstreamError(`Could not reach the Coingecko API (${err.message})`, 502);
  } finally {
    clearTimeout(timer);
  }

  if (res.status === 404) return null;
  if (!res.ok) {
    throw new UpstreamError(`Coingecko API returned HTTP ${res.status} for ${pathname}`, 502);
  }
  return res.json();
}

function num(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = typeof value === 'number' ? value : parseFloat(value);
  return Number.isFinite(n) ? n : null;
}

// "yes" / "no" from the API -> true / false / null (unknown).
function authority(value) {
  if (value === 'yes') return true;
  if (value === 'no') return false;
  return null;
}

/**
 * Fetch everything the report needs for one token mint address.
 * Returns null when the token does not exist upstream.
 * Individual sub-failures degrade to null fields (rendered as "unknown"),
 * never to a crashed report.
 */
async function fetchTokenData(address) {
  const infoJson = await apiGet(`/networks/${NETWORK}/tokens/${address}/info`);
  if (!infoJson || !infoJson.data) return null;
  const info = infoJson.data.attributes || {};

  // The remaining calls are independent; tolerate individual failures.
  const settle = (p) => p.catch(() => null);
  const [tokenJson, poolsJson] = await Promise.all([
    settle(apiGet(`/networks/${NETWORK}/tokens/${address}`)),
    settle(apiGet(`/networks/${NETWORK}/tokens/${address}/pools`)),
  ]);

  const tokenAttrs = (tokenJson && tokenJson.data && tokenJson.data.attributes) || {};

  // Pick the largest pool by USD reserves. `poolsKnown` distinguishes
  // "the token has no pool" (fetch succeeded, empty list) from "the pools
  // call failed" (liquidity is then unknown, not zero).
  let pool = null;
  const poolsKnown = !!(poolsJson && Array.isArray(poolsJson.data));
  const poolList = (poolsJson && poolsJson.data) || [];
  for (const p of poolList) {
    const a = p.attributes || {};
    const rel = p.relationships || {};
    const liquidityUsd = num(a.reserve_in_usd);
    const candidate = {
      address: a.address,
      name: a.name || null,
      dex: (rel.dex && rel.dex.data && rel.dex.data.id) || null,
      liquidityUsd,
      createdAt: a.pool_created_at || null,
      baseTokenId: (rel.base_token && rel.base_token.data && rel.base_token.data.id) || null,
      quoteTokenId: (rel.quote_token && rel.quote_token.data && rel.quote_token.data.id) || null,
    };
    if (!pool || (candidate.liquidityUsd || 0) > (pool.liquidityUsd || 0)) pool = candidate;
  }

  // Recent trades on the largest pool, counted from the checked token's
  // perspective. The API's `kind` is relative to the pool's BASE token, so
  // counts are inverted when the checked token is the quote token.
  let trades = null;
  if (pool && pool.address) {
    const tradesJson = await settle(
      apiGet(`/networks/${NETWORK}/pools/${pool.address}/trades`)
    );
    const list = (tradesJson && tradesJson.data) || [];
    if (list.length > 0) {
      let buys = 0;
      let sells = 0;
      const tokenIsBase = pool.baseTokenId === `${NETWORK}_${address}`;
      const tokenIsQuote = pool.quoteTokenId === `${NETWORK}_${address}`;
      for (const t of list) {
        const kind = t.attributes && t.attributes.kind;
        if (kind !== 'buy' && kind !== 'sell') continue;
        let effective = kind;
        if (tokenIsQuote && !tokenIsBase) effective = kind === 'buy' ? 'sell' : 'buy';
        if (effective === 'buy') buys += 1;
        else sells += 1;
      }
      trades = { buys, sells, total: buys + sells };
    }
  }

  // Holder concentration: distribution from token info (both modes).
  const holders = info.holders || {};
  const distribution = holders.distribution_percentage || {};
  let top10Pct = num(distribution.top_10);

  // Pro-only fallback: per-holder list. Coded defensively against the
  // documented shape (data[].attributes.percentage); UNVERIFIED until a real
  // Analyst key is available. Keyless mode never calls it (verified 401).
  if (top10Pct === null && config.hasKey) {
    const thJson = await settle(
      apiGet(`/networks/${NETWORK}/tokens/${address}/top_holders`)
    );
    const list = (thJson && thJson.data) || [];
    if (Array.isArray(list) && list.length > 0) {
      const pcts = list.slice(0, 10).map((h) => num(h.attributes && h.attributes.percentage));
      if (pcts.every((p) => p !== null)) {
        top10Pct = pcts.reduce((sum, p) => sum + p, 0);
      }
    }
  }

  return {
    address,
    name: info.name || tokenAttrs.name || null,
    symbol: info.symbol || null,
    imageUrl: info.image_url || null,
    decimals: typeof info.decimals === 'number' ? info.decimals : null,
    priceUsd: num(tokenAttrs.price_usd),
    marketCapUsd: num(tokenAttrs.market_cap_usd),
    fdvUsd: num(tokenAttrs.fdv_usd),
    totalSupply: num(tokenAttrs.normalized_total_supply),
    holderCount: typeof holders.count === 'number' ? holders.count : num(holders.count),
    top10Pct,
    mintAuthorityActive: authority(info.mint_authority),
    freezeAuthorityActive: authority(info.freeze_authority),
    pool,
    poolsKnown,
    trades,
  };
}

module.exports = { fetchTokenData, UpstreamError };
