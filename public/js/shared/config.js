const STORAGE_KEY = 'dropcode_my_shares';
const RECENT_KEY = 'dropcode_recent_codes';
const MAX_TEXT_LENGTH = 200000;
const MAX_FILE_SIZE = 50 * 1024 * 1024;
const IMAGE_PREVIEW_TYPES = /^image\/(png|jpe?g|gif|webp|bmp|avif)$/i;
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
const EXPIRY_LABELS = { 10: '10 min', 60: '1 hour', 1440: '1 day', 10080: '7 days' };

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => Array.from(document.querySelectorAll(selector));

const prefersReducedMotion = () => Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
const scrollBehavior = () => (prefersReducedMotion() ? 'auto' : 'smooth');

const BLOCKED_EXTENSIONS = new Set(['exe', 'bat', 'cmd', 'sh', 'msi', 'dll', 'com', 'scr']);

export { $, MAX_FILE_SIZE, $$, MAX_TEXT_LENGTH, BLOCKED_EXTENSIONS, scrollBehavior, IMAGE_PREVIEW_TYPES, LANG_INFO, STORAGE_KEY, EXPIRY_LABELS, RECENT_KEY };
