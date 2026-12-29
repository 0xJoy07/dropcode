import { $ } from './shared/config.js';
import { copyText } from './shared/clipboard.js';

const created = { code: 'K7QM', expiresAt: '2027-01-01T12:00:00Z', creatorToken: '<creator-token>' };
const share = { code: 'K7QM', type: 'text', text: 'Hello from DropCode', language: 'plaintext', file: null, accessToken: null, viewCount: 1, maxViews: 0, expiresAt: created.expiresAt };
const endpoints = [
  ['POST', '/share/text', 'Share text or code', 'Send up to 200,000 characters. Language is optional. Keep the creatorToken if you plan to delete this share.', 'text language expiryMinutes maxViews password', created],
  ['POST', '/share/file', 'Upload a file', 'Upload one file up to 50 MB (4 MB on the temporary demo). Send the file field as multipart data.', 'file expiryMinutes maxViews password', created],
  ['GET', '/share/:code', 'Open a share', 'Opening counts as a view. A locked share returns passwordRequired and type. File responses include file metadata and an accessToken.', 'code', share],
  ['POST', '/share/:code/unlock', 'Unlock a share', 'Send the password as JSON. A successful unlock counts as one view.', 'code password', share],
  ['GET', '/share/:code/download', 'Download a file', 'Supply the accessToken as the token query parameter. Downloading can delete a file at its view limit. Add preview=1 for a preview.', 'code token', 'Binary file contents'],
  ['DELETE', '/share/:code', 'Delete a share', 'Send the creatorToken in the x-creator-token header. Deletion is permanent.', 'code creator', { ok: true }],
  ['GET', '/health', 'Check server health', 'Check whether the API is responding.', '', { ok: true }]
];

const form = $('#request');
const run = $('#run');
const save = $('#save');
const output = $('#output');
const status = $('#status');
let current;

function clearDownload() {
  if (save.href) URL.revokeObjectURL(save.href);
  save.removeAttribute('href');
  save.hidden = true;
}

function select(endpoint) {
  current = endpoint;
  const [method, path, title, description, fields, example] = endpoint;
  document.querySelectorAll('#endpoints button').forEach((button, i) =>
    button.setAttribute('aria-pressed', String(endpoints[i] === endpoint)));
  $('#action').textContent = title;
  $('#route').textContent = method + ' /api' + path + (fields.includes('token') ? '?token=<access-token>' : '');
  $('#description').textContent = description;
  for (const input of form.querySelectorAll('[name]')) {
    input.disabled = !fields.split(' ').includes(input.name);
    input.parentElement.hidden = input.disabled;
    if (input.type === 'password') input.value = '';
  }
  form.elements.password.required = path.endsWith('/unlock');
  run.textContent = method === 'DELETE' ? 'Delete share' : 'Send request';
  clearDownload();
  status.textContent = 'Example response';
  output.textContent = typeof example === 'string' ? example : JSON.stringify(example, null, 2);
}

endpoints.forEach(endpoint => {
  const [method, path, title] = endpoint;
  const button = document.createElement('button');
  button.type = 'button';
  const verb = document.createElement('code');
  verb.textContent = method;
  button.append(verb, title);
  button.title = '/api' + path;
  button.addEventListener('click', () => select(endpoint));
  $('#endpoints').append(button);
});
select(endpoints[0]);

$('#copy').addEventListener('click', async () => {
  const [method, path] = current;
  const url = location.origin + '/api' + path.replace(':code', 'K7QM');
  let command = 'curl -X ' + method + ' "' + url + (path.endsWith('/download') ? '?token=ACCESS_TOKEN' : '') + '"';
  if (method === 'DELETE') command += ' -H "x-creator-token: CREATOR_TOKEN"';
  if (path.endsWith('/file')) command += ' -F "file=@example.txt"';
  if (path.endsWith('/download')) command += ' -o downloaded-file';
  if (path.endsWith('/text') || path.endsWith('/unlock')) {
    const body = path.endsWith('/text') ? { text: share.text } : { password: 'PASSWORD' };
    command += " -H 'Content-Type: application/json' -d '" + JSON.stringify(body) + "'";
  }
  $('#copy').textContent = await copyText(command) ? 'Copied' : 'Copy failed';
  setTimeout(() => { $('#copy').textContent = 'Copy cURL'; }, 1500);
});

form.addEventListener('submit', async event => {
  event.preventDefault();
  const [method, path] = current;
  const data = new FormData(form);
  const code = data.get('code')?.toUpperCase();
  if (method === 'DELETE' && !confirm('Permanently delete ' + code + '?')) return;
  let url = '/api' + path.replace(':code', encodeURIComponent(code));
  data.delete('code');
  const options = { method };
  if (method === 'DELETE') options.headers = { 'x-creator-token': data.get('creator') };
  if (data.has('token')) url += '?token=' + encodeURIComponent(data.get('token'));
  if (!data.get('password')) data.delete('password');
  if (!data.get('language')) data.delete('language');
  if (data.has('file')) options.body = data;
  else if (method === 'POST') {
    options.headers = { 'Content-Type': 'application/json' };
    options.body = JSON.stringify(Object.fromEntries(data));
  }
  clearDownload();
  run.disabled = true;
  $('#endpoints').inert = true;
  status.textContent = 'Sending...';
  output.textContent = '';
  try {
    const response = await fetch(url, options);
    status.textContent = response.status + ' ' + response.statusText;
    if (response.ok && path.endsWith('/download')) {
      const blob = await response.blob();
      save.href = URL.createObjectURL(blob);
      save.download = 'dropcode-' + code;
      save.hidden = false;
      output.textContent = blob.size + ' bytes received';
    } else {
      const result = await response.json();
      output.textContent = JSON.stringify(result, null, 2);
      if (response.status === 201) form.elements.code.value = result.code;
    }
  } catch {
    status.textContent = 'Request failed. Check your connection.';
  } finally {
    run.disabled = false;
    $('#endpoints').inert = false;
  }
});
