const STORAGE_KEY = 'dropcode_my_shares';
const RECENT_KEY = 'dropcode_recent_codes';
const MAX_TEXT_LENGTH = 200000;
const UPLOAD_CHUNK_SIZE = 3 * 1024 * 1024;
let MAX_FILE_SIZE = 50 * 1024 * 1024;
export async function loadLimits() {
  try {
    const response = await fetch('/api/limits', { cache: 'no-store', signal: AbortSignal.timeout(5000) });
    if (!response.ok) return;
    const limits = await response.json();
    if (Number.isSafeInteger(limits.maxFileSize) && limits.maxFileSize > 0) {
      MAX_FILE_SIZE = limits.maxFileSize;
    }
    return limits;
  } catch {
    // Keep the page usable if the server is temporarily unavailable.
    return null;
  }
}
const IMAGE_PREVIEW_TYPES = /^image\/(png|jpe?g|gif|webp|bmp|avif)$/i;
export function withLanguageExtension(name, example) {
  const ext = example.match(/\.\w+$/)?.[0];
  const suffix = name.match(/\.\w+$/)?.[0];
  if (suffix && ext && (suffix.toLowerCase() === ext.toLowerCase() ||
      LANG_INFO[extensionAliases.get(suffix.toLowerCase())]?.[1] === example)) return name;
  const stem = suffix && languageFromFilename(name) && name.length > suffix.length
    ? name.slice(0, -suffix.length) : name;
  return ext ? stem + ext : stem.replace(/\./g, '-');
}

const LANG_INFO = {
  plaintext: ['Plain text', 'note.txt'],
  diff: ['Diff', 'changes.diff'],
  graphql: ['GraphQL', 'query.graphql'],
  ini: ['INI', 'config.ini'],
  less: ['Less', 'styles.less'],
  lua: ['Lua', 'main.lua'],
  makefile: ['Makefile', 'Makefile'],
  objectivec: ['Objective-C', 'main.m'],
  perl: ['Perl', 'script.pl'],
  r: ['R', 'script.r'],
  scss: ['SCSS', 'styles.scss'],
  vbnet: ['Visual Basic', 'main.vb'],
  wasm: ['WebAssembly text', 'module.wat'],
  jsx: ['JSX', 'component.jsx'],
  tsx: ['TSX', 'component.tsx'],
  python: ['Python', 'app.py'],
  javascript: ['JavaScript', 'snippet.js'],
  typescript: ['TypeScript', 'snippet.ts'],
  java: ['Java', 'Main.java'],
  c: ['C', 'main.c'],
  cpp: ['C++', 'main.cpp'],
  csharp: ['C#', 'Program.cs'],
  go: ['Go', 'main.go'],
  rust: ['Rust', 'main.rs'],
  php: ['PHP', 'index.php'],
  ruby: ['Ruby', 'script.rb'],
  bash: ['Bash', 'script.sh'],
  shell: ['Shell', 'script.sh'],
  sql: ['SQL', 'query.sql'],
  json: ['JSON', 'data.json'],
  xml: ['XML', 'document.xml'],
  html: ['HTML', 'index.html'],
  css: ['CSS', 'styles.css'],
  yaml: ['YAML', 'config.yaml'],
  markdown: ['Markdown', 'notes.md'],
  kotlin: ['Kotlin', 'Main.kt'],
  swift: ['Swift', 'main.swift']
};
const extensionAliases = new Map([
  ['.yml', 'yaml'], ['.mjs', 'javascript'], ['.cjs', 'javascript'],
  ['.mts', 'typescript'], ['.cts', 'typescript'], ['.htm', 'html'],
  ['.hpp', 'cpp'], ['.cc', 'cpp'], ['.cxx', 'cpp'], ['.h', 'c'],
  ['.gql', 'graphql'], ['.bash', 'bash'], ['.markdown', 'markdown']
]);

export function languageFromFilename(name, preferred) {
  const lower = name.trim().toLowerCase();
  if (lower === 'makefile') return 'makefile';
  const suffix = lower.match(/\.\w+$/)?.[0];
  if (!suffix) return '';
  if (extensionAliases.has(suffix)) return extensionAliases.get(suffix);
  if (LANG_INFO[preferred]?.[1].endsWith(suffix)) return preferred;
  return Object.keys(LANG_INFO).find(id => LANG_INFO[id][1].endsWith(suffix)) || '';
}

const EXPIRY_LABELS = { 10: '10 min', 60: '1 hour', 1440: '1 day', 10080: '7 days' };

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => Array.from(document.querySelectorAll(selector));

const prefersReducedMotion = () => Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
const scrollBehavior = () => (prefersReducedMotion() ? 'auto' : 'smooth');

const BLOCKED_EXTENSIONS = new Set(['exe', 'bat', 'cmd', 'sh', 'msi', 'dll', 'com', 'scr']);

export { $, MAX_FILE_SIZE, UPLOAD_CHUNK_SIZE, $$, MAX_TEXT_LENGTH, BLOCKED_EXTENSIONS, scrollBehavior, IMAGE_PREVIEW_TYPES, LANG_INFO, STORAGE_KEY, EXPIRY_LABELS, RECENT_KEY };
