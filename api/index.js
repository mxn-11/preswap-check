'use strict';

// Health/info endpoint (GET /api/index.js). The app's real routes are
// served by the sibling function files (check/[address].js, samples.js,
// check-page/[address].js) and by the static public/ directory.
module.exports = (req, res) => {
  res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify({ ok: true, app: "preswap-check", v: 3 }));
};
