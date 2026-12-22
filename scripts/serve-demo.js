// Rebuilds the demo and serves it locally with sample data only.
// Your real data in data/tracker.db is never opened.
const path = require('node:path');
const express = require('express');
require('./build-demo');

const PORT = process.env.PORT || 4000;
express()
  .use(express.static(path.join(__dirname, '..', 'docs')))
  .listen(PORT, () => console.log(`Demo running at http://localhost:${PORT}`));
