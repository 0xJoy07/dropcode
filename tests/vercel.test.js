const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const path = require('node:path');
const fs = require('node:fs');
const { once } = require('node:events');

test('Vercel demo starts and serves shares using only temporary storage', async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dropcode-demo-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  Object.assign(process.env, { VERCEL: '1', TEMP: root, TMP: root, TMPDIR: root });
  const config = require('../src/config');
  assert.equal(config.DATA_FILE, path.join(root, 'dropcode', 'data.json'));
  assert.equal(config.UPLOAD_DIR, path.join(root, 'dropcode', 'uploads'));
  const server = require('../src/app').listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  assert.equal((await fetch(base + '/')).status, 200);
  assert.deepEqual(await (await fetch(base + '/api/health')).json(), { ok: true });
  assert.deepEqual(await (await fetch(base + '/api/limits')).json(),
    { temporaryStorage: true, maxFileSize: 4194304 });
  const form = new FormData();
  form.append('file', new Blob(['demo']), 'demo.txt');
  const response = await fetch(base + '/api/share/file', { method: 'POST', body: form });
  assert.equal(response.status, 201);
  const { code } = await response.json();
  const url = base + '/api/share/' + code;
  const { accessToken } = await (await fetch(url)).json();
  assert.equal(await (await fetch(url + '/download?token=' + accessToken)).text(), 'demo');
  form.set('file', new Blob([new Uint8Array(4194305)]), 'large.txt');
  const rejected = await fetch(base + '/api/share/file', { method: 'POST', body: form });
  assert.equal(rejected.status, 413);
});
