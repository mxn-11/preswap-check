'use strict';

// Vercel function for GET /api/samples (the home page's sample tokens).
const { handlers } = require('../server');

module.exports = (req, res) => handlers.handleSamples(res);
