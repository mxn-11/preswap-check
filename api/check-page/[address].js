'use strict';

// Vercel function behind the rewrite /check/:address -> /api/check-page/:address
// (see vercel.json). Renders the shareable server-side report page.
const { handlers } = require('../../server');

module.exports = (req, res) => handlers.handleSsrCheck(res, req.query.address);
