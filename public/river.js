// Bank contours in source pixels, recorded as [y, left bank, right bank].
const terrain = [
  [569,945,973], [575,922,938], [582,910,935], [590,931,956],
  [595,960,987], [600,994,1024], [605,1030,1064], [611,1067,1105],
  [620,1092,1150], [630,1107,1188], [638,1128,1205], [644,1132,1211],
  [651,1101,1198], [660,1070,1164], [668,1039,1121], [680,1002,1092],
  [700,948,1062], [720,893,1057],
];
const mobile = [
  [624,554,571], [629,554,572], [637,515,534], [648,483,507],
  [654,493,514], [664,519,542], [673,554,585], [683,596,641],
  [692,619,659], [704,635,658], [713,612,651], [725,560,623],
  [740,496,580], [754,460,542], [764,444,526], [773,456,524],
  [781,489,563], [793,524,590], [804,551,597], [817,554,579],
  [832,505,562], [850,451,530], [861,464,500], [869,463,495],
  [875,423,491], [890,363,481], [907,384,461], [919,330,447],
  [934,314,406], [948,294,390], [966,332,383],
];

function reflections(canvas, image) {
  const banks = image.currentSrc.includes('/mobile.webp') ? mobile : terrain;
  // Match the recorded contours even when the browser chose a smaller rendition.
  const [refWidth, refHeight] = banks === mobile ? [1260, 1009] : [2172, 724];
  const wavelength = banks === mobile ? 11 : 7;
  const left = Math.min(...banks.map(row => row[1])) - 4;
  const top = banks[0][0] - 4;
  const width = Math.max(...banks.map(row => row[2])) - left + 4;
  const height = banks.at(-1)[0] - top + 4;
  canvas.width = width;
  canvas.height = height;
  canvas.style.left = left / refWidth * 100 + '%';
  canvas.style.top = top / refHeight * 100 + '%';
  canvas.style.width = width / refWidth * 100 + '%';
  canvas.style.height = height / refHeight * 100 + '%';

  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(image, -left, -top, refWidth, refHeight);
  const paint = ctx.getImageData(0, 0, width, height).data;
  const frame = ctx.createImageData(width, height);
  const pixels = frame.data;
  const rows = [];
  let phase = 0;
  for (let i = 1; i < banks.length; i++) {
    const [y0, l0, r0] = banks[i - 1], [y1, l1, r1] = banks[i];
    for (let y = y0; y < y1; y++) {
      const t = (y - y0) / (y1 - y0);
      const a = l0 + t * (l1 - l0) - left;
      const b = r0 + t * (r1 - r0) - left;
      const start = Math.ceil(a), end = Math.floor(b), center = (a + b) / 2;
      const depth = (y - top) / height;
      // The ripples get wider and travel farther per second as they approach the viewer.
      phase += 2 * Math.PI / (wavelength + 22 * depth);
      const offset = (y - top) * width;
      const fade = Math.min(1, depth * 5, (1 - depth) * 7);
      for (let x = start; x < end; x++) {
        const edge = Math.min(1, (x - start) / 10, (end - x) / 10);
        pixels[(offset + x) * 4 + 3] = 220 * edge * fade;
      }
      rows.push({ start, end, center, offset, depth, phase });
    }
  }

  return time => {
    for (const { start, end, center, offset, depth, phase } of rows) {
      const wave = phase - time * 1.85;
      const ripple = phase * 1.67 - time * 2.8;
      const drift = phase * .3 - time * .52 - center * .065;
      for (let x = start; x < end; x++) {
        // Bend the wavefronts with the channel, disturbing only the painted reflections.
        const bend = Math.sin(x * .065 + drift);
        const swell = Math.sin(wave + .53 * bend);
        const crest = Math.sin(ripple + x * .049 + .85 * bend);
        const light = .6 * swell + .4 * crest;
        const sample = (.8 + depth) * light;
        const dy = Math.floor(sample), mix = sample - dy;
        const dest = 4 * (offset + x);
        const src = dest + 4 * dy * width;
        const shine = 14 * light + 32 * Math.max(0, light) ** 6;
        for (let c = 0; c < 3; c++) {
          const value = paint[src + c];
          pixels[dest + c] = value + mix * (paint[src + c + width * 4] - value) + shine;
        }
      }
    }
    ctx.putImageData(frame, 0, 0);
  };
}

export function river(image) {
  const canvas = document.createElement('canvas');
  canvas.className = 'river';
  canvas.setAttribute('aria-hidden', 'true');
  image.parentElement.after(canvas);
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let visible = false, draw, next, last = 0;

  function tick(now) {
    if (now - last >= 1000 / 30 - 1) {
      draw(now / 1000);
      last = now;
    }
    next = requestAnimationFrame(tick);
  }

  function sync() {
    cancelAnimationFrame(next);
    if (visible && draw && !document.hidden) next = requestAnimationFrame(tick);
  }

  function fit() {
    draw = !still.matches && image.naturalWidth ? reflections(canvas, image) : null;
    canvas.hidden = !draw;
    sync();
  }

  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  }).observe(canvas);
  image.addEventListener('load', fit);
  document.addEventListener('visibilitychange', sync);
  still.addEventListener('change', fit);
  if (image.complete) fit();
}
