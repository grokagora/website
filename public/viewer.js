const clamp = (x, min, max) => Math.max(min, Math.min(x, max));

// Coordinates in the uncropped paintings. Start and target lie on the stone or water.
const wide = {
  straight: {
    start: [887, 469], target: [1065, 465], grip: [972, 411], size: 28, height: 45,
    fingers: 'M916 381L935 386Q969 399 961 408Q956 411 935 399L917 396Z M962 382Q971 405 986 403L984 386Z',
    divider: 'M929 454L996 424L1012 422L1013 449L949 485L929 485Z',
  },
  diagonal: {
    start: [849, 528], target: [620, 563], grip: [641, 545], size: 28, height: 39,
    fingers: 'M685 487Q638 529 649 538Q654 540 663 525L699 493Z M614 500L621 530Q638 547 639 519L634 501Z',
  },
  left: { start: [762, 765], target: [974, 709], size: 35, height: 76 },
  right: { start: [915, 760], target: [693, 748], size: 39, height: 80 },
};
const square = {
  straight: {
    start: [608, 617], target: [837, 615], grip: [748, 548], size: 36, height: 52,
    fingers: 'M670 520Q746 531 736 547Q734 551 713 547L670 545Z M717 506Q742 537 757 532L758 515Z',
    divider: 'M664 601L749 564L773 562L773 592L688 645L664 645Z',
  },
  diagonal: {
    start: [489, 711], target: [207, 746], grip: [242, 708], size: 36, height: 51,
    fingers: 'M300 642Q242 692 257 700Q262 702 274 680L314 645Z M205 649L216 693Q238 706 238 675L230 650Z',
  },
  left: { start: [533, 1058], target: [824, 969], size: 54, height: 115 },
  right: { start: [673, 976], target: [409, 926], size: 55, height: 106 },
};

function project(run, { layout, adapted }, landscape) {
  const { frames, side } = run;
  const pool = layout === 'bypass';
  const around = pool && side !== 'straight';
  const key = pool ? (side === 'right' ? 'right' : 'left') : layout;
  const art = (landscape ? wide : square)[key];
  const { start, target, height, size } = art;
  const { block: [x0, y0, z0], target: [tx, ty] } = frames[0];
  const progress = y => (y - y0) / (ty - y0);
  const across = ([x, y]) => x - x0 - progress(y) * (tx - x0);
  const reach = Math.max(.06, ...frames.map(f => Math.abs(across(f.block))));
  const rise = Math.max(.04, ...(adapted || run).frames.map(f => f.block[2] - z0));
  const half = size * .47;
  const bias = layout === 'straight' ? art.grip[0] - (start[0] + target[0]) / 2 : 0;

  function point({ block }) {
    const u = progress(block[1]);
    const lift = Math.max(0, (block[2] - z0) / rise);
    const offset = across(block);
    const bend = clamp(offset * (side === 'right' ? 1 : -1) / reach, 0, 1);
    const arc = 4 * u * (1 - u);
    const t = around ? u : u + .18 * Math.min(1, lift) * (1 - 2 * u);
    const x = start[0] + (target[0] - start[0]) * t + bias * arc * lift;
    const floor = start[1] + (target[1] - start[1]) * t + (around ? height * bend : 38 * offset);
    const altitude = lift * (around ? size * .32 : height * (.66 + .34 * arc));
    return { x, y: floor - half - altitude, floor, water: pool && u > .44, lift };
  }

  const poster = point(frames[0]);
  if (art.grip) {
    const [x, y] = art.grip;
    const floor = start[1] + (target[1] - start[1]) * (x - start[0]) / (target[0] - start[0]);
    Object.assign(poster, { x, y, floor, lift: Math.max(0, (floor - y - half) / height) });
  }
  return { ...art, point, poster, width: landscape ? 1774 : 1254, height: landscape ? 887 : 1254 };
}

function shadow(pen, { x, floor, water, lift }, size) {
  pen.save();
  pen.translate(x + size * (.14 + .26 * lift), floor);
  pen.scale(size * (.83 + lift * .35), size * (.23 + lift * .07));
  const shade = pen.createRadialGradient(0, 0, 0, 0, 0, 1);
  shade.addColorStop(0, '#482608');
  shade.addColorStop(.52, '#703f197d');
  shade.addColorStop(1, '#69340700');
  pen.fillStyle = shade;
  pen.globalAlpha = .7 / (1 + 1.8 * lift);
  pen.fillRect(-1, -1, 2, 2);
  if (water) {
    pen.fillStyle = '#ffcf70';
    for (let i = 0; i < 6; i++) {
      pen.globalAlpha = (.65 - i * .08) / (1 + lift);
      pen.fillRect(-.65 + Math.sin(i * 4) * .12, .23 + i * .58, .92 - i * .09, .31);
    }
  }
  pen.restore();
}

function cube(pen, { x, y }, size) {
  pen.save();
  pen.translate(x, y);
  pen.scale(size / 32, size / 32);
  pen.lineJoin = 'round';
  function face(corners, top, base) {
    const color = pen.createLinearGradient(-5, -12, 4, 15);
    color.addColorStop(0, top);
    color.addColorStop(1, base);
    pen.beginPath();
    for (const [a, b] of corners) pen.lineTo(a, b);
    pen.closePath();
    pen.fillStyle = color;
    pen.fill();
    pen.strokeStyle = '#8f571cd9';
    pen.lineWidth = .7;
    pen.stroke();
  }
  face([[-16,-10],[-3,-16],[16,-13],[4,-6]], '#fff5ae', '#e7a036');
  face([[4,-6],[16,-13],[16,9],[4,16]], '#b97d23', '#905217');
  face([[-16,-10],[4,-6],[4,16],[-16,12]], '#ffd16a', '#c17d24');
  pen.strokeStyle = '#fff2b1';
  pen.lineWidth = 1.1;
  pen.stroke(new Path2D('M-16 -10L4 -6L16 -13M4 -6V15'));
  pen.strokeStyle = '#ffdb866e';
  pen.lineWidth = .8;
  pen.stroke(new Path2D('M-13 9V-6L1 -3V12ZM-6 7L-10 1L-6 -2L-2 2Z'));
  pen.lineWidth = .55;
  pen.strokeStyle = '#ffd79960';
  pen.stroke(new Path2D('M6 -5L15 0M6 -2L15 3M6 1L15 6M6 4L15 9M6 7L12 11M6 10L9 12'));
  pen.restore();
}

export function viewer(el) {
  const painting = el.closest('.stage')?.querySelector('#tableau');
  const canvas = document.createElement('canvas');
  const pen = canvas.getContext('2d', { alpha: true });
  if (!pen || typeof Path2D === 'undefined') throw new Error('Canvas paths unavailable');
  el.append(canvas);

  let width, height, density, run, geometry, sample, trace;
  let show = false, scale = 1, left = 0, top = 0, drag;

  function draw() {
    if (!trace) return;
    const { pixel, x0, y0, art, route, foreground, divider } = trace;
    const block = sample ? art.point(sample) : art.poster;
    pen.setTransform(density, 0, 0, density, 0, 0);
    pen.clearRect(0, 0, width, height);
    pen.translate(left + x0 * scale, top + y0 * scale);
    pen.scale(pixel * scale, pixel * scale);
    pen.save();
    if (foreground) pen.clip(foreground, 'evenodd');
    if (show) {
      pen.lineWidth = Math.max(1.6, 1.45 / (pixel * scale));
      pen.strokeStyle = '#784315ad';
      pen.stroke(route);
      pen.lineWidth *= .5;
      pen.strokeStyle = '#ffefae';
      pen.stroke(route);
    }
    pen.save();
    if (divider) pen.clip(divider, 'evenodd');
    shadow(pen, block, art.size);
    pen.restore();
    cube(pen, block, art.size);
    pen.restore();
  }

  // The trace and the painting share the same crop, even while the user pans.
  function move(x, y) {
    left = clamp(x, width * (1 - scale), 0);
    top = clamp(y, height * (1 - scale), 0);
    if (painting) {
      painting.style.transformOrigin = '0 0';
      painting.style.transform = scale === 1 ? '' : `translate(${left}px,${top}px) scale(${scale})`;
    }
    draw();
  }

  function focus(magnification) {
    if (!trace) return;
    scale = magnification;
    move(width / 2 - trace.cx * scale, height / 2 - trace.cy * scale);
  }

  function zoom(k, x = width / 2, y = height / 2) {
    const before = scale;
    scale = clamp(scale * k, 1, 4);
    move(x - (x - left) * scale / before, y - (y - top) * scale / before);
  }

  function fit() {
    if (!run || !width || !height) return;
    const art = project(run, geometry, width >= height * 1.3);
    const pixel = Math.max(width / art.width, height / art.height);
    const x0 = (width - art.width * pixel) / 2, y0 = (height - art.height * pixel) / 2;
    const route = new Path2D();
    const points = run.frames.map(art.point);
    for (const { x, y } of points) route.lineTo(x, y);
    const xs = points.map(p => p.x), ys = points.map(p => p.y);
    const xmin = Math.min(...xs, art.target[0]), xmax = Math.max(...xs, art.target[0]);
    const ymin = Math.min(...ys, art.target[1]), ymax = Math.max(...ys, art.target[1]);
    const close = clamp(Math.min(width / ((xmax - xmin) * pixel + 72), height / ((ymax - ymin) * pixel + 72)), 1.15, 2.5);
    function mask(path) {
      if (!path) return null;
      const shape = new Path2D(path);
      shape.rect(0, 0, art.width, art.height);
      return shape;
    }
    trace = {
      pixel, x0, y0, art, route, close, foreground: mask(art.fingers), divider: mask(art.divider),
      cx: x0 + (xmin + xmax) * pixel / 2, cy: y0 + (ymin + ymax) * pixel / 2,
    };
    focus(scale);
  }

  function resize() {
    width = el.clientWidth;
    height = el.clientHeight;
    density = Math.min(2, devicePixelRatio);
    canvas.width = Math.round(width * density);
    canvas.height = Math.round(height * density);
    fit();
  }

  canvas.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0 || scale <= 1) return;
    canvas.setPointerCapture(e.pointerId);
    drag = { x: e.clientX - left, y: e.clientY - top };
  });
  canvas.addEventListener('pointermove', e => {
    if (drag && canvas.hasPointerCapture(e.pointerId)) move(e.clientX - drag.x, e.clientY - drag.y);
  });
  canvas.addEventListener('lostpointercapture', () => { drag = null; });
  canvas.addEventListener('wheel', e => {
    if (scale === 1 && e.deltaY >= 0) return;
    e.preventDefault();
    zoom(Math.exp(-e.deltaY * .002), e.offsetX, e.offsetY);
  }, { passive: false });

  new ResizeObserver(resize).observe(el);
  resize();
  return {
    load(motion, cm, settings = {}) {
      run = motion;
      geometry = { ...settings, wall_cm: cm, layout: settings.layout ?? 'straight' };
      el.dataset.setting = geometry.layout;
      el.dataset.side = motion.side || '';
      sample = settings.poster ? null : motion.frames[0];
      fit();
    },
    frame(f) { sample = f; draw(); },
    path(on) { show = on; draw(); },
    camera() { if (trace) focus(scale === 1 ? trace.close : 1); },
    reset() { focus(1); },
    zoom,
  };
}
