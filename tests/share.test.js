const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { once } = require('node:events');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dropcode-'));
let server, base;

before(async () => {
  const config = require('../src/config');
  config.DATA_FILE = path.join(root, 'data.json');
  config.UPLOAD_DIR = path.join(root, 'uploads');
  server = require('../src/app').listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = 'http://127.0.0.1:' + server.address().port + '/api/share/';
});

after(() => {
  server?.close();
  fs.rmSync(root, { recursive: true, force: true });
});

function post(route, body) {
  return fetch(base + route, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
}

function upload(name) {
  const body = new FormData();
  body.append('file', new Blob(['sample']), name);
  body.append('maxViews', '1');
  return fetch(base + 'file', { method: 'POST', body });
}

test('health, page and local highlighting assets are served', async () => {
  const origin = new URL(base).origin;
  assert.deepEqual(await (await fetch(origin + '/api/health')).json(), { ok: true });
  for (const route of ['/', '/how-it-works.html', '/api.html', '/vendor/highlight.min.js', '/vendor/atom-one-dark.min.css']) {
    const response = await fetch(origin + route);
    assert.equal(response.status, 200);
    assert.ok((await response.text()).length);
  }
  assert.equal((await fetch(origin + '/data.json')).status, 404);
});

test('shares use mixed four-character codes and preserve language after unlock', async () => {
  const text = '<div>Hello</div>';
  for (const language of ['html', 'css', undefined]) {
    const created = await post('text', { text, language, filename: 'demo', password: 'secret' });
    const { code } = await created.json();
    assert.match(code, /^(?=.*[A-Z])(?=.*[0-9])[A-Z0-9]{4}$/);
    const stored = JSON.parse(fs.readFileSync(path.join(root, 'data.json'), 'utf8')).shares[code];
    assert.match(stored.passwordHash, /^[0-9a-f]{128}$/);
    assert.match(stored.passwordSalt, /^[0-9a-f]{32}$/);
    assert.equal(stored.password, undefined);
    assert.ok(!JSON.stringify(stored).includes('secret'));
    const opened = await post(code.toLowerCase() + '/unlock', { password: 'secret' });
    const data = await opened.json();
    assert.equal(data.passwordHash, undefined);
    assert.equal(data.passwordSalt, undefined);
    assert.equal(data.filename, 'demo');
    assert.equal(data.language, language || 'plaintext');
    assert.equal(data.text, text);
  }
  assert.equal((await post('text', { text, filename: '../demo' })).status, 400);
  assert.equal((await post('text', { text, language: '../bad' })).status, 400);
});

test('create rejects empty text, invalid options and blocked uploads', async () => {
  assert.equal((await post('text', { text: ' ' })).status, 400);
  assert.equal((await post('text', { text: 'ok', maxViews: 2 })).status, 400);
  assert.equal((await upload('bad.EXE')).status, 400);
});

test('open counts only successful unlocks and burns text', async () => {
  const response = await post('text', { text: 'hello', password: 'secret', burnAfterRead: true });
  assert.equal(response.status, 201);
  const { code } = await response.json();
  assert.match(code, /^[A-Z0-9]{4}$/);
  assert.equal((await (await fetch(base + code)).json()).passwordRequired, true);
  assert.equal((await post(code + '/unlock', { password: 'wrong' })).status, 401);
  const data = await (await post(code + '/unlock', { password: 'secret' })).json();
  assert.equal(data.text, 'hello');
  assert.equal(data.viewCount, 1);
  assert.equal((await fetch(base + code)).status, 404);
});

test('download allows preview before final download', async () => {
  const { code } = await (await upload('sample.txt')).json();
  const { accessToken } = await (await fetch(base + code)).json();
  const url = base + code + '/download?token=' + accessToken;
  assert.equal(await (await fetch(url + '&preview=1')).text(), 'sample');
  assert.equal((await fetch(base + code)).status, 404);
  assert.equal(await (await fetch(url)).text(), 'sample');
  assert.equal((await fetch(url)).status, 404);
});

test('large files upload in chunks and download intact', async () => {
  const uploadId = 'abcdef0123456789abcdef0123456789';
  const chunkSize = 3 * 1024 * 1024;
  const data = new Uint8Array(chunkSize + 11);
  data.fill(65, 0, chunkSize);
  data.set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], chunkSize);
  const chunkCount = 2;

  for (let index = 0; index < chunkCount; index += 1) {
    const start = index * chunkSize;
    const chunk = data.slice(start, Math.min(start + chunkSize, data.length));
    const response = await fetch(base + 'chunk', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/octet-stream',
        'x-upload-id': uploadId,
        'x-chunk-index': String(index),
        'x-chunk-count': String(chunkCount)
      },
      body: chunk
    });
    assert.equal(response.status, 201);
  }

  const completed = await fetch(base + 'file/complete', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      uploadId,
      chunkCount,
      originalName: 'large.bin',
      mime: 'application/octet-stream',
      maxViews: 1
    })
  });
  assert.equal(completed.status, 201);
  const { code } = await completed.json();
  const { accessToken, file } = await (await fetch(base + code)).json();
  assert.equal(file.size, data.length);
  const downloaded = new Uint8Array(await (await fetch(base + code + '/download?token=' + accessToken)).arrayBuffer());
  assert.equal(downloaded.length, data.length);
  assert.equal(downloaded[0], 65);
  assert.deepEqual(Array.from(downloaded.slice(chunkSize)), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
});

test('delete requires the creator token', async () => {
  const { code, creatorToken } = await (await post('text', { text: 'ok' })).json();
  const url = base + code;
  assert.equal((await fetch(url, { method: 'DELETE' })).status, 404);
  const result = await fetch(url, { method: 'DELETE', headers: { 'x-creator-token': creatorToken } });
  assert.deepEqual(await result.json(), { ok: true });
  assert.equal((await fetch(url)).status, 404);
});


test('download and delete hide code existence', async () => {
  const { code } = await (await upload('private.txt')).json();
  for (const method of ['DELETE', 'GET']) {
    const suffix = method === 'GET' ? '/download?token=invalid' : '';
    const existing = await fetch(base + code + suffix, { method });
    const absent = await fetch(base + '0000' + suffix, { method });
    assert.equal(existing.status, 404);
    assert.equal(absent.status, 404);
    assert.equal(await existing.text(), await absent.text());
  }
});

test('share responses are private and conditional opens return the body they consume', async () => {
  const created = await post('text', { text: 'draft', filename: 'note.txt', maxViews: 1 });
  assert.equal(created.status, 201);
  assert.match(created.headers.get('cache-control'), /no-store/);
  const result = await created.json();
  assert.deepEqual(Object.keys(result).sort(), ['code', 'creatorToken', 'expiresAt']);
  const url = base + result.code;
  const opened = await fetch(url, { headers: { 'If-None-Match': '*' } });
  assert.equal(opened.status, 200);
  assert.equal(opened.headers.get('etag'), null);
  assert.match(opened.headers.get('cache-control'), /no-store/);
  assert.equal(opened.headers.get('x-content-type-options'), 'nosniff');
  const data = await opened.json();
  assert.equal(data.filename, 'note.txt');
  assert.equal(data.text, 'draft');
  assert.equal(data.viewCount, 1);
  assert.equal(data.creatorToken, undefined);
  const expired = await fetch(url);
  assert.equal(expired.status, 404);
  assert.match(expired.headers.get('cache-control'), /no-store/);
  assert.deepEqual(Object.keys(await expired.json()), ['error']);
});

test('locked share challenge exposes only the type and password requirement', async () => {
  const created = await post('text', { text: 'private', filename: 'private.txt', password: 'test' });
  const { code } = await created.json();
  const challenge = await fetch(base + code);
  assert.match(challenge.headers.get('cache-control'), /no-store/);
  assert.deepEqual(await challenge.json(), { passwordRequired: true, type: 'text' });
});

test('excess multipart fields are rejected without retaining an upload', async () => {
  const uploads = path.join(root, 'uploads');
  const before = fs.readdirSync(uploads);
  const form = new FormData();
  form.append('file', new Blob(['sample']), 'sample.txt');
  for (let i = 0; i < 9; i++) form.append('field' + i, 'value');
  const result = await fetch(base + 'file', { method: 'POST', body: form });
  assert.equal(result.status, 400);
  assert.equal(typeof (await result.json()).error, 'string');
  assert.deepEqual(fs.readdirSync(uploads), before);
});

test('rate limits apply independently to all route groups', async () => {
  const { attempts } = require('../src/shared/rateLimit');
  const { RATE_LIMIT_MAX } = require('../src/config');
  attempts.clear();
  for (const [method, route] of [['POST', 'text'], ['GET', '0000'], ['GET', '0000/download'], ['DELETE', '0000']]) {
    for (let i = 0; i <= RATE_LIMIT_MAX; i++) {
      const response = await fetch(base + route, { method });
      assert.equal(response.status, i === RATE_LIMIT_MAX ? 429 : method === 'POST' ? 400 : 404);
      await response.text();
    }
  }
});
