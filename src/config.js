const os = require('node:os');
const path = require('node:path');

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const IS_VERCEL = process.env.VERCEL === '1';
// Keep share metadata and uploaded files in Vercel Blob when a store is linked.
const REMOTE_STORAGE = Boolean(
  process.env.BLOB_READ_WRITE_TOKEN ||
  (process.env.BLOB_STORE_ID && process.env.VERCEL_OIDC_TOKEN)
);
// Without remote storage, Vercel's deployment bundle is read-only and scratch space is instance-local.
const TEMPORARY_STORAGE = IS_VERCEL && !REMOTE_STORAGE;
const storageRoot = IS_VERCEL || REMOTE_STORAGE
  ? path.join(os.tmpdir(), 'dropcode')
  : path.resolve(__dirname, '..');
const DATA_FILE = path.join(storageRoot, 'data.json');
const UPLOAD_DIR = path.join(storageRoot, 'uploads');

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const EXPIRY_OPTIONS = [10, 60, 1440, 10080];
const MAX_VIEWS_OPTIONS = [0, 1, 5];
const BLOCKED_EXTENSIONS = new Set(['exe', 'bat', 'cmd', 'sh', 'msi', 'dll', 'com', 'scr']);
const MAX_TEXT_LENGTH = 200000;
const MAX_FILE_SIZE = 50 * 1024 * 1024;
// Vercel functions reject request bodies above 4.5 MB, so large uploads arrive in smaller chunks.
const UPLOAD_CHUNK_SIZE = 3 * 1024 * 1024;
const BLOB_ACCESS = 'private';
const ACCESS_TOKEN_TTL_MS = 10 * 60 * 1000;
const RATE_LIMIT_MAX = 30;
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const INLINE_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/bmp', 'image/avif']);

module.exports = {
  TEMPORARY_STORAGE,
  REMOTE_STORAGE,
  BLOB_ACCESS,
  UPLOAD_CHUNK_SIZE,
  DATA_FILE,
  UPLOAD_DIR,
  RATE_LIMIT_MAX,
  RATE_LIMIT_WINDOW_MS,
  CODE_ALPHABET,
  EXPIRY_OPTIONS,
  MAX_VIEWS_OPTIONS,
  BLOCKED_EXTENSIONS,
  MAX_FILE_SIZE,
  MAX_TEXT_LENGTH,
  INLINE_IMAGE_TYPES,
  ACCESS_TOKEN_TTL_MS,
  PUBLIC_DIR,
  PORT
};
