import { loadLimits, MAX_FILE_SIZE, STORAGE_KEY, RECENT_KEY, $$ } from './shared/config.js';
import { sanitizeCodePart } from './shared/format.js';
import { updateSuccessCountdown, resetSendForm } from './features/send/success.js';
import { fillCode } from './features/receive/codeInput.js';
import { hidePasswordForm } from './features/receive/password.js';
import { openShare } from './features/receive/open.js';
import { updateReceivedCountdown } from './features/receive/viewer.js';
import { mySharesList, clearBusy, myShares, addMyShare, syncMyShareViews, refreshMyShares } from './features/history/myShares.js';
import { addRecentCode, refreshRecentLabels, refreshRecentCodes } from './features/history/recentCodes.js';

import './features/send/submit.js';
document.addEventListener('share-created', ({ detail }) => addMyShare(detail));
document.addEventListener('share-opened', ({ detail }) => {
  syncMyShareViews(detail.code, detail.data);
  addRecentCode(detail.code);
  const saved = myShares.find(item => item.code === detail.code);
  if (saved?.type === 'text') detail.savedName = saved.name;
});
document.addEventListener('recent-selected', ({ detail }) => {
  hidePasswordForm();
  openShare(detail);
});

const INFO_MESSAGES = {
  privacy: 'No accounts, no cookies, no tracking. My Shares and recent codes stay only in this browser, and uploaded files are deleted once a share expires, runs out of views, or is removed.',
  terms: 'DropCode is meant for quick, casual handoffs. Do not share malware or anything illegal. Shares expire automatically and you can delete your own shares anytime.'
};

const infoDialog = document.getElementById('infoDialog');
infoDialog.addEventListener('click', (event) => {
  if (event.target === infoDialog) infoDialog.close();
});
$$('[data-info]').forEach((button) => {
  button.setAttribute('aria-haspopup', 'dialog');
  button.addEventListener('click', () => {
    const key = button.dataset.info;
    document.getElementById('infoTitle').textContent = button.textContent;
    document.getElementById('infoText').textContent = INFO_MESSAGES[key];
    infoDialog.showModal();
  });
});

window.addEventListener('storage', (event) => {
  if (event.key === null || event.key === STORAGE_KEY) {
    refreshMyShares();
  }
  if (event.key === null || event.key === RECENT_KEY) {
    refreshRecentCodes();
  }
});

let clockTicks = 0;

function tick() {
  updateSuccessCountdown();
  updateReceivedCountdown();

  clockTicks += 1;
  if (clockTicks % 10 === 0) refreshRecentLabels();
  if (clockTicks % 30 === 0 && !clearBusy && !mySharesList.querySelector('button:disabled')) {
    refreshMyShares();
  }
}


function initFromUrl() {
  let code = '';
  try {
    const params = new URLSearchParams(window.location.search);
    code = sanitizeCodePart(params.get('code') || '').slice(0, 4);
  } catch (err) {
    code = '';
  }
  if (code.length < 4) return;
  hidePasswordForm();
  fillCode(code);
  openShare();
}

loadLimits().then(limits => {
  const label = document.querySelector('.drop-sub');
  label.textContent = 'or browse files up to ' + MAX_FILE_SIZE / 1048576 + ' MB';
  if (limits?.temporaryStorage) document.getElementById('demoNotice').hidden = false;
});

// Initial paint
refreshMyShares();
refreshRecentCodes();


resetSendForm();

window.setInterval(tick, 1000);
initFromUrl();
