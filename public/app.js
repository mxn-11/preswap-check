'use strict';

// Client-side rendering of the report card. The server renders the identical
// structure for shareable /check/<address> pages (see lib/render.js) — keep
// the two in sync when editing markup.

const STATUS_ICON = { pass: '✓', warn: '!', fail: '✕', unknown: '?' };
const STATUS_WORD = { pass: 'Pass', warn: 'Warning', fail: 'Fail', unknown: 'Unknown' };

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmtUsd(n) {
  if (n === null || n === undefined || !Number.isFinite(n)) return 'Unknown';
  if (n >= 1_000_000_000) return `$${(n / 1_000_000_000).toFixed(2)}B`;
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(1)}k`;
  return `$${n.toFixed(2)}`;
}

function fmtPrice(n) {
  if (n === null || n === undefined || !Number.isFinite(n)) return 'Unknown';
  if (n >= 1) return `$${n.toLocaleString('en-US', { maximumFractionDigits: 4 })}`;
  if (n >= 0.01) return `$${n.toFixed(4)}`;
  return `$${Number(n.toPrecision(4))}`;
}

function fmtNumber(n) {
  if (n === null || n === undefined || !Number.isFinite(n)) return 'Unknown';
  return Math.round(n).toLocaleString('en-US');
}

function fmtSupply(n) {
  if (n === null || n === undefined || !Number.isFinite(n) || n === 0) return 'Unknown';
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(2)}B`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  return n.toLocaleString('en-US', { maximumFractionDigits: 2 });
}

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

const form = document.getElementById('check-form');
const input = document.getElementById('address-input');
const statusEl = document.getElementById('status');
const resultEl = document.getElementById('result');
const checkBtn = document.getElementById('check-btn');

async function runCheck(address) {
  const addr = (address || '').trim();
  if (!addr) return;
  input.value = addr;
  statusEl.textContent = 'Fetching live onchain data…';
  resultEl.innerHTML = '';
  checkBtn.disabled = true;
  try {
    const res = await fetch(`/api/check/${encodeURIComponent(addr)}`);
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      statusEl.textContent = body.error || `Request failed (HTTP ${res.status}).`;
      return;
    }
    statusEl.textContent = '';
    resultEl.innerHTML = reportCardHtml(body);
    history.replaceState(null, '', `/check/${encodeURIComponent(addr)}`);
  } catch {
    statusEl.textContent = 'Could not reach the server. Is it still running?';
  } finally {
    checkBtn.disabled = false;
  }
}

form.addEventListener('submit', (e) => {
  e.preventDefault();
  runCheck(input.value);
});

// Sample tokens (one-click demo).
fetch('/api/samples')
  .then((r) => r.json())
  .then(({ samples }) => {
    const wrap = document.getElementById('sample-buttons');
    for (const s of samples || []) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sample-btn';
      btn.textContent = s.label;
      btn.addEventListener('click', () => runCheck(s.address));
      wrap.appendChild(btn);
    }
  })
  .catch(() => {});

// If the page was opened via a /check/<address> path in SPA context, prefill.
// (Normally /check/<address> is server-rendered; this covers manual edits.)
const pathMatch = location.pathname.match(/^\/check\/(.+)$/);
if (pathMatch && !document.querySelector('.report')) {
  runCheck(decodeURIComponent(pathMatch[1]));
}
