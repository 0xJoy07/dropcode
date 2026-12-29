import { $, $$, scrollBehavior } from '../../shared/config.js';
import { showToast } from '../../shared/toast.js';
import { setButtonLoading, sanitizeCodePart } from '../../shared/format.js';
import { passwordForm, unlockPasswordInput, pendingCode, hidePasswordForm } from './password.js';
import { openShare } from './open.js';

const receiveCard = $('#receiveCard');
const codeBoxes = $$('.code-box');

const clearCodeBtn = $('#clearCodeBtn');
const pasteCodeBtn = $('#pasteCodeBtn');

const swapBtn = $('#swapBtn');
const row = $('.code-row');
const lens = $('.code-lens');
const hint = $('#codeStatus');
const idleHint = hint.textContent;
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

// Adapted from Liquid Glass OTP by @pedro21062014.
function moveLens(box) {
  const slot = box.parentElement;
  lens.style.width = slot.offsetWidth + 8 + 'px';
  lens.style.height = slot.offsetHeight + 8 + 'px';
  lens.style.transform = 'translateX(' + (slot.offsetLeft - 4) + 'px)';
}

new ResizeObserver(() => {
  if (codeBoxes.includes(document.activeElement)) moveLens(document.activeElement);
}).observe(row);

function setVerification(state, message = idleHint) {
  row.dataset.state = state;
  hint.textContent = message;
  if (state === 'idle') $('#openBtn .btn-label').textContent = 'Fetch';
  const busy = state === 'verifying';
  row.setAttribute('aria-busy', String(busy));
  for (const box of codeBoxes) {
    box.readOnly = busy;
    box.setAttribute('aria-invalid', String(state === 'error'));
  }
  clearCodeBtn.disabled = busy;
  pasteCodeBtn.disabled = busy;
}

function edited() {
  if (pendingCode) hidePasswordForm();
  setVerification('idle');
  if (!reducedMotion.matches) {
    lens.animate([{ scale: '1' }, { scale: '1.15 0.95' }, { scale: '0.98 1.03' }, { scale: '1' }], 280);
  }
  if (readCode().length === codeBoxes.length) openShare();
}

function readCode() {
  return codeBoxes.map((box) => sanitizeCodePart(box.value).slice(-1)).join('');
}

function fillCode(code) {
  const clean = sanitizeCodePart(code).slice(0, codeBoxes.length);
  codeBoxes.forEach((box, index) => {
    box.value = clean[index] || '';
  });
}

function distributeCode(startIndex, raw) {
  const chars = sanitizeCodePart(raw);
  if (!chars) return;
  let index = startIndex;
  for (const char of chars) {
    if (index >= codeBoxes.length) break;
    codeBoxes[index].value = char;
    index += 1;
  }
  const focusIndex = Math.min(index, codeBoxes.length - 1);
  codeBoxes[focusIndex].focus();
}

codeBoxes.forEach((box, index) => {
  box.addEventListener('input', () => {
    const clean = sanitizeCodePart(box.value);
    box.value = '';
    distributeCode(index, clean);
    edited();
  });

  box.addEventListener('keydown', (event) => {
    if (box.readOnly) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      clearCodeEntry();
      return;
    }

    if (event.key === 'Enter') {
      event.preventDefault();
      if (passwordForm && !passwordForm.hidden && pendingCode === readCode()) {
        unlockPasswordInput.focus();
      } else {
        openShare();
      }
      return;
    }

    if (event.key === 'Backspace') {
      const selectedAll = box.selectionStart === 0 && box.selectionEnd === box.value.length;
      if (box.value && selectedAll) {
        event.preventDefault();
        box.value = '';
        edited();
        if (index > 0) {
          codeBoxes[index - 1].focus();
          codeBoxes[index - 1].select();
        }
      } else if (!box.value && index > 0) {
        event.preventDefault();
        codeBoxes[index - 1].value = '';
        edited();
        codeBoxes[index - 1].focus();
      }
      return;
    }

    if (event.key === 'ArrowLeft' && box.selectionStart === 0 && index > 0) {
      event.preventDefault();
      codeBoxes[index - 1].focus();
      codeBoxes[index - 1].select();
    } else if (event.key === 'ArrowRight' && index < codeBoxes.length - 1) {
      event.preventDefault();
      codeBoxes[index + 1].focus();
      codeBoxes[index + 1].select();
    }
  });

  box.addEventListener('paste', (event) => {
    event.preventDefault();
    const clipboard = event.clipboardData || window.clipboardData;
    if (box.readOnly) return;
    const raw = clipboard?.getData('text') || '';
    const full = extractCodeFromText(raw);
    if (full) distributeCode(0, full);
    else if (/^[a-z0-9]{1,3}$/i.test(raw)) distributeCode(index, raw);
    else return;
    edited();
  });

  box.addEventListener('focus', () => {
    moveLens(box);
    box.select();
  });
});

function clearCodeEntry() {
  const hadCode = codeBoxes.some((box) => box.value) || Boolean(passwordForm && !passwordForm.hidden);
  hidePasswordForm();
  fillCode('');
  setVerification('idle');
  const firstBox = codeBoxes[0];
  if (firstBox) {
    firstBox.focus({ preventScroll: true });
    firstBox.select();
  }
  if (hadCode) showToast('Code boxes cleared — type a new 4-character code.', 'info');
}

function extractCodeFromText(raw) {
  const text = String(raw == null ? '' : raw).trim();
  if (!text) return '';

  const linkMatch = /[?&]code=([A-Za-z0-9]{4})(?![A-Za-z0-9])/i.exec(text);
  if (linkMatch) return sanitizeCodePart(linkMatch[1]).slice(0, codeBoxes.length);

  const labelledMatch = /\bcode\b(?:\s+(?:is|was))?[\s:#-]*([A-Za-z0-9]{4})(?![A-Za-z0-9])/i.exec(text);
  if (labelledMatch) return sanitizeCodePart(labelledMatch[1]).slice(0, codeBoxes.length);

  const compact = sanitizeCodePart(text);
  return compact.length === codeBoxes.length ? compact : '';
}

function focusCodeBoxForManualPaste() {
  const firstBox = codeBoxes[0];
  if (!firstBox) return;
  firstBox.focus({ preventScroll: true });
  firstBox.select();
  showToast('Could not read the clipboard automatically. Paste in the code box with Ctrl+V (or long-press).', 'info');
}

let pasteInFlight = false;

async function pasteCodeFromClipboard() {
  if (pasteInFlight) return;
  if (!navigator.clipboard || typeof navigator.clipboard.readText !== 'function') {
    focusCodeBoxForManualPaste();
    return;
  }

  pasteInFlight = true;
  if (pasteCodeBtn) setButtonLoading(pasteCodeBtn, true, 'Pasting…');
  try {
    let text = '';
    try {
      text = await navigator.clipboard.readText();
    } catch (err) {
      focusCodeBoxForManualPaste();
      return;
    }

    const code = extractCodeFromText(text);
    if (!code) {
      showToast('Clipboard has no 4-character code. Copy a code or share link and try again.', 'error');
      return;
    }

    if (pendingCode && pendingCode !== code) hidePasswordForm();
    fillCode(code);
    const lastBox = codeBoxes[codeBoxes.length - 1];
    if (lastBox) {
      lastBox.focus({ preventScroll: true });
      lastBox.select();
    }
    edited();
  } finally {
    pasteInFlight = false;
    setButtonLoading(pasteCodeBtn, false);
    pasteCodeBtn.disabled = row.dataset.state === 'verifying';
  }
}

if (clearCodeBtn) {
  clearCodeBtn.addEventListener('click', clearCodeEntry);
}

if (pasteCodeBtn) {
  pasteCodeBtn.addEventListener('click', pasteCodeFromClipboard);
}

if (swapBtn) {
  swapBtn.addEventListener('click', () => {
    const target = codeBoxes.find((box) => !box.value) || codeBoxes[codeBoxes.length - 1];
    if (!target) return;
    if (typeof receiveCard.scrollIntoView === 'function') {
      receiveCard.scrollIntoView({ block: 'nearest', behavior: scrollBehavior() });
    }
    target.focus({ preventScroll: true });
    target.select();
  });
}

export { setVerification, codeBoxes, readCode, fillCode };
