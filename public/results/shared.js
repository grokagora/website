import icons from '/vendor/icons.js';
import { distortion } from '/brand/distortion.js?v=c4e3f921';

for (const print of document.querySelectorAll('.print')) {
  distortion(print.querySelector('canvas'), print.querySelector('img'), {zone: 'sky'});
}

export const $ = selector => document.querySelector(selector);
export const icon = key => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + icons[key] + '</svg>';
document.querySelectorAll('[data-icon]').forEach(el => { el.outerHTML = icon(el.dataset.icon); });

function manualCopy(text) {
  const dialog = document.createElement('dialog');
  dialog.className = 'copy-dialog';
  dialog.setAttribute('aria-labelledby', 'copy-heading');
  dialog.innerHTML = `
    <h2 id="copy-heading">Copy text</h2>
    <button type="button" aria-label="Close">${icon('x')}</button>
    <p id="copy-help">Automatic copying is unavailable. Use your device’s Copy command on the selected text.</p>
    <textarea readonly autofocus rows="5" aria-label="Text to copy" aria-describedby="copy-help"></textarea>`;
  const field = dialog.querySelector('textarea');
  field.value = text;
  dialog.querySelector('button').onclick = () => dialog.close();
  dialog.onclose = () => dialog.remove();
  document.body.append(dialog);
  dialog.showModal();
  field.select();
}

let timer;
export async function copy(text, label) {
  try {
    await navigator.clipboard.writeText(text);
    const notice = $('#notice');
    notice.textContent = label;
    clearTimeout(timer);
    timer = setTimeout(() => { notice.textContent = ''; }, 2600);
  } catch {
    manualCopy(text);
  }
}

export async function load(name) {
  const res = await fetch('/results/' + name);
  if (!res.ok) throw Error('Could not load ' + name);
  return res.json();
}
