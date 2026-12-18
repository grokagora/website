const patterns = ['tear', 'cipher'];
const storageKey = 'reprise.engraving.v2';
export const defaultEffect = { mode: 'mix', intensity: 60, pointerIntensity: 60, motion: true };
const paper = '#fff6db';
const ink = '#163f3d';
const jade = '#b2e0d1';
const brass = '#da8442';
const maxRadius = 116;

export function artPreferences() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if ([...patterns, 'mix', 'clean'].includes(saved?.mode) && Number.isFinite(saved.intensity)) {
      const intensity = Math.max(0, Math.min(100, saved.intensity));
      if (!Number.isFinite(saved.pointerIntensity)) {
        // Older preferences used one slider for both layers.
        const level = intensity === 47 ? defaultEffect.intensity : intensity;
        return { mode: saved.mode, intensity: level, pointerIntensity: intensity, motion: !!saved.motion };
      }
      const pointerIntensity = Math.max(0, Math.min(100, saved.pointerIntensity));
      return { mode: saved.mode, intensity, pointerIntensity, motion: !!saved.motion };
    }
    if (saved?.mode) return defaultEffect;
    const previous = JSON.parse(localStorage.getItem('reprise.engraving'));
    if (previous?.mode === 'clean' || (patterns.includes(previous?.mode) && previous.intensity === 0)) {
      return { ...defaultEffect, mode: 'clean' };
    }
  } catch {
    // The standalone tour can run with storage disabled.
  }
  return defaultEffect;
}

export function saveArtPreferences(settings) {
  localStorage.setItem(storageKey, JSON.stringify(settings));
}

function stream(seed) {
  let n = seed >>> 0;
  return () => {
    n = (Math.imul(1664525, n) + 1013904223) >>> 0;
    return n / 4294967296;
  };
}

// Centers and radii in source coordinates keep the eyes and gesture clear.
const reserves = {
  lift: [[.35,.24,.13],[.61,.42,.09]],
  'lift-wide': [[.42,.235,.085],[.56,.45,.06]],
  transfer: [[.55,.18,.12],[.19,.55,.09]],
  'transfer-wide': [[.60,.27,.12],[.36,.62,.09]],
  detour: [[.59,.16,.135],[.41,.81,.09]],
  'detour-wide': [[.50,.24,.09],[.43,.84,.065]],
  'detour-right': [[.50,.18,.125],[.54,.73,.08]],
  'detour-right-wide': [[.52,.23,.09],[.52,.8,.075]],
  terrain: [[.855,.14,.071],[.127,.39,.041]],
  mobile: [[.82,.235,.13],[.12,.47,.061]],
  crossing: [[.14,.36,.05],[.86,.36,.05]],
  'crossing-mobile': [[.2,.39,.07],[.81,.39,.07]],
  correspondence: [[.18,.18,.06],[.82,.18,.06]],
  calibration: [[.19,.18,.059],[.81,.18,.059],[.5,.384,.035]],
  'calibration-mobile': [[.095,.17,.077],[.905,.17,.077],[.5,.384,.044]],
  courtyard: [[.88,.18,.06]],
  harbor: [[.185,.29,.056]],
  grove: [[.82,.14,.057]],
  valley: [[.875,.14,.069],[.125,.39,.04]],
  forum: [[.11,.26,.055]],
};

// Positions in the visible frame keep resting marks off the type and recorded paths.
const accents = {
  terrain: [[.07,.55],[.23,.69],[.37,.82],[.586,.79],[.708,.63],[.92,.74]],
  mobile: [[.07,.67],[.34,.81],[.63,.69],[.89,.52]],
  crossing: [[.065,.6],[.26,.46],[.44,.78],[.72,.66],[.93,.48]],
  'crossing-mobile': [[.09,.61],[.35,.76],[.67,.66],[.91,.54]],
  lift: [[.1,.4],[.26,.76],[.7,.73],[.88,.34]],
  'lift-wide': [[.08,.44],[.26,.66],[.38,.83],[.64,.71],[.88,.63]],
  transfer: [[.12,.34],[.39,.81],[.8,.51],[.86,.79]],
  'transfer-wide': [[.09,.7],[.29,.82],[.47,.38],[.73,.54],[.91,.28]],
  detour: [[.12,.33],[.24,.66],[.77,.76],[.9,.45]],
  'detour-wide': [[.09,.55],[.28,.25],[.33,.81],[.67,.67],[.87,.78]],
  calibration: [[.08,.56],[.255,.73],[.415,.34],[.59,.67],[.695,.53],[.921,.4]],
  'calibration-mobile': [[.11,.61],[.305,.52],[.441,.26],[.65,.68],[.787,.52],[.955,.65]],
  forum: [[.13,.66],[.56,.45],[.83,.73]],
};

function artwork(image) {
  const source = image.currentSrc || image.src;
  if (image.dataset.art) return image.dataset.art;
  if (source.includes('/compact/calibration.webp')) return 'calibration-mobile';
  return source.split('/').pop().split('.')[0];
}

// Share the clock so adjacent scenes never change in quick succession.
const activeScenes = new Set();
let changeTimer;

function scheduleChange() {
  if (!activeScenes.size) {
    clearTimeout(changeTimer);
    changeTimer = undefined;
  } else if (changeTimer === undefined) {
    changeTimer = setTimeout(() => {
      changeTimer = undefined;
      const scenes = [...activeScenes];
      scenes[Math.floor(Math.random() * scenes.length)]();
      scheduleChange();
    }, 3000 + Math.random() * 2500);
  }
}

function drawLayer(ctx, image, { mode, zone, alignX = .5, alignY = .5 }, { x: cx, y: cy, radius }, seed, intensity, frame = ctx.canvas) {
  const { width: w, height: h } = frame;
  const amount = intensity / 100;
  const scale = Math.max(w / image.naturalWidth, h / image.naturalHeight);
  const iw = image.naturalWidth * scale, ih = image.naturalHeight * scale;
  const ox = (w - iw) * alignX, oy = (h - ih) * alignY;
  const safe = reserves[artwork(image)] || [];
  const random = stream(seed);
  const size = radius / maxRadius;
  const unit = Math.max(1, Math.round(size));
  ctx.save();
  ctx.beginPath();
  ctx.rect(cx-radius, cy-radius, radius*2, radius*2);
  ctx.clip();

  function block(x,y,width,height,color,alpha) {
    ctx.fillStyle = color;
    ctx.globalAlpha = alpha;
    ctx.fillRect(Math.round(x),Math.round(y),Math.ceil(width),Math.ceil(height));
  }
  function fragment(x,y,width,height,dx,alpha) {
    ctx.globalAlpha = alpha;
    ctx.drawImage(image, (x-ox-dx)/scale, (y-oy)/scale, width/scale, height/scale,
      Math.round(x), Math.round(y), Math.ceil(width), Math.ceil(height));
  }
  const glyphs = '0123456789ABCDEF/+=<>:⋮';
  const density = .4 + .6 * amount;
  const angle = random() * Math.PI * 2;
  const satellites = 1 + Math.round(3 * amount);
  for (let i = 0; i <= satellites; i++) {
    const theta = angle + i * Math.PI * 2 / satellites;
    const offset = radius * (i ? .44 + random() * .19 : .08);
    const x = cx + Math.cos(theta) * offset, y = cy + Math.sin(theta) * offset;
    const u = (x - ox) / iw, v = (y - oy) / ih;
    if (zone === 'sky' && (v < .16 || (v < .62 && u > .27 && u < .73))) continue;
    const treatment = mode === 'mix' ? patterns[(seed + i) % patterns.length] : mode;
    const r = stream(seed ^ Math.imul(i + 1, 7919));
    const s = size * (.66 + r() * .44);
    const dir = r() < .5 ? 1 : -1;
    const pigment = r() < .55 ? jade : paper;
    if (treatment === 'tear') {
      const length = (54 + r() * 90) * s;
      const shift = (12 + r() * 39) * s * dir * density;
      const rows = 3 + Math.floor(r() * 5);
      let top = y;
      for (let j = 0; j < rows; j++) {
        const height = Math.max(unit, Math.round((1 + r() ** 2 * 12) * s * density));
        const left = x + s * (r()-.5) * 55 - length * .5;
        const width = length * (.3 + r() * .75);
        const delta = shift * (.3 + r() * .9) * (r() < .2 ? -1 : 1);
        fragment(left,top,width,height,delta,.98);
        block(left,top,Math.abs(delta)*.5,height,pigment,.62*density);
        block(left+width,top,Math.abs(delta)*.23,height,brass,.58*density);
        if (height > unit * 2) {
          for (let a = 0; a < height; a += 3*unit) block(left,top+a,width,unit,ink,.38*density);
        }
        if (j === 0 || r() < .35) block(left+delta,top,width,unit,pigment,.95*density);
        top += height + Math.round(r() * 3 * s);
      }
    } else if (treatment === 'cipher') {
      const font = Math.max(6,Math.round(12*s));
      ctx.font = '500 ' + font + 'px "Plex Mono",monospace';
      ctx.textBaseline = 'middle';
      const cols = Math.floor(r()*7)+5, rows = Math.floor(r()*3)+1;
      for (let j = 0; j < rows; j++) {
        const a = x - cols*font*.32 + Math.floor((r()-.5)*5)*font*.64;
        const b = y + (j-1)*font;
        const width = Math.ceil((4+r()*(cols-4))*font*.66);
        const dark = r() > .38;
        fragment(a,b,width,font,dir*font*1.25,.86);
        block(a,b,width,font,dark ? ink : paper,density*(.52+.42*r()));
        ctx.fillStyle = dark ? pigment : ink;
        ctx.globalAlpha = .52 + .46*amount;
        for (let k=0;k<Math.floor(width/(font*.64));k++) {
          const key = glyphs[Math.floor(r()*glyphs.length)];
          ctx.fillText(key, a + k*font*.64, b+font*.55);
        }
      }
      block(x-cols*font*.32,y-font*1.6,cols*font*.8,unit,ink,.68*density);
    }
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'destination-in';
  const falloff = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
  falloff.addColorStop(.32, '#000');
  falloff.addColorStop(1, 'transparent');
  ctx.fillStyle = falloff;
  ctx.fillRect(cx-radius, cy-radius, radius*2, radius*2);

  ctx.globalCompositeOperation = 'destination-out';
  for (const [u,v,r] of safe) {
    const x = ox + u*iw, y = oy + v*ih, reach = r*iw;
    if (Math.hypot(x-cx, y-cy) >= radius + reach) continue;
    const fade = ctx.createRadialGradient(x,y,0,x,y,reach);
    fade.addColorStop(0.56,'#000');
    fade.addColorStop(1,'transparent');
    ctx.fillStyle = fade;
    ctx.fillRect(x-reach,y-reach,reach*2,reach*2);
  }
  ctx.restore();
}

export function distortion(canvas, image, options = {}) {
  const settings = { ...artPreferences(), seed: Math.floor(Math.random() * 4294967296), ...options };
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const surface = canvas.closest('.vista, #network, .stage, .visuals') ?? canvas.parentElement;
  const events = new AbortController();
  const passive = { passive: true, signal: events.signal };
  const ctx = canvas.getContext('2d');
  const base = canvas.cloneNode(false);
  canvas.before(base);
  let focus, seed = settings.seed, nextChange = 0;
  let baseSeed = options.seed ?? 872143;

  const background = base.getContext('2d');
  let visible = false, spots = [], animation;

  function syncMotion() {
    if (visible && spots.length && settings.motion && !still.matches && !document.hidden) {
      activeScenes.add(shift);
    } else {
      activeScenes.delete(shift);
      cancelAnimationFrame(animation);
    }
    scheduleChange();
  }

  function shift() {
    const spot = spots[Math.floor(Math.random() * spots.length)];
    const { x, y, radius } = spot;
    const left = Math.floor(x - radius), top = Math.floor(y - radius);
    const side = Math.ceil(2 * radius) + 1;
    const before = document.createElement('canvas');
    before.width = before.height = side;
    const after = before.cloneNode(false);
    before.getContext('2d').drawImage(base, -left, -top);

    // Rebuild only this patch, preserving neighboring marks on narrow screens.
    const patch = after.getContext('2d');
    patch.translate(-left, -top);
    spot.seed = Math.floor(Math.random() * 4294967296);
    for (const mark of spots) {
      if (Math.abs(mark.x - x) > side || Math.abs(mark.y - y) > side) continue;
      drawLayer(patch, image, settings, mark, mark.seed, settings.intensity, base);
    }
    const start = performance.now();
    function blend(now) {
      const t = Math.max(0, Math.min(1, (now - start) / 850));
      const amount = t * t * (3 - 2 * t);
      background.save();
      background.clearRect(left, top, side, side);
      background.globalAlpha = 1 - amount;
      background.drawImage(before, left, top);
      background.globalCompositeOperation = 'lighter';
      background.globalAlpha = amount;
      background.drawImage(after, left, top);
      background.restore();
      if (t < 1) animation = requestAnimationFrame(blend);
    }
    animation = requestAnimationFrame(blend);
  }

  function paint() {
    clear();
    cancelAnimationFrame(animation);
    const box = canvas.getBoundingClientRect();
    if (!background || !box.width || !box.height || !image.complete || !image.naturalWidth ||
        settings.mode === 'clean' || !settings.intensity) {
      base.width = 0;
      spots = [];
      syncMotion();
      return;
    }
    if (options.matchPosition) {
      const [x,y] = getComputedStyle(image).objectPosition.split(' ');
      settings.alignX = parseFloat(x) / 100;
      settings.alignY = parseFloat(y) / 100;
      settings.mirrored = getComputedStyle(surface).transform.startsWith('matrix(-1,');
    }
    const scale = Math.min(2, devicePixelRatio, 2200 / box.width);
    base.width = Math.round(box.width * scale);
    base.height = Math.round(box.height * scale);
    base.style.opacity = Math.sqrt(settings.intensity / 100);
    const points = accents[artwork(image)] ?? accents['detour-wide'];
    const radius = Math.min(102, Math.max(50, box.width * .078), box.height * .27) * scale;
    spots = points.map(([u,v], i) => ({
      x: u * base.width, y: v * base.height, radius, seed: baseSeed + i * 7919,
    }));
    for (const spot of spots) {
      drawLayer(background, image, settings, spot, spot.seed, settings.intensity);
    }
    syncMotion();
  }

  function clear() {
    if (!focus) return;
    const { x, y, radius } = focus;
    ctx.clearRect(x-radius, y-radius, radius*2, radius*2);
    focus = null;
  }

  function hover(event) {
    if (event.pointerType === 'touch' || event.buttons || document.hidden) return clear();
    if (!ctx || settings.mode === 'clean' || !settings.pointerIntensity || !image.complete || !image.naturalWidth) return clear();
    const box = canvas.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX >= box.right ||
        event.clientY < box.top || event.clientY >= box.bottom) return clear();
    if (surface.contains(event.target.closest('a, button, input, select'))) return clear();

    const scale = Math.min(2, devicePixelRatio, 2200 / box.width);
    const w = Math.round(box.width * scale), h = Math.round(box.height * scale);
    if (!w || !h) return clear();
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      focus = null;
    }
    const x = Math.round((settings.mirrored ? box.right - event.clientX : event.clientX - box.left) * scale);
    const y = Math.round((event.clientY - box.top) * scale);
    if (focus?.x === x && focus.y === y) return;
    const radius = Math.round(Math.min(maxRadius, Math.max(48, box.width * .1), box.height * .36) * scale);

    // Vary the pattern less often than its position so it tracks even fast moves.
    const now = performance.now();
    if (!focus || now >= nextChange) {
      seed = focus && settings.motion && !still.matches ? Math.floor(Math.random() * 4294967296) : settings.seed;
      nextChange = now + 105 + Math.random() * 110;
    }
    clear();
    focus = { x, y, radius };
    drawLayer(ctx, image, settings, focus, seed, settings.pointerIntensity);
  }

  // Enter events can fire when scrolling moves a scene under a stationary cursor.
  surface.addEventListener('pointermove', hover, passive);
  surface.addEventListener('pointerleave', clear, passive);
  surface.addEventListener('pointercancel', clear, passive);
  surface.addEventListener('pointerdown', clear, passive);
  surface.addEventListener('wheel', clear, passive);
  window.addEventListener('scroll', clear, { ...passive, capture: true });
  window.addEventListener('blur', clear, passive);
  window.addEventListener('resize', clear, passive);
  document.addEventListener('visibilitychange', syncMotion, passive);
  document.addEventListener('visibilitychange', clear, passive);
  const viewport = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    syncMotion();
  });
  viewport.observe(canvas);
  const observer = new ResizeObserver(paint);
  observer.observe(canvas);
  image.addEventListener('load', paint, passive);
  image.addEventListener('error', paint, passive);
  still.addEventListener('change', clear, passive);
  still.addEventListener('change', syncMotion, passive);
  if (!options.mode) {
    window.addEventListener('storage', event => {
      if (event.key !== storageKey) return;
      Object.assign(settings, artPreferences());
      paint();
    }, passive);
  }

  return {
    update(next) {
      Object.assign(settings, next);
      baseSeed = next.seed ?? baseSeed;
      paint();
    },
    dispose() {
      events.abort();
      observer.disconnect();
      viewport.disconnect();
      visible = false;
      syncMotion();
      base.remove();
      clear();
    },
  };
}
