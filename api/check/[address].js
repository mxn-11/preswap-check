'use strict';

// Vercel function for GET /api/check/<address> (JSON report).
const { handlers } = require('../../server');

module.exports = (req, res) => handlers.handleApiCheck(res, req.query.address);
