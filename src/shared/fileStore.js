const fs = require('fs');
const path = require('path');
const { Readable } = require('stream');
const { pipeline } = require('stream/promises');
const config = require('../config');
const { HttpError } = require('./httpError');

const FILE_PREFIX = 'dropcode/files/';
const CHUNK_PREFIX = 'dropcode/uploads/';

function getBlobSdk() {
  return require('@vercel/blob');
}

function isBlobNotFound(err) {
  return Boolean(err && (err.name === 'BlobNotFoundError' || /not.?found/i.test(err.message || '')));
}

function remoteFilePath(storedName) {
  return FILE_PREFIX + path.basename(storedName);
}

function chunkPath(uploadId, index) {
  return `${CHUNK_PREFIX}${uploadId}/${index}`;
}

function localChunkDir(uploadId) {
  return path.join(config.UPLOAD_DIR, '.chunks', uploadId);
}

function storedPaths(share) {
  if (Array.isArray(share.storedParts) && share.storedParts.length > 0) return share.storedParts;
  if (!share.storedName) return [];
  return [remoteFilePath(share.storedName)];
}

async function storeUploadedFile(file) {
  if (!config.REMOTE_STORAGE) return { storedName: file.filename };

  const { put } = getBlobSdk();
  try {
    const body = fs.readFileSync(file.path);
    await put(remoteFilePath(file.filename), body, {
      access: config.BLOB_ACCESS,
      addRandomSuffix: false,
      allowOverwrite: false,
      contentType: 'application/octet-stream',
      cacheControlMaxAge: 0
    });
    return { storedName: file.filename };
  } finally {
    try {
      fs.unlinkSync(file.path);
    } catch (err) {
      // Ignore temp cleanup errors.
    }
  }
}

async function storeChunk(uploadId, index, body) {
  if (!config.REMOTE_STORAGE) {
    const dir = localChunkDir(uploadId);
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    fs.writeFileSync(path.join(dir, String(index)), body);
    return;
  }

  const { put } = getBlobSdk();
  await put(chunkPath(uploadId, index), body, {
    access: config.BLOB_ACCESS,
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: 'application/octet-stream',
    cacheControlMaxAge: 0
  });
}

async function finalizeChunkedUpload(uploadId, chunkCount, storedName) {
  if (config.REMOTE_STORAGE) {
    const { head } = getBlobSdk();
    const parts = [];
    let size = 0;
    for (let index = 0; index < chunkCount; index += 1) {
      const pathname = chunkPath(uploadId, index);
      let metadata;
      try {
        metadata = await head(pathname);
      } catch (err) {
        if (isBlobNotFound(err)) throw new HttpError(400, 'Upload incomplete. Please try again.');
        throw err;
      }
      size += metadata.size;
      if (size > config.MAX_FILE_SIZE) {
        throw new HttpError(413, 'File is too large. Maximum size is ' + config.MAX_FILE_SIZE / 1048576 + ' MB.');
      }
      parts.push(pathname);
    }
    return { size, storedParts: parts };
  }

  const dir = localChunkDir(uploadId);
  const target = path.join(config.UPLOAD_DIR, path.basename(storedName));
  const tmpTarget = `${target}.${process.pid}.tmp`;
  let fd;
  let size = 0;
  try {
    fd = fs.openSync(tmpTarget, 'w', 0o600);
    for (let index = 0; index < chunkCount; index += 1) {
      const chunkFile = path.join(dir, String(index));
      if (!fs.existsSync(chunkFile)) throw new HttpError(400, 'Upload incomplete. Please try again.');
      const chunk = fs.readFileSync(chunkFile);
      size += chunk.length;
      if (size > config.MAX_FILE_SIZE) {
        throw new HttpError(413, 'File is too large. Maximum size is ' + config.MAX_FILE_SIZE / 1048576 + ' MB.');
      }
      fs.writeSync(fd, chunk);
    }
    fs.closeSync(fd);
    fd = undefined;
    fs.renameSync(tmpTarget, target);
  } catch (err) {
    if (fd !== undefined) {
      try { fs.closeSync(fd); } catch (closeErr) { /* ignore */ }
    }
    try { if (fs.existsSync(tmpTarget)) fs.unlinkSync(tmpTarget); } catch (cleanupErr) { /* ignore */ }
    throw err;
  } finally {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch (cleanupErr) { /* ignore */ }
  }
  return { size };
}

async function removeChunks(uploadId, chunkCount) {
  if (config.REMOTE_STORAGE) {
    const { del } = getBlobSdk();
    const paths = Array.from({ length: chunkCount }, (_, index) => chunkPath(uploadId, index));
    if (paths.length === 0) return;
    try {
      await del(paths);
    } catch (err) {
      if (!isBlobNotFound(err)) console.error('Could not remove uploaded chunks:', err.message);
    }
    return;
  }
  try {
    fs.rmSync(localChunkDir(uploadId), { recursive: true, force: true });
  } catch (err) {
    console.error('Could not remove uploaded chunks:', err.message);
  }
}

async function removeStoredFile(share) {
  if (!share) return;
  if (config.REMOTE_STORAGE) {
    const paths = storedPaths(share);
    if (paths.length === 0) return;
    const { del } = getBlobSdk();
    try {
      await del(paths);
    } catch (err) {
      if (!isBlobNotFound(err)) console.error('Could not remove stored file:', err.message);
    }
    return;
  }

  if (!share.storedName) return;
  try {
    fs.unlinkSync(path.join(config.UPLOAD_DIR, path.basename(share.storedName)));
  } catch (err) {
    if (err.code !== 'ENOENT') console.error('Could not remove stored file:', err.message);
  }
}

async function storedFileExists(share) {
  if (!config.REMOTE_STORAGE) {
    if (!share.storedName) return false;
    return fs.existsSync(path.join(config.UPLOAD_DIR, path.basename(share.storedName)));
  }
  const paths = storedPaths(share);
  if (paths.length === 0) return false;
  const { head } = getBlobSdk();
  try {
    await head(paths[0]);
    return true;
  } catch (err) {
    if (isBlobNotFound(err)) return false;
    throw err;
  }
}

async function streamStoredFile(share, res) {
  if (!config.REMOTE_STORAGE) {
    if (!share.storedName) throw new HttpError(404, 'The shared file is no longer available.');
    const filePath = path.join(config.UPLOAD_DIR, path.basename(share.storedName));
    if (!fs.existsSync(filePath)) throw new HttpError(404, 'The shared file is no longer available.');
    const stream = fs.createReadStream(filePath);
    await new Promise((resolve, reject) => {
      stream.on('error', reject);
      res.on('finish', resolve);
      res.on('close', resolve);
      stream.pipe(res);
    });
    return;
  }

  const { get } = getBlobSdk();
  const paths = storedPaths(share);
  if (paths.length === 0) throw new HttpError(404, 'The shared file is no longer available.');
  for (let i = 0; i < paths.length; i += 1) {
    const result = await get(paths[i], { access: config.BLOB_ACCESS, useCache: false });
    if (!result) throw new HttpError(404, 'The shared file is no longer available.');
    const nodeStream = Readable.fromWeb(result.stream);
    const isLast = i === paths.length - 1;
    await pipeline(nodeStream, res, isLast ? {} : { end: false });
  }
}

module.exports = {
  storeUploadedFile,
  storeChunk,
  finalizeChunkedUpload,
  removeChunks,
  removeStoredFile,
  storedFileExists,
  streamStoredFile
};
