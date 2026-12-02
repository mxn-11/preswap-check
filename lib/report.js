'use strict';

const config = require('./config');
const { fetchTokenData } = require('./coingecko');
const { evaluate } = require('./verdict');

const SAMPLE_TOKENS = [
  {
    address: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
    label: 'BONK — established Solana token',
  },
  {
    address: 'FF2VDBkM61ahMspg7CCMsq5f3ZC4PCqpHvLakixQpump',
    label: 'Forge — recent pump.fun launch',
  },
];

// In-memory cache, 5 minutes per token (spec: respect rate limits).
const cache = new Map();

async function buildReport(address) {
  const hit = cache.get(address);
  if (hit && Date.now() - hit.ts < config.cacheTtlMs) {
    return { ...hit.report, cached: true };
  }

  const data = await fetchTokenData(address);
  if (!data) return null;

  const { flags, verdict, poolAgeDays } = evaluate(data);

  const report = {
    address,
    token: {
      name: data.name,
      symbol: data.symbol,
      imageUrl: data.imageUrl,
      priceUsd: data.priceUsd,
      marketCapUsd: data.marketCapUsd,
      fdvUsd: data.fdvUsd,
      totalSupply: data.totalSupply,
      holderCount: data.holderCount,
    },
    flags,
    verdict,
    pool: data.pool
      ? {
          address: data.pool.address,
          name: data.pool.name,
          dex: data.pool.dex,
          liquidityUsd: data.pool.liquidityUsd,
          createdAt: data.pool.createdAt,
          ageDays: poolAgeDays,
          url: `https://www.geckoterminal.com/solana/pools/${data.pool.address}`,
        }
      : null,
    trades: data.trades,
    links: {
      solscan: `https://solscan.io/token/${address}`,
    },
    dataMode: config.dataMode,
    fetchedAt: new Date().toISOString(),
    cached: false,
  };

  cache.set(address, { ts: Date.now(), report });
  return report;
}

module.exports = { buildReport, SAMPLE_TOKENS };
