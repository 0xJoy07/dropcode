const { HttpError } = require('./httpError');
const { getShare, deleteShareRecord, isBlobNotFound } = require('./dataStore');
const { removeStoredFile } = require('./fileStore');

async function deleteShare(code) {
  const share = await getShare(code);
  if (!share) return;
  try {
    await deleteShareRecord(code, share.__etag);
  } catch (err) {
    if (err.name !== 'BlobPreconditionFailedError') throw err;
    return;
  }
  if (share.type === 'file') await removeStoredFile(share);
}

function normalizeCode(raw) {
  return String(raw || '').trim().toUpperCase();
}

function isExpired(share, now = Date.now()) {
  return new Date(share.expiresAt).getTime() <= now;
}

function hasReachedViewLimit(share) {
  return share.maxViews > 0 && share.viewCount >= share.maxViews;
}

function isBlocked(share) {
  return share.type === 'file' && (share.blocked === true || hasReachedViewLimit(share));
}

async function getLiveShare(rawCode) {
  const code = normalizeCode(rawCode);
  const share = await getShare(code);
  if (!share) throw new HttpError(404, 'No share found for that code.');
  if (isExpired(share)) {
    await deleteShare(code);
    throw new HttpError(404, 'No share found for that code.');
  }
  return share;
}

module.exports = { isExpired, isBlocked, getLiveShare, deleteShare, hasReachedViewLimit, isBlobNotFound };
