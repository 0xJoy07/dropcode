const express = require('express');
const { HttpError } = require('../../shared/httpError');
const { verifyPassword } = require('../../shared/crypto');
const { isBlocked, getLiveShare } = require('../../shared/share');
const { rateLimit } = require('../../shared/rateLimit');
const { completeOpen } = require('./open.service');

const router = express.Router();

function isPreconditionFailure(err) {
  return err && (err.name === 'BlobPreconditionFailedError' || err.code === 'precondition_failed');
}

async function openWithRetry(rawCode, { password, requirePassword }) {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const share = await getLiveShare(rawCode);
    if (isBlocked(share)) throw new HttpError(404, 'This share has expired or reached its view limit.');

    if (requirePassword) {
      if (!share.passwordHash) throw new HttpError(400, 'This share does not need a password.');
      if (typeof password !== 'string' || password.length === 0) {
        throw new HttpError(400, 'Password is required.');
      }
      if (!verifyPassword(password, share)) throw new HttpError(401, 'Incorrect password.');
    } else if (share.passwordHash) {
      return { passwordRequired: true, type: share.type };
    }

    try {
      return await completeOpen(share);
    } catch (err) {
      if (!isPreconditionFailure(err) || attempt === 3) throw err;
    }
  }
  throw new HttpError(503, 'The share was updated. Please try again.');
}

router.get('/:code', rateLimit('open'), async (req, res, next) => {
  try {
    const result = await openWithRetry(req.params.code, { requirePassword: false });
    return res.json(result);
  } catch (err) {
    return next(err);
  }
});

router.post('/:code/unlock', rateLimit('open'), async (req, res, next) => {
  try {
    const password = req.body && req.body.password;
    const result = await openWithRetry(req.params.code, { password, requirePassword: true });
    return res.json(result);
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
