'use strict';

// Verdict engine — the rules are exactly the ones published in the README
// and in the UI's "How this works" section. Every flag is one of:
// pass | warn | fail | unknown. Unknown is never guessed and never counted.

const DAY_MS = 24 * 60 * 60 * 1000;

function fmtUsd(n) {
  if (n === null || n === undefined) return 'unknown';
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(1)}k`;
  return `$${n.toFixed(2)}`;
}

function fmtPct(n) {
  return `${Math.round(n * 10) / 10}%`;
}

function fmtAge(days) {
  if (days < 1) return `${Math.max(1, Math.round(days * 24))} hours`;
  if (days < 30) return `${Math.round(days * 10) / 10} days`;
  if (days < 365) return `${Math.round(days / 30.44)} months`;
  return `${Math.round((days / 365.25) * 10) / 10} years`;
}

function evaluate(data, now = Date.now()) {
  const flags = [];

  // --- Mint authority -------------------------------------------------------
  if (data.mintAuthorityActive === null) {
    flags.push({
      id: 'mintAuthority',
      label: 'Mint authority',
      status: 'unknown',
      detail: 'Could not verify whether the creator can still mint new tokens.',
    });
  } else if (data.mintAuthorityActive) {
    flags.push({
      id: 'mintAuthority',
      label: 'Mint authority',
      status: 'warn',
      detail:
        'Still active — whoever controls it can create new tokens and dilute your share of the supply.',
    });
  } else {
    flags.push({
      id: 'mintAuthority',
      label: 'Mint authority',
      status: 'pass',
      detail: 'Renounced — nobody can create new tokens; the supply cannot be inflated.',
    });
  }

  // --- Freeze authority -----------------------------------------------------
  if (data.freezeAuthorityActive === null) {
    flags.push({
      id: 'freezeAuthority',
      label: 'Freeze authority',
      status: 'unknown',
      detail: 'Could not verify whether wallets holding this token can be frozen.',
    });
  } else if (data.freezeAuthorityActive) {
    flags.push({
      id: 'freezeAuthority',
      label: 'Freeze authority',
      status: 'warn',
      detail:
        'Still active — whoever controls it can freeze your wallet so you cannot sell or move this token.',
    });
  } else {
    flags.push({
      id: 'freezeAuthority',
      label: 'Freeze authority',
      status: 'pass',
      detail: 'Renounced — nobody can freeze your wallet or block you from selling.',
    });
  }

  // --- Top-10 holder concentration ------------------------------------------
  if (data.top10Pct === null) {
    flags.push({
      id: 'holderConcentration',
      label: 'Top-10 holder concentration',
      status: 'unknown',
      detail: 'Holder distribution is not available for this token yet, so concentration could not be checked.',
    });
  } else if (data.top10Pct > 60) {
    flags.push({
      id: 'holderConcentration',
      label: 'Top-10 holder concentration',
      status: 'fail',
      detail: `The 10 largest wallets hold ${fmtPct(data.top10Pct)} of the supply — if a few of them sell, the price can collapse.`,
    });
  } else if (data.top10Pct >= 40) {
    flags.push({
      id: 'holderConcentration',
      label: 'Top-10 holder concentration',
      status: 'warn',
      detail: `The 10 largest wallets hold ${fmtPct(data.top10Pct)} of the supply — fairly concentrated; large sells would move the price hard.`,
    });
  } else {
    flags.push({
      id: 'holderConcentration',
      label: 'Top-10 holder concentration',
      status: 'pass',
      detail: `The 10 largest wallets hold ${fmtPct(data.top10Pct)} of the supply — reasonably spread out.`,
    });
  }

  // --- Largest pool liquidity -------------------------------------------------
  const pool = data.pool;
  const liquidity = pool ? pool.liquidityUsd : null;
  if (!data.poolsKnown) {
    flags.push({
      id: 'liquidity',
      label: 'Largest pool liquidity',
      status: 'unknown',
      detail: 'Pool data could not be loaded, so liquidity could not be checked.',
    });
  } else if (!pool) {
    flags.push({
      id: 'liquidity',
      label: 'Largest pool liquidity',
      status: 'fail',
      detail: 'No trading pool was found for this token — there is effectively nowhere to buy or sell it.',
    });
  } else if (liquidity === null) {
    flags.push({
      id: 'liquidity',
      label: 'Largest pool liquidity',
      status: 'unknown',
      detail: 'The largest pool exists but its liquidity value is not reported.',
    });
  } else if (liquidity < 5000) {
    flags.push({
      id: 'liquidity',
      label: 'Largest pool liquidity',
      status: 'fail',
      detail: `The largest pool holds only ${fmtUsd(liquidity)} — extremely thin. Even a small sell can crash the price, and you may not be able to exit.`,
    });
  } else if (liquidity <= 50000) {
    flags.push({
      id: 'liquidity',
      label: 'Largest pool liquidity',
      status: 'warn',
      detail: `The largest pool holds ${fmtUsd(liquidity)} — thin liquidity, so expect big price swings and slippage on anything but tiny trades.`,
    });
  } else {
    flags.push({
      id: 'liquidity',
      label: 'Largest pool liquidity',
      status: 'pass',
      detail: `The largest pool holds ${fmtUsd(liquidity)} — enough depth for normal-sized trades.`,
    });
  }

  // --- Pool age ---------------------------------------------------------------
  const createdMs = pool && pool.createdAt ? Date.parse(pool.createdAt) : NaN;
  const ageDays = Number.isFinite(createdMs) ? (now - createdMs) / DAY_MS : null;
  if (!pool || ageDays === null) {
    flags.push({
      id: 'poolAge',
      label: 'Pool age',
      status: 'unknown',
      detail: 'The creation date of the largest pool is not available.',
    });
  } else if (ageDays < 1 && liquidity !== null && liquidity < 25000) {
    flags.push({
      id: 'poolAge',
      label: 'Pool age',
      status: 'fail',
      detail: `The largest pool is less than a day old (${fmtAge(ageDays)}) and holds under $25k — brand-new pools like this are where most rug pulls happen.`,
    });
  } else if (ageDays < 7) {
    flags.push({
      id: 'poolAge',
      label: 'Pool age',
      status: 'warn',
      detail: `The largest pool is only ${fmtAge(ageDays)} old — it has not yet survived a full week of trading.`,
    });
  } else {
    flags.push({
      id: 'poolAge',
      label: 'Pool age',
      status: 'pass',
      detail: `The largest pool has been trading for ${fmtAge(ageDays)}.`,
    });
  }

  // --- Recent trade pressure ----------------------------------------------------
  if (!data.trades || data.trades.total === 0) {
    flags.push({
      id: 'tradePressure',
      label: 'Recent trade pressure',
      status: 'unknown',
      detail: 'No recent trades were available for the largest pool.',
    });
  } else {
    const sellPct = (data.trades.sells / data.trades.total) * 100;
    if (sellPct > 65) {
      flags.push({
        id: 'tradePressure',
        label: 'Recent trade pressure',
        status: 'warn',
        detail: `${fmtPct(sellPct)} of the last ${data.trades.total} trades in the largest pool were sells — people are heading for the exit right now.`,
      });
    } else {
      flags.push({
        id: 'tradePressure',
        label: 'Recent trade pressure',
        status: 'pass',
        detail: `Buys and sells are balanced in the last ${data.trades.total} trades (${data.trades.buys} buys / ${data.trades.sells} sells).`,
      });
    }
  }

  // --- Verdict ------------------------------------------------------------------
  const fails = flags.filter((f) => f.status === 'fail');
  const warns = flags.filter((f) => f.status === 'warn');
  const bothAuthorities = data.mintAuthorityActive === true && data.freezeAuthorityActive === true;

  let level;
  let label;
  const reasons = [];

  if (fails.length > 0 || bothAuthorities) {
    level = 'high';
    label = 'High risk';
    if (bothAuthorities) {
      reasons.push(
        'Both the mint and freeze authorities are still active — the creator can print new tokens AND freeze your wallet. That combination is a high-risk red flag on its own.'
      );
    }
    for (const f of fails) reasons.push(f.detail);
    for (const f of warns) reasons.push(f.detail);
  } else if (warns.length > 0) {
    level = 'caution';
    label = 'Caution';
    for (const f of warns) reasons.push(f.detail);
  } else if (flags.every((f) => f.status === 'unknown')) {
    level = 'caution';
    label = 'Caution';
    reasons.push(
      'None of the safety signals could be verified for this token — treat it as completely unvetted.'
    );
  } else {
    level = 'ok';
    label = 'Looks OK';
    reasons.push('None of the checks below raised a warning for this token right now.');
  }

  return {
    flags,
    verdict: { level, label, reasons },
    poolAgeDays: ageDays,
  };
}

module.exports = { evaluate };
