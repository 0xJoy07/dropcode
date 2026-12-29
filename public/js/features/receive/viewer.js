import { highlightCode } from '../../shared/language.js';
import { preview, clearPreview, buildCodeView } from '../../shared/preview.js';
import { withLanguageExtension, LANG_INFO, $, scrollBehavior } from '../../shared/config.js';
import { icon } from '../../shared/icons.js';
import { showToast } from '../../shared/toast.js';
import { copyText } from '../../shared/clipboard.js';
import { formatBytes, formatCountdown, byteLength } from '../../shared/format.js';
import { shareUrl } from '../../shared/api.js';
import { setVerification, fillCode } from './codeInput.js';

const receivedPanel = $('#receivedPanel');
const receivedContent = $('#receivedContent');

let lastReceived = null;

function handleOpenedShare(code, data) {
  const entry = {
    code: data.code || code,
    data,
    receivedAt: Date.now()
  };
  lastReceived = entry;
  fillCode(entry.code);
  document.dispatchEvent(new CustomEvent('share-opened', { detail: entry }));
  renderReceived(entry);
  if (typeof receivedPanel.scrollIntoView === 'function') {
    receivedPanel.scrollIntoView({ block: 'nearest', behavior: scrollBehavior() });
  }
}

function dismissReceived() {
  lastReceived = null;
  if ($('.code-row').dataset.state === 'success') setVerification('idle');
  clearPreview(receivedContent.querySelector('.file-preview'));
  receivedContent.textContent = '';
  receivedPanel.hidden = true;
}

function downloadText(text, filename) {
  try {
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    showToast(`Downloaded ${filename}`, 'success');
  } catch (err) {
    showToast('Could not download the text.', 'error');
  }
}

function createWindowBar(iconName, name, metaText, copyPayload) {
  const bar = document.createElement('div');
  bar.className = 'code-window-bar';
  bar.appendChild(icon(iconName));
  if (!bar.firstElementChild) {
    bar.appendChild(icon('file'));
  }

  const nameEl = document.createElement('span');
  nameEl.className = 'cw-name';
  nameEl.textContent = name;

  const metaEl = document.createElement('span');
  metaEl.className = 'cw-meta';
  metaEl.textContent = metaText;

  bar.append(nameEl, metaEl);

  if (copyPayload != null) {
    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'cw-copy';
    copyBtn.title = 'Copy raw text';
    copyBtn.appendChild(icon('copy'));
    const label = document.createElement('span');
    label.textContent = 'Copy';
    copyBtn.appendChild(label);

    copyBtn.addEventListener('click', async () => {
      const ok = await copyText(copyPayload);
      if (ok) {
        label.textContent = 'Copied!';
        window.setTimeout(() => { label.textContent = 'Copy'; }, 1500);
        showToast('Copied the raw text.', 'success');
      } else {
        showToast('Could not copy the text. Select it and copy manually.', 'error');
      }
    });
    bar.appendChild(copyBtn);
  }

  return bar;
}

function createCountdownFoot() {
  const item = document.createElement('span');
  item.className = 'foot-item';
  item.appendChild(icon('clock'));
  const label = document.createElement('span');
  label.id = 'receivedCountdown';
  label.textContent = 'Expires in --:--';
  item.appendChild(label);
  return item;
}

function createBurnState(burn) {
  const wrap = document.createElement('span');
  wrap.className = 'burn-state';
  wrap.classList.toggle('is-off', !burn);
  const dot = document.createElement('i');
  dot.className = 'burn-dot';
  dot.setAttribute('aria-hidden', 'true');
  wrap.appendChild(dot);
  wrap.append(burn ? 'Burn after read' : 'Not burn-after-read');
  return wrap;
}

function createDownloadLink(href, filename, labelText) {
  const link = document.createElement('a');
  link.className = 'btn btn-outline btn-small';
  link.href = href;
  link.setAttribute('download', filename || '');
  link.appendChild(icon('download'));
  const label = document.createElement('span');
  label.className = 'btn-label';
  label.textContent = labelText;
  link.appendChild(label);
  return link;
}

function createDownloadButton(labelText, onClick) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'btn btn-outline btn-small';
  button.appendChild(icon('download'));
  const label = document.createElement('span');
  label.className = 'btn-label';
  label.textContent = labelText;
  button.appendChild(label);
  button.addEventListener('click', onClick);
  return button;
}

function renderReceived(entry) {
  if (!entry || !entry.data) return;
  const data = entry.data;
  const code = entry.code;

  clearPreview(receivedContent.querySelector('.file-preview'));
  receivedContent.textContent = '';

  const topline = document.createElement('div');
  topline.className = 'received-topline';
  const meta = document.createElement('p');
  meta.className = 'received-meta';
  meta.append('Code ');
  const codeEl = document.createElement('strong');
  codeEl.textContent = code;
  meta.appendChild(codeEl);
  const language = Object.hasOwn(LANG_INFO, data.language) ? data.language : 'plaintext';
  const codeShare = language !== 'plaintext';
  meta.append(codeShare ? ' \u2022 Code share' : data.type === 'file' ? ' • File share' : ' • Text share');

  const dismissBtn = document.createElement('button');
  dismissBtn.type = 'button';
  dismissBtn.className = 'dismiss-btn';
  dismissBtn.textContent = 'Dismiss';
  dismissBtn.setAttribute('aria-label', `Dismiss received share ${code}`);
  dismissBtn.addEventListener('click', () => {
    dismissReceived();
    showToast('Received content closed.', 'info');
  });
  topline.append(meta, dismissBtn);
  receivedContent.appendChild(topline);

  const win = document.createElement('div');
  win.className = 'code-window';
  const foot = document.createElement('div');
  foot.className = 'received-foot';
  const burn = typeof data.burnAfterRead === 'boolean' ? data.burnAfterRead : data.maxViews === 1;

  if (data.type === 'file' && data.file) {
    const file = data.file;
    const name = file.name || 'file';
    const size = Number(file.size) || 0;
    const mime = file.mime || 'application/octet-stream';
    const downloadUrl = shareUrl(`${encodeURIComponent(code)}/download?token=${encodeURIComponent(data.accessToken || '')}`);
    const iconName = mime.indexOf('image/') === 0 ? 'image' : 'file';

    win.appendChild(createWindowBar(iconName, name, `${formatBytes(size) || '0 B'} • ${mime}`, null));

    const stage = document.createElement('div');
    stage.className = 'file-preview';
    win.appendChild(stage);
    preview(stage, name, mime, downloadUrl + '&preview=1');

    foot.append(
      createCountdownFoot(),
      createBurnState(burn),
      createDownloadLink(downloadUrl, name, 'Download')
    );
  } else {
    const raw = typeof data.text === 'string' ? data.text : '';
    const info = LANG_INFO[language];
    const ext = info[1].match(/\.\w+$/)?.[0];
    const filename = data.filename ? withLanguageExtension(data.filename, info[1]) : ext ? 'dropcode-' + code + ext : info[1];
    const normalized = raw.replace(/\r\n?/g, '\n');
    const lines = normalized.split('\n').length;
    const size = byteLength(raw);
    const savedName = entry.savedName;

    win.appendChild(createWindowBar(
      'file',
      data.filename ? filename : savedName || info[1],
      `${info[0]} • ${lines} line${lines === 1 ? '' : 's'} • ${formatBytes(size)}`,
      raw
    ));
    win.appendChild(buildCodeView(raw, highlightCode(raw, language)));

    foot.append(
      createCountdownFoot(),
      createBurnState(burn),
      createDownloadButton('Download ' + (ext || filename), () => downloadText(raw, filename))
    );
  }

  receivedContent.append(win, foot);
  receivedPanel.hidden = false;
  updateReceivedCountdown();
}

function updateReceivedCountdown() {
  if (!lastReceived) return;
  const label = document.getElementById('receivedCountdown');
  if (!label) return;
  const expiresAt = new Date(lastReceived.data && lastReceived.data.expiresAt).getTime();
  const remaining = expiresAt - Date.now();
  label.textContent = Number.isFinite(remaining) && remaining > 0
    ? `Expires in ${formatCountdown(remaining)}`
    : 'Expired';
}

export { handleOpenedShare, updateReceivedCountdown };
