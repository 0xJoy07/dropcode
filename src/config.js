const path = require('path');

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, '..', 'public');
// Vercel's deployment bundle is read-only. Scratch storage is instance-local.
const TEMPORARY_STORAGE = process.env.VERCEL === '1';
const storageRoot = TEMPORARY_STORAGE
  ? path.join(require('node:os').tmpdir(), 'dropcode')
  : path.resolve(__dirname, '..');
const DATA_FILE = path.join(storageRoot, 'data.json');
const UPLOAD_DIR = path.join(storageRoot, 'uploads');

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const EXPIRY_OPTIONS = [10, 60, 1440, 10080];
const MAX_VIEWS_OPTIONS = [0, 1, 5];
const BLOCKED_EXTENSIONS = new Set(['exe', 'bat', 'cmd', 'sh', 'msi', 'dll', 'com', 'scr']);
const MAX_TEXT_LENGTH = 200000;
// Leave room for multipart headers under the default function payload limit.
const MAX_FILE_SIZE = (TEMPORARY_STORAGE ? 4 : 50) * 1024 * 1024;
const ACCESS_TOKEN_TTL_MS = 10 * 60 * 1000;
const RATE_LIMIT_MAX = 30;
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const INLINE_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/bmp', 'image/avif']);

module.exports = {
  TEMPORARY_STORAGE,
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
