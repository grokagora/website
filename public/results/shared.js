import icons from '/vendor/icons.js';
import { distortion } from '/brand/distortion.js';

for (const print of document.querySelectorAll('.print')) {
  distortion(print.querySelector('canvas'), print.querySelector('img'), {zone: 'sky'});
}

export const $ = selector => document.querySelector(selector);
export const icon = key => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + icons[key] + '</svg>';
document.querySelectorAll('[data-icon]').forEach(el => { el.outerHTML = icon(el.dataset.icon); });

let timer;
export async function copy(text, label) {
  try {
    await navigator.clipboard.writeText(text);
    const notice = $('#notice');
    notice.textContent = label;
    clearTimeout(timer);
    timer = setTimeout(() => { notice.textContent = ''; }, 2600);
  } catch {
    window.prompt('Select and copy the text', text);
  }
}

export async function load(name) {
  const res = await fetch('/results/' + name);
  if (!res.ok) throw Error('Could not load ' + name);
  return res.json();
}
