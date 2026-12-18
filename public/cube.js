import { sceneLight } from './cube-light.js';

const bounded = (x, lo, hi) => Math.min(hi, Math.max(x, lo));
const hex = rgb => '#' + rgb.map(c => bounded(Math.round(c), 0, 255).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

function gilding({ sun, mid, bounce }) {
  const [r, g, b] = mid;
  const warmth = r - b - 55;
  const color = hex([241, 183 - warmth * .34, 96 - warmth * .66]);
  const shade = Math.round((.3 * r + .6 * g + .1 * b - 190) * .32 - 3);
  return { color, shade: bounded(shade, -40, 40), sun, bounce };
}

export const cubeFinishes = Object.fromEntries(
  Object.entries(sceneLight).map(([name, light]) => [name, gilding(light)])
);
cubeFinishes.diagram = {color:'#e4a449', shade:-4, sun:[255, 242, 207], bounce:[107, 81, 51]};

// Tone-map the engraving, keeping the brightest metal glints close to the paper white.
function palette({ color, shade, sun, bounce }) {
  const metal = color.slice(1).match(/../g).map(pair => parseInt(pair, 16));
  const reflected = mix(metal.map(c => c * .54), bounce, .28);
  const gleam = mix(sun, [255, 255, 255], .55);
  const table = new Uint8ClampedArray(256 * 3);
  for (let i = 0; i < 256; i++) {
    const l = 255 * Math.pow(i / 255, 2 ** (-shade / 46));
    const rgb = l < 118 ? mix([18, 12, 8], reflected, l / 118)
      : l < 195 ? mix(reflected, metal, (l - 118) / 77)
      : mix(metal, gleam, (l - 195) / 60);
    table.set(rgb, i * 3);
  }
  return table;
}

export class PaintedCube {
  constructor(image) {
    this.canvas = document.createElement('canvas');
    const width = this.canvas.width = image.naturalWidth;
    const height = this.canvas.height = image.naturalHeight;
    this.pen = this.canvas.getContext('2d');
    this.pen.drawImage(image, 0, 0);
    this.pixels = this.pen.getImageData(0, 0, width, height);
    const { data } = this.pixels;
    this.tones = new Uint8Array(width * height);
    for (let i = 0, j = 0; i < data.length; i += 4, j++) {
      this.tones[j] = Math.round(data[i] * .299 + data[i+1] * .587 + data[i+2] * .114);
    }
  }

  light(scene, overrides) {
    const finish = cubeFinishes[scene];
    const color = overrides?.color ?? finish.color;
    const shade = overrides?.shade ?? finish.shade;
    if (!/^#[a-f\d]{6}$/i.test(color) || !Number.isFinite(shade) || Math.abs(shade) > 40)
      throw new RangeError('Expected a six-digit color and shade between −40 and 40');
    if (scene === this.scene && color === this.color && shade === this.shade) return;
    this.scene = scene;
    this.color = color;
    this.shade = shade;
    this.shadow = hex(finish.bounce.map(c => c * .49));
    const lut = palette({...finish, color, shade});
    const { data } = this.pixels;
    for (let i = 0, j = 0; i < data.length; i += 4, j++) {
      const t = this.tones[j] * 3;
      data[i] = lut[t];
      data[i+1] = lut[t+1];
      data[i+2] = lut[t+2];
    }
    this.pen.putImageData(this.pixels, 0, 0);
    this.levels = [this.canvas];
  }

  // Halve in stages so the fine hatching doesn't sparkle on a moving 20px cube.
  texture(pixels) {
    let i = 0;
    while (this.levels[i].width >= 2 * Math.max(pixels, 1)) {
      if (!this.levels[i+1]) {
        const half = document.createElement('canvas');
        half.width = half.height = this.levels[i].width / 2;
        half.getContext('2d').drawImage(this.levels[i], 0, 0, half.width, half.height);
        this.levels.push(half);
      }
      i++;
    }
    return this.levels[i];
  }
}
