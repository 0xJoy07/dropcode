import { setupLanguagePicker } from './languagePicker.js';
import { detectLanguage } from '../../shared/language.js';
import { languageFromFilename, withLanguageExtension, $, LANG_INFO } from '../../shared/config.js';
import { dropZone, selectedFileEl, selectedFile } from './filePicker.js';

const sendCard = $('#sendCard');
const textTab = $('#textTab');
const codeTab = $('#codeTab');
const fileTab = $('#fileTab');
const textPane = $('#textPane');
const editorArea = $('#editorArea');
const sendText = $('#sendText');
const editorGutter = $('#editorGutter');
const editorFileName = $('#editorFileName');
const editorFileMeta = $('#editorFileMeta');
const editorHint = $('#editorHint');

const shareNameInput = $('#shareNameInput');

const nameFields = [editorFileName, shareNameInput];
for (const field of nameFields) {
  field.addEventListener('input', () => {
    shareNames[activeTab] = field.value;
    if (!isTextMode()) return;
    if (activeTab === 'code') {
      const inferred = languageFromFilename(field.value, language.value);
      if (inferred || !field.value.trim()) picker.select(inferred);
    }
    syncEditorName(true);
  });
  field.addEventListener('blur', () => syncEditorName());
  field.addEventListener('keydown', event => {
    if (isTextMode() && event.key === 'Enter' && !event.isComposing) {
      event.preventDefault();
      sendText.focus();
    }
  });
}
editorFileName.addEventListener('focus', () => editorFileName.select());

let activeTab = 'text';
export let lastEditorTab = 'text';

let gutterLines = 0;

const language = $('#language');
const filePane = $('#filePane');
const picker = setupLanguagePicker(language, syncEditorName);

function currentLanguage() {
  return activeTab === 'code' ? language.value || detectLanguage(sendText.value) : 'plaintext';
}

const EDITOR_HINTS = {
  text: 'Indentation and line breaks are kept exactly as written • up to 200,000 characters.',
  code: 'Rename in either field. A file extension sets the language, or choose one from the menu.',
  file: 'Files up to 50 MB. Executables and scripts like .exe, .bat or .sh are blocked.',
};
const NAME_PLACEHOLDERS = {
  text: 'Optional — e.g. meeting notes',
  code: 'Optional — e.g. auth-helper.py',
  file: 'Optional — rename this file',
};

const shareNames = { text: '', code: '', file: '' };

const TAB_BUTTONS = { text: textTab, code: codeTab, file: fileTab };
const isTextMode = () => activeTab === 'text' || activeTab === 'code';

function syncFilePane() {
  dropZone.hidden = Boolean(selectedFile);
  selectedFileEl.hidden = !selectedFile;
}

function currentShareName() {
  const name = shareNames[activeTab].trim();
  if (!isTextMode() || !name) return name;
  return withLanguageExtension(name, LANG_INFO[currentLanguage()][1]);
}

function syncEditorName(editing = false) {
  if (!isTextMode()) return;
  const [label, filename] = LANG_INFO[currentLanguage()];
  editorFileMeta.textContent = activeTab === 'code' ? label : 'UTF-8';
  editorFileName.placeholder = filename;
  const value = editing ? shareNames[activeTab] : currentShareName();
  for (const field of nameFields) {
    if (field.value !== value) field.value = value;
  }
}

function syncNameInput() {
  if (!isTextMode()) shareNameInput.value = shareNames.file;
  shareNameInput.placeholder = NAME_PLACEHOLDERS[activeTab];
}

function setActiveTab(tab) {
  picker.close();
  activeTab = TAB_BUTTONS[tab] ? tab : 'text';
  const textMode = isTextMode();
  if (textMode) lastEditorTab = activeTab;

  Object.keys(TAB_BUTTONS).forEach((key) => {
    const button = TAB_BUTTONS[key];
    const on = key === activeTab;
    button.tabIndex = on ? 0 : -1;
    button.classList.toggle('active', on);
    button.setAttribute('aria-selected', on ? 'true' : 'false');
  });

  filePane.hidden = textMode;
  textPane.hidden = !textMode;
  editorArea.classList.toggle('mode-text', textMode);
  editorArea.classList.toggle('mode-file', !textMode);

  if (textMode) {
    language.hidden = activeTab !== 'code';
    sendText.placeholder = activeTab === 'code' ? 'Paste your code here...' : 'Paste or type your text here...';
    textPane.setAttribute('aria-labelledby', activeTab === 'code' ? 'codeTab' : 'textTab');
    syncEditorName();
  }

  syncNameInput();
  editorHint.textContent = EDITOR_HINTS[activeTab];
  syncFilePane();
}

function updateEditorGutter() {
  const count = Math.max(1, sendText.value.split('\n').length);
  if (count !== gutterLines) {
    let out = '';
    for (let i = 1; i <= count; i += 1) out += (i === 1 ? '' : '\n') + i;
    editorGutter.textContent = out;
    gutterLines = count;
  }
  editorGutter.scrollTop = sendText.scrollTop;
}

sendText.addEventListener('input', updateEditorGutter);
sendText.addEventListener('scroll', () => { editorGutter.scrollTop = sendText.scrollTop; });

const tabs = Object.keys(TAB_BUTTONS);
for (const [index, tab] of tabs.entries()) {
  TAB_BUTTONS[tab].addEventListener('click', () => setActiveTab(tab));
  TAB_BUTTONS[tab].addEventListener('keydown', event => {
    const next = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: tabs.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setActiveTab(tabs[(next + tabs.length) % tabs.length]);
    TAB_BUTTONS[activeTab].focus();
  });
}

let detectionTimer;

sendText.addEventListener('input', () => {
  clearTimeout(detectionTimer);
  if (activeTab === 'code' && !language.value) detectionTimer = setTimeout(() => syncEditorName(nameFields.includes(document.activeElement)), 180);
});

function resetLanguage() {
  picker.reset();
}

export { currentLanguage, resetLanguage, sendText, activeTab, isTextMode, syncFilePane, setActiveTab, shareNameInput, shareNames, currentShareName, syncEditorName, updateEditorGutter, sendCard };
