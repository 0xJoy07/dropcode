const express = require('express');
const { PUBLIC_DIR, MAX_FILE_SIZE, TEMPORARY_STORAGE } = require('./config');
const { loadData } = require('./shared/dataStore');
const { cleanupExpiredShares } = require('./shared/cleanup');
const { errorHandler } = require('./shared/errorHandler');

loadData();

const app = express();
app.disable('x-powered-by');
// Opening a share can consume a view. Always return a fresh body, even on conditional GETs.
app.disable('etag');
app.use('/api/share', (req, res, next) => {
  // A wildcard validator can produce a 304 even when ETag generation is disabled.
  if (req.method === 'GET' && /^\/[a-z0-9]{4}\/?$/i.test(req.path)) {
    delete req.headers['if-none-match'];
    delete req.headers['if-modified-since'];
  }
  res.set('Cache-Control', 'private, no-store');
  res.set('X-Content-Type-Options', 'nosniff');
  next();
});
app.use(express.json({ limit: '4mb' }));

app.get('/api/health', (req, res) => {
  res.json({ ok: true });
});

app.get('/api/limits', (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({ maxFileSize: MAX_FILE_SIZE, temporaryStorage: TEMPORARY_STORAGE });
});

app.get('/api/cron/cleanup', async (req, res, next) => {
  const secret = process.env.CRON_SECRET;
  if (secret && req.get('authorization') !== 'Bearer ' + secret) {
    return res.status(401).json({ error: 'Unauthorized.' });
  }
  try {
    await cleanupExpiredShares();
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

app.use('/api/share', require('./features/create/create.routes'));
app.use('/api/share', require('./features/open/open.routes'));
app.use('/api/share', require('./features/download/download.routes'));
app.use('/api/share', require('./features/delete/delete.routes'));

app.use('/api', (req, res) => {
  res.status(404).json({ error: 'API route not found.' });
});

app.get('/vendor/highlight.min.js', (req, res) => {
  res.sendFile(require.resolve('@highlightjs/cdn-assets/highlight.min.js'));
});
app.get('/vendor/atom-one-dark.min.css', (req, res) => {
  res.sendFile(require.resolve('@highlightjs/cdn-assets/styles/atom-one-dark.min.css'));
});

app.use(express.static(PUBLIC_DIR));
app.use(errorHandler);

module.exports = app;
