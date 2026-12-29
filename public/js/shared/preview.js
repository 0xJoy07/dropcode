import { IMAGE_PREVIEW_TYPES, LANG_INFO } from './config.js';
import { detectLanguage, highlightCode } from './language.js';

export function buildCodeView(text, highlightedHtml) {
  const view = document.createElement('div');
  view.className = 'code-view';

  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const gutter = document.createElement('div');
  gutter.className = 'code-gutter';
  gutter.setAttribute('aria-hidden', 'true');
  let numbers = '';
  for (let i = 1; i <= lines.length; i += 1) numbers += (i === 1 ? '' : '\n') + i;
  gutter.textContent = numbers;

  const pre = document.createElement('pre');
  pre.className = 'code-pre';
  const code = document.createElement('code');
  code.className = 'hljs';
  if (typeof highlightedHtml === 'string') code.innerHTML = highlightedHtml;
  else code.textContent = lines.join('\n');
  pre.appendChild(code);

  view.append(gutter, pre);
  return view;
}

const extensions = new Map(Object.entries(LANG_INFO).map(([key, [, name]]) => [name.split('.').pop(), key]));
const media = { mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', ogg: 'audio/ogg', mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp', avif: 'image/avif' };

const pendingPreviews = new WeakMap();

export function clearPreview(stage) {
  if (!stage) return;
  pendingPreviews.get(stage)?.abort();
  pendingPreviews.delete(stage);
  const src = stage.querySelector('[src]')?.src;
  if (src?.startsWith('blob:')) URL.revokeObjectURL(src.split('#')[0]);
  stage.replaceChildren();
  stage.hidden = true;
}

export async function preview(stage, name, mime, source) {
  clearPreview(stage);
  stage.hidden = false;
  const status = document.createElement('p');
  status.textContent = 'Loading preview...';
  stage.append(status);
  const ext = name.split('.').pop().toLowerCase();
  const type = Object.hasOwn(media, ext) ? media[ext] : mime.toLowerCase();
  const kind = IMAGE_PREVIEW_TYPES.test(type) ? 'img'
    : type === 'application/pdf' ? 'iframe'
    : /^(audio|video)\/[\w.+-]+$/.test(type) ? type.split('/')[0] : '';
  const text = type.startsWith('text/') || extensions.has(ext) ||
    /^(csv|log|tsx|jsx|mjs|cjs|h|hpp|yml|toml|vue|svelte|svg|env|conf|tsv|dart|scala|ps1|sh|ipynb|tex|rs)$/.test(ext);
  if (!kind && !text) {
    status.textContent = 'This format has no browser preview.';
    return;
  }
  const controller = new AbortController();
  pendingPreviews.set(stage, controller);
  try {
    let blob = source;
    if (typeof source === 'string') {
      const response = await fetch(source, { signal: controller.signal });
      if (!response.ok) throw new Error();
      blob = await response.blob();
    }
    if (text && !kind) {
      const sample = await blob.slice(0, 200000).text();
      if (!stage.contains(status)) return;
      const language = extensions.get(ext) || detectLanguage(sample);
      status.replaceWith(buildCodeView(sample, highlightCode(sample, language)));
      if (blob.size > 200000) stage.append('Showing the first 200 KB.');
      else if (!sample) stage.append('Empty file');
      return;
    }
    if (!stage.contains(status)) return;
    const element = document.createElement(kind);
    element.title = name;
    if (kind === 'img') {
      element.className = 'received-image';
      element.alt = name;
    } else if (kind !== 'iframe') {
      element.controls = true;
      element.preload = 'metadata';
    }
    element.addEventListener('error', () => {
      URL.revokeObjectURL(url);
      status.textContent = 'This browser could not display the file.';
      element.replaceWith(status);
    });
    const url = URL.createObjectURL(blob.slice(0, blob.size, type));
    element.src = kind === 'iframe' ? url + '#view=FitH' : url;
    status.replaceWith(element);
  } catch {
    if (!controller.signal.aborted) status.textContent = 'Preview unavailable. Check the file or try again.';
  } finally {
    if (pendingPreviews.get(stage) === controller) pendingPreviews.delete(stage);
  }
}
