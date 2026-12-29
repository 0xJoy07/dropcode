import { LANG_INFO, MAX_TEXT_LENGTH, MAX_FILE_SIZE, UPLOAD_CHUNK_SIZE, $, BLOCKED_EXTENSIONS } from '../../shared/config.js';
import { showToast } from '../../shared/toast.js';
import { setButtonLoading, byteLength } from '../../shared/format.js';
import { requestShare } from '../../shared/api.js';
import { currentLanguage, resetLanguage, sendText, shareNameInput, activeTab, shareNames, isTextMode, currentShareName, syncEditorName, updateEditorGutter } from './editor.js';
import { dropZone, selectedFile, clearSelectedFile, focusDropTarget } from './filePicker.js';
import { burnCheckbox, passwordField, passwordInput, getSelectedExpiry, getSelectedViews, setPasswordEnabled } from './options.js';
import { showSuccess } from './success.js';

const shareBtn = $('#shareBtn');
const clearSendBtn = $('#clearSendBtn');

function buildUploadName(customName, originalName) {
  const clean = String(customName || '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/[\\/]+/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return originalName || 'file';
  if (/\.[A-Za-z0-9]{1,10}$/.test(clean)) return clean;

  const orig = String(originalName || '');
  const dot = orig.lastIndexOf('.');
  if (dot > 0) {
    const ext = orig.slice(dot);
    if (/^\.[A-Za-z0-9]{1,10}$/.test(ext)) return clean + ext;
  }
  return clean;
}

function hasBlockedExtension(name) {
  const match = /\.([A-Za-z0-9]+)$/.exec(String(name || ''));
  return Boolean(match && BLOCKED_EXTENSIONS.has(match[1].toLowerCase()));
}

// Keep drafts in memory only. Never persist pasted code, files or passwords.
window.addEventListener('beforeunload', event => {
  if (!sendText.value && !selectedFile && !Object.values(shareNames).some(name => name.trim())) return;
  event.preventDefault();
  event.returnValue = true;
});

function clearSendEntry() {
  const hadContent = sendText.value.length > 0
    || Boolean(selectedFile)
    || Object.keys(shareNames).some((key) => String(shareNames[key] || '').trim().length > 0)
    || Boolean(passwordInput.value)
    || Boolean(passwordField.classList.contains('is-on'));

  sendText.value = '';
  sendText.scrollTop = 0;
  updateEditorGutter();
  clearSelectedFile();
  Object.keys(shareNames).forEach((key) => { shareNames[key] = ''; });
  if (shareNameInput) shareNameInput.value = '';
  resetLanguage();
  syncEditorName();
  setPasswordEnabled(false, false);

  if (isTextMode()) sendText.focus({ preventScroll: true });
  else dropZone.focus({ preventScroll: true });

  if (hadContent) showToast('Send box cleared — add your next text, code, file or image.', 'info');
}

function createUploadId() {
  const bytes = new Uint8Array(16);
  if (globalThis.crypto && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function uploadFileInChunks(file, uploadName, options) {
  const uploadId = createUploadId();
  const chunkCount = Math.ceil(file.size / UPLOAD_CHUNK_SIZE);
  for (let index = 0; index < chunkCount; index += 1) {
    const start = index * UPLOAD_CHUNK_SIZE;
    const chunk = file.slice(start, Math.min(start + UPLOAD_CHUNK_SIZE, file.size));
    const response = await requestShare('chunk', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/octet-stream',
        Accept: 'application/json',
        'x-upload-id': uploadId,
        'x-chunk-index': String(index),
        'x-chunk-count': String(chunkCount)
      },
      body: chunk
    });
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      const error = new Error(data.error || 'Could not upload the file. Please try again.');
      error.userMessage = true;
      throw error;
    }
  }

  return requestShare('file/complete', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      uploadId,
      chunkCount,
      originalName: uploadName,
      mime: file.type || 'application/octet-stream',
      expiryMinutes: options.expiryMinutes,
      maxViews: options.maxViews,
      burnAfterRead: options.burnAfterRead,
      password: options.password || undefined
    })
  });
}

async function handleShare() {
  const isFileMode = activeTab === 'file';
  const sharingFile = isFileMode ? selectedFile : null;
  const sharingText = isFileMode ? '' : sendText.value;

  if (isFileMode) {
    if (!selectedFile) {
      showToast('Choose a file first — drop one, browse, or paste an image.', 'error');
      focusDropTarget();
      return;
    }
    if (selectedFile.size > MAX_FILE_SIZE) {
      showToast('File is too large. Maximum size is ' + MAX_FILE_SIZE / 1048576 + ' MB.', 'error');
      return;
    }
  } else {
    if (!sharingText.trim()) {
      showToast('Write or paste something to share first.', 'error');
      sendText.focus();
      return;
    }
    if (sharingText.length > MAX_TEXT_LENGTH) {
      showToast('Text is too long. Maximum is 200,000 characters.', 'error');
      sendText.focus();
      return;
    }
  }

  const password = passwordInput.value;
  if (password && password.length < 4) {
    showToast('Password must be at least 4 characters.', 'error');
    setPasswordEnabled(true, false);
    passwordInput.focus();
    return;
  }

  const language = currentLanguage();
  const kind = activeTab;
  const submittedName = shareNames[kind];
  const customName = currentShareName();
  let uploadName = sharingFile ? sharingFile.name : '';
  if (isFileMode && customName) {
    uploadName = buildUploadName(customName, sharingFile.name);
    if (hasBlockedExtension(uploadName)) {
      showToast('That name ends with a blocked file type. Please choose another name.', 'error');
      if (shareNameInput) {
        shareNameInput.focus();
        shareNameInput.select();
      }
      return;
    }
  }

  const expiryMinutes = getSelectedExpiry();
  const burnAfterRead = burnCheckbox.checked;
  const maxViews = burnAfterRead ? 1 : Number(getSelectedViews());

  setButtonLoading(shareBtn, true, 'Sharing…');
  if (clearSendBtn) {
    clearSendBtn.disabled = true;
    clearSendBtn.title = 'Wait for the upload to finish before clearing.';
  }

  try {
    let response;
    if (isFileMode && sharingFile.size > UPLOAD_CHUNK_SIZE) {
      response = await uploadFileInChunks(sharingFile, uploadName, {
        expiryMinutes, maxViews, burnAfterRead, password
      });
    } else if (isFileMode) {
      const form = new FormData();
      form.append('file', sharingFile, uploadName);
      form.append('expiryMinutes', String(expiryMinutes));
      form.append('maxViews', String(maxViews));
      form.append('burnAfterRead', String(burnAfterRead));
      if (password) form.append('password', password);
      response = await requestShare('file', {
        method: 'POST',
        headers: { Accept: 'application/json' },
        body: form
      });
    } else {
      const payload = {
        text: sharingText,
        filename: customName || undefined,
        language,
        expiryMinutes,
        maxViews,
        burnAfterRead,
        password: password || undefined
      };
      response = await requestShare('text', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(payload)
      });
    }

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      showToast(data.error || 'Could not create the share. Please try again.', 'error');
      return;
    }

    const textName = LANG_INFO[language][1];
    const detail = {
      code: data.code,
      creatorToken: data.creatorToken,
      type: isFileMode ? 'file' : 'text',
      kind: isFileMode ? (sharingFile.type.indexOf('image/') === 0 ? 'image' : 'file') : kind,
      name: isFileMode ? uploadName : (customName || textName),
      size: isFileMode ? sharingFile.size : byteLength(sharingText),
      mime: isFileMode ? (sharingFile.type || '') : 'text/plain',
      expiryMinutes,
      maxViews,
      burnAfterRead,
      expiresAt: data.expiresAt
    };
    document.dispatchEvent(new CustomEvent('share-created', { detail }));

    // Keep drafts from the other pane and edits made while the request was in flight.
    const unchanged = isFileMode ? selectedFile === sharingFile : sendText.value === sharingText;
    if (isFileMode && unchanged) clearSelectedFile();
    if (!isFileMode && unchanged) {
      sendText.value = '';
      updateEditorGutter();
    }
    if (unchanged && shareNames[kind] === submittedName) shareNames[kind] = '';
    showSuccess(data.code, data.expiresAt, expiryMinutes, { burnAfterRead, maxViews });
    showToast(`Share created! Your code is ${data.code}.`, 'success');
  } catch (err) {
    showToast(err.userMessage ? err.message : 'Network error. Could not create the share. Please try again.', 'error');
  } finally {
    setButtonLoading(shareBtn, false);
    if (clearSendBtn) {
      clearSendBtn.disabled = false;
      clearSendBtn.removeAttribute('title');
    }
  }
}

shareBtn.addEventListener('click', handleShare);

if (clearSendBtn) {
  clearSendBtn.addEventListener('click', clearSendEntry);
}
