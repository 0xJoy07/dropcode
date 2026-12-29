import { $, scrollBehavior } from '../../shared/config.js';
import { showToast } from '../../shared/toast.js';
import { copyText } from '../../shared/clipboard.js';
import { formatCountdown } from '../../shared/format.js';
import { drawQr } from '../../shared/qr.js';
import { lastEditorTab, resetLanguage, sendCard, sendText, shareNames, setActiveTab } from './editor.js';
import { selectedFile } from './filePicker.js';
import { resetOptions } from './options.js';

const sendForm = $('#sendForm');
const title = $('#sendTitle');
const subtitle = sendCard.querySelector('.card-sub');
const pasteHint = sendCard.querySelector('.head-aside');
const afterNote = $('#afterNote');

// Success panel
const successPanel = $('#successPanel');
const successCode = $('#successCode');
const successCountdown = $('#successCountdown');
const expiryBar = $('#expiryBar');
const expiryBarFill = $('#expiryBarFill');
const qrCanvas = $('#qrCanvas');
const shareLink = $('#shareLink');
const copyCodeBtn = $('#copyCodeBtn');
const copyCodeIconBtn = $('#copyCodeIconBtn');
const copyLinkBtn = $('#copyLinkBtn');
const shareAnotherBtn = $('#shareAnotherBtn');

let lastShare = null;

function updateSuccessCountdown() {
  if (!lastShare) return;
  const remaining = new Date(lastShare.expiresAt).getTime() - Date.now();
  const total = lastShare.totalMs || 60000;
  const pct = Math.max(0, Math.min(100, (remaining / total) * 100));
  const expired = remaining <= 0;
  successCountdown.textContent = expired ? 'Expired' : `Expires in ${formatCountdown(remaining)}`;
  expiryBarFill.style.width = `${pct}%`;
  expiryBar.setAttribute('aria-valuenow', String(Math.round(pct)));
  successPanel.classList.toggle('is-expired', expired);
}

function showSuccess(code, expiresAt, expiryMinutes, meta) {
  const link = `${window.location.origin}/?code=${encodeURIComponent(code)}`;
  const totalMs = Math.max(1000, Number(expiryMinutes) * 60000);
  lastShare = {
    code,
    link,
    expiresAt,
    totalMs,
    burnAfterRead: Boolean(meta && meta.burnAfterRead)
  };

  successCode.textContent = '';
  code.split('').forEach((char) => {
    const tile = document.createElement('span');
    tile.className = 'code-tile';
    tile.textContent = char;
    successCode.appendChild(tile);
  });

  shareLink.value = link;
  afterNote.textContent = lastShare.burnAfterRead
    ? 'Anyone with this code can open it once — after that, it is gone for good.'
    : 'Anyone with this code can view it until it expires.';

  sendForm.hidden = true;
  pasteHint.hidden = true;
  title.textContent = 'Share ready';
  subtitle.textContent = 'Send the code, link or QR code';
  successPanel.hidden = false;
  copyCodeIconBtn.focus({ preventScroll: true });
  drawQr(qrCanvas, link);
  updateSuccessCountdown();

  if (typeof successPanel.scrollIntoView === 'function') {
    successPanel.scrollIntoView({ block: 'nearest', behavior: scrollBehavior() });
  }
}

function resetSendForm() {
  lastShare = null;
  successPanel.hidden = true;
  sendForm.hidden = false;
  pasteHint.hidden = false;
  title.textContent = 'Send';
  subtitle.textContent = 'Choose what to share';
  if (!sendText.value && !shareNames.code) resetLanguage();
  resetOptions();
  const editorTab = sendText.value ? lastEditorTab : (shareNames.code ? 'code' : 'text');
  setActiveTab(selectedFile || shareNames.file ? 'file' : editorTab);
}

shareAnotherBtn.addEventListener('click', () => {
  resetSendForm();
  const target = selectedFile ? $('#removeFileBtn') : shareNames.file ? $('#shareNameInput') : sendText;
  target.focus({ preventScroll: true });
  if (sendCard && typeof sendCard.scrollIntoView === 'function') {
    sendCard.scrollIntoView({ block: 'start', behavior: scrollBehavior() });
  }
});

async function copyShareCode() {
  if (!lastShare) return;
  const ok = await copyText(lastShare.code);
  if (ok) showToast(`Code ${lastShare.code} copied!`, 'success');
  else showToast('Could not copy the code. Select it and copy manually.', 'error');
}

copyCodeBtn.addEventListener('click', copyShareCode);
copyCodeIconBtn.addEventListener('click', copyShareCode);

copyLinkBtn.addEventListener('click', async () => {
  if (!lastShare) return;
  const ok = await copyText(lastShare.link);
  if (ok) showToast('Share link copied!', 'success');
  else showToast('Could not copy the link. Select it and copy manually.', 'error');
});

export { showSuccess, updateSuccessCountdown, resetSendForm };
