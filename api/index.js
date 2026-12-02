'use strict';

// Vercel serverless entry point: every route is rewritten to this function
// (see vercel.json), and the same request handler that `npm start` serves
// locally handles it. No adapter or extra dependency is needed because the
// app is a plain Node (req, res) handler.
module.exports = require('../server');
