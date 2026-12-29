import { $, LANG_INFO } from '../../shared/config.js';

export function setupLanguagePicker(trigger, onChange) {
  const menu = $('#languageMenu');
  const search = $('#languageSearch');
  const list = $('#languageOptions');
  const empty = menu.querySelector('[role=status]');
  document.body.append(menu);

  const entries = Object.entries(LANG_INFO).sort((a, b) => a[1][0].localeCompare(b[1][0]));
  entries.unshift(['', ['Auto', '']]);
  const options = entries.map(([id, [label, file]]) => {
    const item = document.createElement('button');
    item.type = 'button';
    item.value = id;
    item.textContent = label;
    const hint = document.createElement('small');
    hint.textContent = id ? file.slice(Math.max(0, file.lastIndexOf('.'))) : 'Detect';
    item.dataset.search = [id, label, hint.textContent].join(' ').toLowerCase();
    item.append(hint);
    item.addEventListener('click', () => {
      select(id);
      close();
      trigger.focus();
      onChange();
    });
    list.append(item);
    return item;
  });

  function select(id) {
    trigger.value = id;
    const label = id ? LANG_INFO[id][0] : 'Auto';
    trigger.querySelector('span').textContent = label;
    trigger.setAttribute('aria-label', 'Code language: ' + label);
    for (const option of options) option.setAttribute('aria-pressed', String(option.value === id));
  }

  function filter() {
    const query = search.value.trim().toLowerCase();
    for (const option of options) {
      option.hidden = !option.dataset.search.includes(query);
    }
    empty.hidden = options.some(option => !option.hidden);
    list.scrollTop = 0;
  }

  function position() {
    if (menu.hidden) return;
    const rect = trigger.getBoundingClientRect();
    const below = innerHeight - rect.bottom;
    const above = below < 310 && rect.top > below;
    menu.style.left = Math.max(8, Math.min(rect.right - menu.offsetWidth, innerWidth - menu.offsetWidth - 8)) + 'px';
    menu.style.maxHeight = Math.min(340, (above ? rect.top : below) - 16) + 'px';
    menu.style.top = above ? 'auto' : rect.bottom + 6 + 'px';
    menu.style.bottom = above ? innerHeight - rect.top + 6 + 'px' : 'auto';
  }

  function close() {
    menu.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
  }

  function open() {
    menu.hidden = false;
    trigger.setAttribute('aria-expanded', 'true');
    search.value = '';
    filter();
    position();
    search.focus({ preventScroll: true });
    list.querySelector('[aria-pressed=true]').scrollIntoView({ block: 'nearest' });
  }

  trigger.addEventListener('click', () => menu.hidden ? open() : close());
  trigger.addEventListener('keydown', event => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      open();
    }
  });
  search.addEventListener('input', filter);
  menu.addEventListener('keydown', event => {
    if (event.key === 'Escape' || event.key === 'Tab') {
      close();
      trigger.focus();
      return;
    }
    const visible = options.filter(option => !option.hidden);
    if (event.key === 'Enter' && event.target === search) {
      event.preventDefault();
      visible[0]?.click();
    }
    if (!['ArrowDown', 'ArrowUp'].includes(event.key)) return;
    event.preventDefault();
    const index = visible.indexOf(event.target);
    const next = event.key === 'ArrowDown' ? index + 1 : index < 0 ? visible.length - 1 : index - 1;
    (visible[next] || search).focus();
  });
  function dismiss(event) {
    if (!menu.hidden && !trigger.contains(event.target) && !menu.contains(event.target)) close();
  }
  document.addEventListener('pointerdown', dismiss);
  document.addEventListener('focusin', dismiss);
  window.addEventListener('resize', position);
  window.addEventListener('scroll', position, true);
  select('');
  return { close, select, reset: () => { close(); select(''); } };
}
