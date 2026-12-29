import { $ } from '../../shared/config.js';
import { showToast } from '../../shared/toast.js';
import { setButtonLoading } from '../../shared/format.js';
import { requestShare } from '../../shared/api.js';
import { setVerification, codeBoxes, readCode, fillCode } from './codeInput.js';
import { passwordForm, unlockPasswordInput, unlockBtn, pendingCode, hidePasswordForm, showPasswordForm, shakePasswordForm } from './password.js';
import { handleOpenedShare } from './viewer.js';

const openBtn = $('#openBtn');

let openInFlight = false;

async function openShare(prefillCode, password) {
  if (openInFlight) return;
  if (prefillCode) fillCode(prefillCode);
  const code = readCode();
  if (code.length !== codeBoxes.length) {
    setVerification('error', 'Enter all four characters.');
    codeBoxes.find(box => !box.value)?.focus();
    return;
  }
  if (!prefillCode && $('.code-row').dataset.state === 'success') {
    $('#receivedPanel').scrollIntoView({ block: 'nearest' });
    return;
  }
  if (!password && pendingCode === code) {
    unlockPasswordInput.focus();
    return;
  }
  if (pendingCode && pendingCode !== code) hidePasswordForm();

  openInFlight = true;
  setVerification('verifying', 'Checking your code...');
  openBtn.disabled = true;
  const button = password ? unlockBtn : openBtn;
  setButtonLoading(button, true, password ? 'Unlocking...' : 'Checking...');
  try {
    const route = encodeURIComponent(code);
    const response = password
      ? await requestShare(route + '/unlock', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password })
        })
      : await requestShare(route, { headers: { Accept: 'application/json' } });
    const data = await response.json();
    if (!response.ok) {
      if (response.status === 404) hidePasswordForm();
      if (response.status === 401) {
        shakePasswordForm();
        unlockPasswordInput.focus();
        unlockPasswordInput.select();
      }
      setVerification('error', data.error || 'Could not open this share.');
      return;
    }
    if (data.passwordRequired) {
      setVerification('locked', 'This share needs a password.');
      showPasswordForm(code, data.type);
      return;
    }
    hidePasswordForm();
    handleOpenedShare(code, data);
    setVerification('success', 'Code verified. Share opened.');
  } catch (err) {
    setVerification('error', 'Could not open this share. Try again.');
  } finally {
    openInFlight = false;
    setButtonLoading(button, false);
    if ($('.code-row').dataset.state === 'success') openBtn.querySelector('.btn-label').textContent = 'View';
    openBtn.disabled = false;
  }
}

openBtn.addEventListener('click', () => openShare());
passwordForm.addEventListener('submit', event => {
  event.preventDefault();
  if (!unlockPasswordInput.value) {
    showToast('Enter the share password to unlock it.', 'error');
    unlockPasswordInput.focus();
    return;
  }
  openShare(null, unlockPasswordInput.value);
});

export { openShare };
