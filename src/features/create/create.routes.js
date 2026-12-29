const express = require('express');
const { MAX_TEXT_LENGTH } = require('../../config');
const { HttpError } = require('../../shared/httpError');
const { removeStoredFile } = require('../../shared/fileStore');
const { rateLimit } = require('../../shared/rateLimit');
const { createShare } = require('./create.service');
const { parseShareOptions } = require('./create.validate');
const { upload } = require('./upload');

const router = express.Router();

router.post('/text', rateLimit('create'), (req, res, next) => {
  try {
    const body = req.body || {};
    if (typeof body.text !== 'string' || body.text.length === 0 || body.text.trim().length === 0) {
      throw new HttpError(400, 'Text is required.');
    }
    if (body.text.length > MAX_TEXT_LENGTH) {
      throw new HttpError(400, `Text is too long. Maximum is ${MAX_TEXT_LENGTH} characters.`);
    }

    const options = parseShareOptions(body);
    const { language = 'plaintext' } = body;
    if (typeof language !== 'string' || !/^[a-z]{1,24}$/.test(language)) {
      throw new HttpError(400, 'Invalid language identifier.');
    }
    const { filename } = body;
    if (filename !== undefined && (typeof filename !== 'string' || filename.length > 88 ||
        !filename.trim() || /[\\/:*?"<>|\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(filename))) {
      throw new HttpError(400, 'Invalid filename. Use a simple name without paths or special characters.');
    }
    const { share, creatorToken } = createShare({ type: 'text', text: body.text, language, filename: filename?.trim() }, options);
    res.status(201).json({ code: share.code, expiresAt: share.expiresAt, creatorToken });
  } catch (err) {
    next(err);
  }
});

router.post('/file', rateLimit('create'), (req, res, next) => {
  upload.single('file')(req, res, (uploadErr) => {
    if (uploadErr) return next(uploadErr);

    try {
      if (!req.file) throw new HttpError(400, 'Please choose a file to share.');

      const options = parseShareOptions(req.body || {});
      const { share, creatorToken } = createShare({
        type: 'file',
        originalName: req.file.originalname,
        storedName: req.file.filename,
        mime: req.file.mimetype || 'application/octet-stream',
        size: req.file.size
      }, options);

      return res.status(201).json({ code: share.code, expiresAt: share.expiresAt, creatorToken });
    } catch (err) {
      if (req.file) removeStoredFile(req.file.filename);
      return next(err);
    }
  });
});

module.exports = router;
