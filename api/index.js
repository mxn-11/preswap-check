'use strict';

// Vercel serverless entry point. vercel.json rewrites every non-static route
// to this function with the original path captured as ?__path=<path>; the
// function sees the rewrite destination as its URL, so restore the original
// path here before handing over to the same request handler that
// `npm start` serves locally. No adapter library needed — the app is a
// plain Node (req, res) handler.
const handler = require('../server');

module.exports = (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    const original = url.searchParams.get('__path');
    if (original !== null) {
      url.searchParams.delete('__path');
      const qs = url.searchParams.toString();
      req.url = '/' + original + (qs ? '?' + qs : '');
    }
  } catch {
    // If the URL cannot be parsed, fall through with it unchanged; the
    // handler will answer 404, which is the correct failure mode.
  }
  return handler(req, res);
};
