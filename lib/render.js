'use strict';

// Server-side rendering for the shareable /check/<address> page.
// The SPA (public/app.js) renders the same structure client-side from the
// JSON API; keep the two in sync when editing markup.

const { esc, fmtUsd, fmtPrice, fmtNumber, fmtSupply } = require('./format');

const STATUS_ICON = { pass: '✓', warn: '!', fail: '✕', unknown: '?' };
const STATUS_WORD = { pass: 'Pass', warn: 'Warning', fail: 'Fail', unknown: 'Unknown' };

const HOW_IT_WORKS = `
<section class="how">
  <h2>How this works</h2>
  <p>PreSwap Check reads live onchain data from the Coingecko API and applies a
  small set of transparent rules. There is no hidden score — every verdict lists
  its reasons.</p>
  <ul>
    <li><strong>High risk</strong> if the mint <em>and</em> freeze authorities are both still
    active, or the top 10 wallets hold more than 60% of supply, or the largest
    pool holds under $5,000, or the largest pool is under a day old with under
    $25,000 of liquidity.</li>
    <li><strong>Caution</strong> if any single check warns: one authority still active,
    top-10 holders at 40–60%, largest pool at $5k–$50k, pool younger than
    7 days, or sells making up more than 65% of recent trades.</li>
    <li><strong>Looks OK</strong> if no check warns. Checks that cannot be verified are
    shown as <em>unknown</em> and never guessed or counted.</li>
  </ul>
  <p class="fineprint">This tool is not financial advice. Onchain data can be
  incomplete or change at any time — always do your own research before buying
  any token.</p>
  <p class="attribution">Data powered by
  <a href="https://www.coingecko.com" target="_blank" rel="noopener">Coingecko</a> /
  <a href="https://www.geckoterminal.com" target="_blank" rel="noopener">GeckoTerminal</a>.</p>
</section>`;

function reportCardHtml(r) {
  const t = r.token;
  const flagRows = r.flags
    .map(
      (f) => `
      <li class="flag flag-${f.status}">
        <span class="flag-icon" aria-hidden="true">${STATUS_ICON[f.status]}</span>
        <div class="flag-body">
          <div class="flag-head">
            <span class="flag-label">${esc(f.label)}</span>
            <span class="flag-status">${STATUS_WORD[f.status]}</span>
          </div>
          <p class="flag-detail">${esc(f.detail)}</p>
        </div>
      </li>`
    )
    .join('');

  const reasonItems = r.verdict.reasons.map((x) => `<li>${esc(x)}</li>`).join('');

  const poolBlock = r.pool
    ? `<p class="links">Largest pool:
        <a href="${esc(r.pool.url)}" target="_blank" rel="noopener">${esc(r.pool.name || r.pool.address)}</a>
        ${r.pool.dex ? ` on ${esc(r.pool.dex)}` : ''} · ${fmtUsd(r.pool.liquidityUsd)} liquidity</p>`
    : '';

  return `
<article class="report">
  <header class="report-head">
    ${t.imageUrl ? `<img class="token-img" src="${esc(t.imageUrl)}" alt="" width="44" height="44">` : ''}
    <div>
      <h2 class="token-name">${esc(t.name || 'Unknown token')} ${t.symbol ? `<span class="token-symbol">${esc(t.symbol)}</span>` : ''}</h2>
      <p class="token-address">${esc(r.address)}</p>
    </div>
  </header>

  <div class="verdict verdict-${r.verdict.level}">
    <span class="verdict-label">${esc(r.verdict.label)}</span>
    <ul class="verdict-reasons">${reasonItems}</ul>
    <p class="verdict-note">Not financial advice — data can be incomplete or change at any time.</p>
  </div>

  <dl class="basics">
    <div><dt>Price</dt><dd>${fmtPrice(t.priceUsd)}</dd></div>
    <div><dt>Market cap</dt><dd>${fmtUsd(t.marketCapUsd)}</dd></div>
    <div><dt>FDV</dt><dd>${fmtUsd(t.fdvUsd)}</dd></div>
    <div><dt>Total supply</dt><dd>${fmtSupply(t.totalSupply)}${t.symbol ? ` ${esc(t.symbol)}` : ''}</dd></div>
    <div><dt>Holders</dt><dd>${fmtNumber(t.holderCount)}</dd></div>
  </dl>

  <h3 class="flags-title">Safety checks</h3>
  <ul class="flags">${flagRows}</ul>

  ${poolBlock}
  <p class="links">View token on
    <a href="${esc(r.links.solscan)}" target="_blank" rel="noopener">Solscan</a>
    · <a href="/check/${esc(r.address)}">Shareable link to this report</a></p>
  <p class="fetched">Data fetched ${esc(r.fetchedAt)}${r.cached ? ' (cached)' : ''} · Source: Coingecko onchain API</p>
</article>`;
}

function pageHtml({ title, bodyContent }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<link rel="stylesheet" href="/style.css">
</head>
<body>
<main class="container">
  <header class="site-head">
    <a class="brand" href="/">PreSwap Check</a>
    <p class="tagline">Paste a Solana token address. Get a plain-language safety report <em>before</em> you swap.</p>
  </header>
  ${bodyContent}
  ${HOW_IT_WORKS}
</main>
</body>
</html>`;
}

function reportPageHtml(report) {
  const name = report.token.name || report.token.symbol || 'Token';
  return pageHtml({
    title: `${name} — PreSwap Check`,
    bodyContent: reportCardHtml(report),
  });
}

function messagePageHtml(title, message) {
  return pageHtml({
    title,
    bodyContent: `<article class="report"><h2>${esc(title)}</h2><p>${esc(message)}</p><p class="links"><a href="/">Run another check</a></p></article>`,
  });
}

module.exports = { reportPageHtml, messagePageHtml, reportCardHtml, HOW_IT_WORKS };
