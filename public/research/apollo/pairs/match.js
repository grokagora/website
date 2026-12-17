const recordSize = 3 + 144 * 8;

export function decode(buffer) {
  const view = new DataView(buffer);
  const size = buffer.byteLength / (recordSize * 2);
  if (!Number.isInteger(size) || size === 0) throw new RangeError('Unexpected clip size');
  return [0, 1].map(site => Array.from({length: size}, (_, id) => {
    const start = recordSize * (site * size + id);
    const group = view.getUint8(start);
    const blocks = view.getUint16(start + 1, true);
    const bins = new Float64Array(144);
    for (let i = 0; i < bins.length; i++) bins[i] = view.getFloat64(start + 3 + 8*i, true);
    return {id, group, blocks, bins};
  }));
}

function median(x, start, end) {
  const part = x.slice(start, end).filter(Number.isFinite).sort();
  const i = part.length >> 1;
  return part.length % 2 ? part[i] : (part[i - 1] + part[i]) / 2;
}

export function select(clips, group, screen) {
  return clips.map(site => {
    const usable = site.filter(c => c.group <= group && c.blocks >= 1080);
    if (!screen) return usable;
    return usable.map(c => {
      const first = median(c.bins, 42, 60) - median(c.bins, 0, 36);
      const last = median(c.bins, 84, 102) - median(c.bins, 108, 144);
      return {...c, score: Math.min(first, last)};
    }).filter(c => Number.isFinite(c.score)).sort((a,b) => b.score - a.score).slice(0, 10);
  });
}

function correlation(x, y, shift) {
  let n = 0, a = 0, b = 0, xx = 0, yy = 0, xy = 0;
  for (let i = 36; i < 108; i++) {
    const u = x[i], v = y[i+shift];
    if (!Number.isFinite(u) || !Number.isFinite(v)) continue;
    n++;
    a += u;
    b += v;
    xx += u*u;
    yy += v*v;
    xy += u*v;
  }
  if (n < 54 || n*xx <= a*a || n*yy <= b*b) return -Infinity;
  return (n*xy - a*b) / Math.sqrt((n*xx - a*a)*(n*yy - b*b));
}

export function match([left, right], lag) {
  const edges = [];
  let eligible = 0;
  for (const a of left) {
    // At most four other clips can occupy better partners in a five-pair solution.
    const top = [];
    for (const b of right) {
      const score = correlation(a.bins, b.bins, lag/5);
      if (!Number.isFinite(score)) continue;
      eligible++;
      if (top.length === 5 && score <= top[4].score) continue;
      let pos = top.length;
      while (pos && top[pos-1].score < score) pos--;
      top.splice(pos, 0, {a, b, score});
      if (top.length > 5) top.pop();
    }
    edges.push(...top);
  }
  edges.sort((a,b) => b.score - a.score);
  const used = [];
  let best = -Infinity, pairs;
  function search(from, total) {
    const needed = 5 - used.length;
    if (!needed) {
      if (total > best) { best = total; pairs = used.slice(); }
      return;
    }
    for (let i = from; i <= edges.length - needed; i++) {
      let bound = total;
      for (let j = i; j < i + needed; j++) bound += edges[j].score;
      if (bound < best) return;
      const edge = edges[i];
      if (used.some(e => e.a === edge.a || e.b === edge.b)) continue;
      used.push(edge);
      search(i + 1, total + edge.score);
      used.pop();
    }
  }
  search(0, 0);
  if (!pairs) throw new Error('Insufficient eligible clips');
  return {lag, eligible, mean: best/5, pairs};
}

export function label(result, key) {
  return result.pairs.map(({a,b,score}) => {
    const left = key['14'][a.id], right = key['16'][b.id];
    const hit = left === right && key.targets.includes(left);
    return {left, right, score, hit, a, b};
  });
}
