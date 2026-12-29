const { saveShare, deleteShareRecord, listShares } = require('./dataStore');
const { removeStoredFile } = require('./fileStore');
const { isExpired, isBlocked } = require('./share');
const { pruneAccessTokens } = require('./accessTokens');
const { attempts } = require('./rateLimit');

function isPreconditionFailure(err) {
  return err && (err.name === 'BlobPreconditionFailedError' || err.code === 'precondition_failed');
}

async function cleanupExpiredShares() {
  const now = Date.now();
  const shares = await listShares();

  for (const share of shares) {
    try {
      if (isExpired(share, now)) {
        await deleteShareRecord(share.code, share.__etag);
        if (share.type === 'file') await removeStoredFile(share);
        continue;
      }

      if (share.type === 'file' && isBlocked(share)) {
        const before = Array.isArray(share.accessTokens) ? share.accessTokens.length : 0;
        pruneAccessTokens(share, now);
        if (share.accessTokens.length === 0) {
          await deleteShareRecord(share.code, share.__etag);
          await removeStoredFile(share);
        } else if (share.accessTokens.length !== before) {
          await saveShare(share);
        }
      }
    } catch (err) {
      if (!isPreconditionFailure(err)) console.error('Could not clean up share', share.code, err.message);
    }
  }

  for (const [ip, entry] of attempts) {
    if (entry.resetAt <= now) attempts.delete(ip);
  }
}

module.exports = { cleanupExpiredShares };
