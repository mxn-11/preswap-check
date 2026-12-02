'use strict';

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmtUsd(n, digits = 2) {
  if (n === null || n === undefined || !Number.isFinite(n)) return 'Unknown';
  if (n >= 1_000_000_000) return `$${(n / 1_000_000_000).toFixed(2)}B`;
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(1)}k`;
  return `$${n.toFixed(digits)}`;
}

function fmtPrice(n) {
  if (n === null || n === undefined || !Number.isFinite(n)) return 'Unknown';
  if (n >= 1) return `$${n.toLocaleString('en-US', { maximumFractionDigits: 4 })}`;
  if (n >= 0.01) return `$${n.toFixed(4)}`;
  // Tiny prices: show up to 8 significant decimals.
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

module.exports = { esc, fmtUsd, fmtPrice, fmtNumber, fmtSupply };
