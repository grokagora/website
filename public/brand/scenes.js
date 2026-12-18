import { distortion } from './distortion.js?v=c4e3f921';

for (const image of document.querySelectorAll('.scenes img')) {
  const frame = document.createElement('span');
  frame.className = 'illustration';
  image.before(frame);
  frame.append(image);
}

for (const frame of document.querySelectorAll('.illustration')) {
  const canvas = document.createElement('canvas');
  canvas.className = 'digital-effect';
  canvas.setAttribute('aria-hidden', 'true');
  frame.append(canvas);
  distortion(canvas, frame.querySelector('img'), {matchPosition:true});
}
