'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const config = require('./lib/config');
const { buildReport, SAMPLE_TOKENS } = require('./lib/report');
const { UpstreamError } = require('./lib/coingecko');
const { reportPageHtml, messagePageHtml } = require('./lib/render');

const PUBLIC_DIR = path.join(__dirname, 'public');
const STATIC_FILES = {
  '/': { file: 'index.html', type: 'text/html; charset=utf-8' },
  '/index.html': { file: 'index.html', type: 'text/html; charset=utf-8' },
  '/app.js': { file: 'app.js', type: 'text/javascript; charset=utf-8' },
  '/style.css': { file: 'style.css', type: 'text/css; charset=utf-8' },
};

// Solana mint addresses are base58, 32–44 chars.
const ADDRESS_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(body);
}

function sendHtml(res, status, html) {
  res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(html);
}

function handleSamples(res) {
  return sendJson(res, 200, { samples: SAMPLE_TOKENS });
}

async function handleApiCheck(res, address) {
  if (!ADDRESS_RE.test(address)) {
    return sendJson(res, 400, {
      error: 'That does not look like a Solana token address (base58, 32–44 characters).',
    });
  }
  try {
    const report = await buildReport(address);
    if (!report) {
      return sendJson(res, 404, {
        error: 'Token not found. Check the address — it may be brand new or not tracked yet.',
      });
    }
    return sendJson(res, 200, report);
  } catch (err) {
    if (err instanceof UpstreamError) return sendJson(res, err.status, { error: err.message });
    console.error(err);
    return sendJson(res, 500, { error: 'Something went wrong while building the report.' });
  }
}

async function handleSsrCheck(res, address) {
  if (!ADDRESS_RE.test(address)) {
    return sendHtml(
      res,
      400,
      messagePageHtml('Invalid address', 'That does not look like a Solana token address (base58, 32–44 characters).')
    );
  }
  try {
    const report = await buildReport(address);
    if (!report) {
      return sendHtml(
        res,
        404,
        messagePageHtml('Token not found', 'This token could not be found. It may be brand new or not tracked yet.')
      );
    }
    return sendHtml(res, 200, reportPageHtml(report));
  } catch (err) {
    console.error(err);
    return sendHtml(
      res,
      502,
      messagePageHtml('Data unavailable', 'The Coingecko API could not be reached just now. Please try again in a moment.')
    );
  }
}

async function requestHandler(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const pathname = url.pathname;

  try {
    if (req.method !== 'GET') {
      return sendJson(res, 405, { error: 'Method not allowed' });
    }

    if (pathname === '/api/samples') {
      return handleSamples(res);
    }

    const apiMatch = pathname.match(/^\/api\/check\/(.+)$/);
    if (apiMatch) return await handleApiCheck(res, decodeURIComponent(apiMatch[1]));

    const pageMatch = pathname.match(/^\/check\/(.+)$/);
    if (pageMatch) return await handleSsrCheck(res, decodeURIComponent(pageMatch[1]));

    const staticEntry = STATIC_FILES[pathname];
    if (staticEntry) {
      const filePath = path.join(PUBLIC_DIR, staticEntry.file);
      const content = await fs.promises.readFile(filePath);
      res.writeHead(200, { 'Content-Type': staticEntry.type });
      return res.end(content);
    }

    return sendHtml(res, 404, messagePageHtml('Not found', 'This page does not exist.'));
  } catch (err) {
    console.error(err);
    return sendJson(res, 500, { error: 'Internal server error' });
  }
}

// Exported for serverless hosting (see the api/ directory for Vercel: each
// route is a small function file delegating to the handlers below). When run
// directly (`npm start`), the same handlers serve on a plain HTTP server.
module.exports = requestHandler;
module.exports.handlers = { handleApiCheck, handleSsrCheck, handleSamples };

if (require.main === module) {
  const server = http.createServer(requestHandler);
  server.listen(config.port, () => {
    console.log(`PreSwap Check running at http://localhost:${config.port}`);
    console.log(`Data mode: ${config.dataMode} (base: ${config.baseUrl})`);
  });
}
