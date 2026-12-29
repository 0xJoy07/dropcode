const crypto = require('crypto');
const fs = require('fs');
const express = require('express');
const config = require('../../config');
const { HttpError } = require('../../shared/httpError');
const { rateLimit } = require('../../shared/rateLimit');
const { storeUploadedFile, storeChunk, finalizeChunkedUpload, removeChunks, removeStoredFile } = require('../../shared/fileStore');
const { createShare } = require('./create.service');
const { parseShareOptions, fixOriginalName, sanitizeFileName, isBlockedFileName } = require('./create.validate');
const { upload } = require('./upload');

const router = express.Router();
const rawChunk = express.raw({ type: 'application/octet-stream', limit: config.UPLOAD_CHUNK_SIZE });

function cleanupTempFile(file) {
  if (!file || !file.path) return;
  try {
    fs.unlinkSync(file.path);
  } catch (err) {
    // Ignore temp cleanup errors.
  }
}

function parseUploadId(value) {
  const uploadId = String(value || '');
  if (!/^[a-f0-9]{32}$/i.test(uploadId)) throw new HttpError(400, 'Invalid upload id.');
  return uploadId.toLowerCase();
}

function parseChunkCount(value) {
  const count = Number(value);
  if (!Number.isInteger(count) || count < 1 || count > 100) {
    throw new HttpError(400, 'Invalid upload chunk count.');
  }
  return count;
}

router.post('/text', rateLimit('create'), async (req, res, next) => {
  try {
    const body = req.body || {};
    if (typeof body.text !== 'string' || body.text.length === 0 || body.text.trim().length === 0) {
      throw new HttpError(400, 'Text is required.');
    }
    if (body.text.length > config.MAX_TEXT_LENGTH) {
      throw new HttpError(400, `Text is too long. Maximum is ${config.MAX_TEXT_LENGTH} characters.`);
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
    const { share, creatorToken } = await createShare({ type: 'text', text: body.text, language, filename: filename?.trim() }, options);
    res.status(201).json({ code: share.code, expiresAt: share.expiresAt, creatorToken });
  } catch (err) {
    next(err);
  }
});

router.post('/file', rateLimit('create'), (req, res, next) => {
  upload.single('file')(req, res, async (uploadErr) => {
    if (uploadErr) {
      cleanupTempFile(req.file);
      return next(uploadErr);
    }

    let stored = null;
    try {
      if (!req.file) throw new HttpError(400, 'Please choose a file to share.');

      const options = parseShareOptions(req.body || {});
      stored = await storeUploadedFile(req.file);
      const { share, creatorToken } = await createShare({
        type: 'file',
        originalName: req.file.originalname,
        storedName: stored.storedName,
        mime: req.file.mimetype || 'application/octet-stream',
        size: req.file.size
      }, options);
      return res.status(201).json({ code: share.code, expiresAt: share.expiresAt, creatorToken });
    } catch (err) {
      if (stored) {
        await removeStoredFile(stored);
      } else if (req.file) {
        cleanupTempFile(req.file);
      }
      return next(err);
    }
  });
});

router.post('/chunk', rateLimit('create'), rawChunk, async (req, res, next) => {
  try {
    const uploadId = parseUploadId(req.get('x-upload-id'));
    const index = Number(req.get('x-chunk-index'));
    const count = parseChunkCount(req.get('x-chunk-count'));
    if (!Number.isInteger(index) || index < 0 || index >= count) {
      throw new HttpError(400, 'Invalid upload chunk index.');
    }
    if (!Buffer.isBuffer(req.body) || req.body.length === 0 || req.body.length > config.UPLOAD_CHUNK_SIZE) {
      throw new HttpError(400, 'Invalid upload chunk.');
    }
    await storeChunk(uploadId, index, req.body);
    res.status(201).json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.post('/file/complete', rateLimit('create'), async (req, res, next) => {
  const body = req.body || {};
  let uploadId = null;
  let chunkCount = 0;
  let stored = null;
  try {
    uploadId = parseUploadId(body.uploadId);
    chunkCount = parseChunkCount(body.chunkCount);
    const originalName = sanitizeFileName(body.originalName);
    if (isBlockedFileName(originalName)) throw new HttpError(400, 'This file type is not allowed.');
    const options = parseShareOptions(body);
    const mime = typeof body.mime === 'string' && body.mime.trim() && body.mime.length <= 200
      ? body.mime.trim()
      : 'application/octet-stream';
    const storedName = crypto.randomBytes(16).toString('hex');
    const result = await finalizeChunkedUpload(uploadId, chunkCount, storedName);
    stored = { storedName, storedParts: result.storedParts };
    const { share, creatorToken } = await createShare({
      type: 'file',
      originalName,
      storedName,
      storedParts: result.storedParts,
      mime,
      size: result.size
    }, options);
    res.status(201).json({ code: share.code, expiresAt: share.expiresAt, creatorToken });
  } catch (err) {
    if (stored) await removeStoredFile(stored);
    else if (uploadId && chunkCount) await removeChunks(uploadId, chunkCount);
    next(err);
  }
});

module.exports = router;
