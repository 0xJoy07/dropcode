const fs = require('fs');
const path = require('path');
const config = require('../config');

const db = { shares: {} };
const SHARE_PREFIX = 'dropcode/shares/';

function sleepSync(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

// Write to a temp file, then rename over data.json. On Windows an antivirus or
// indexer can briefly lock the target, so retry rename a few times.
function saveData() {
  const tmpFile = `${config.DATA_FILE}.${process.pid}.tmp`;
  const payload = JSON.stringify(db, null, 2);
  let lastError = null;

  for (let attempt = 0; attempt < 6; attempt += 1) {
    try {
      fs.writeFileSync(tmpFile, payload, { mode: 0o600 });
      fs.renameSync(tmpFile, config.DATA_FILE);
      return;
    } catch (err) {
      lastError = err;
      if (err.code !== 'EPERM' && err.code !== 'EACCES' && err.code !== 'EBUSY') break;
      sleepSync(25 * (attempt + 1));
    }
  }

  try {
    if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
  } catch (err) {
    // Ignore cleanup errors; data.json is still the previous valid file.
  }
  throw lastError;
}

function loadData() {
  fs.mkdirSync(config.UPLOAD_DIR, { recursive: true, mode: 0o700 });
  if (config.REMOTE_STORAGE) return;

  if (!fs.existsSync(config.DATA_FILE)) {
    db.shares = {};
    saveData();
    return;
  }

  try {
    const parsed = JSON.parse(fs.readFileSync(config.DATA_FILE, 'utf8'));
    if (!parsed || typeof parsed !== 'object' || typeof parsed.shares !== 'object' || parsed.shares === null) {
      throw new Error('Unexpected data.json shape');
    }
    db.shares = parsed.shares;
  } catch (err) {
    const backupFile = `${config.DATA_FILE}.backup-${Date.now()}`;
    fs.renameSync(config.DATA_FILE, backupFile);
    db.shares = {};
    saveData();
    console.warn(`data.json was unreadable (${err.message}). Moved it to ${path.basename(backupFile)} and started fresh.`);
  }
}

function isBlobNotFound(err) {
  return Boolean(err && (err.name === 'BlobNotFoundError' || /not.?found/i.test(err.message || '')));
}

function attachEtag(share, etag) {
  if (!etag) return share;
  Object.defineProperty(share, '__etag', {
    value: etag,
    writable: true,
    configurable: true,
    enumerable: false
  });
  return share;
}

function getBlobSdk() {
  return require('@vercel/blob');
}

function sharePath(code) {
  return SHARE_PREFIX + code + '.json';
}

async function getShare(code) {
  if (!config.REMOTE_STORAGE) return db.shares[code] || null;
  const { get } = getBlobSdk();
  const result = await get(sharePath(code), { access: config.BLOB_ACCESS, useCache: false });
  if (!result) return null;
  const payload = await new Response(result.stream).text();
  const share = JSON.parse(payload);
  return attachEtag(share, result.blob.etag);
}

async function shareExists(code) {
  if (!config.REMOTE_STORAGE) return Boolean(db.shares[code]);
  const { head } = getBlobSdk();
  try {
    await head(sharePath(code));
    return true;
  } catch (err) {
    if (isBlobNotFound(err)) return false;
    throw err;
  }
}

async function createShareRecord(share) {
  if (!config.REMOTE_STORAGE) {
    if (db.shares[share.code]) return false;
    db.shares[share.code] = share;
    try {
      saveData();
    } catch (err) {
      delete db.shares[share.code];
      throw err;
    }
    return true;
  }

  const { put } = getBlobSdk();
  try {
    const result = await put(sharePath(share.code), JSON.stringify(share), {
      access: config.BLOB_ACCESS,
      addRandomSuffix: false,
      allowOverwrite: false,
      contentType: 'application/json',
      cacheControlMaxAge: 0
    });
    attachEtag(share, result.etag);
    return true;
  } catch (err) {
    if (await shareExists(share.code)) return false;
    throw err;
  }
}

async function saveShare(share) {
  if (!config.REMOTE_STORAGE) {
    db.shares[share.code] = share;
    saveData();
    return;
  }

  const { put } = getBlobSdk();
  const options = {
    access: config.BLOB_ACCESS,
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: 'application/json',
    cacheControlMaxAge: 0
  };
  if (share.__etag) options.ifMatch = share.__etag;
  const result = await put(sharePath(share.code), JSON.stringify(share), options);
  attachEtag(share, result.etag);
}

async function deleteShareRecord(code, etag) {
  if (!config.REMOTE_STORAGE) {
    if (db.shares[code]) {
      delete db.shares[code];
      saveData();
    }
    return;
  }

  const { del } = getBlobSdk();
  try {
    await del(sharePath(code), etag ? { ifMatch: etag } : undefined);
  } catch (err) {
    if (!isBlobNotFound(err)) throw err;
  }
}

async function listShares() {
  if (!config.REMOTE_STORAGE) return Object.values(db.shares);

  const { list } = getBlobSdk();
  const shares = [];
  let cursor;
  do {
    const page = await list({ prefix: SHARE_PREFIX, cursor, limit: 1000 });
    for (const entry of page.blobs) {
      const code = path.basename(entry.pathname, '.json');
      const share = await getShare(code);
      if (share) shares.push(share);
    }
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  return shares;
}

module.exports = {
  db,
  saveData,
  loadData,
  getShare,
  shareExists,
  createShareRecord,
  saveShare,
  deleteShareRecord,
  listShares,
  isBlobNotFound
};
