const slots = 1369 * 48;
const stride = 3 * 9;

function median(values) {
  values.sort((a, b) => a - b);
  const mid = values.length >> 1;
  return values.length % 2 ? values[mid] : (values[mid - 1] + values[mid]) / 2;
}

function contrast(view, offset) {
  const inside = [], outside = [];
  let central = 0, outer = 0;
  for (let k = 0; k < 24; k++, offset += stride) {
    const n = view.getUint8(offset);
    const v = view.getFloat64(offset + 1, true);
    if (k < 6 || k >= 18) {
      outer += n;
      if (Number.isFinite(v)) outside.push(v);
    } else {
      central += n;
      if (k >= 7 && k < 17 && Number.isFinite(v)) inside.push(v);
    }
  }
  if (central < 1080 || outer < 1080) return null;
  if (!inside.length || !outside.length) return 0;
  const a = median(inside), b = median(outside);
  return (a - b) / (a + b + 1e-8);
}

export function scan(bytes) {
  if (bytes.byteLength !== slots * stride) throw new RangeError('Unexpected band file length');
  const view = new DataView(bytes);
  const results = [2, 3].map(minimum => ({minimum, centers: 0, days: Array(1369).fill(null)}));
  for (let i = 12; i <= slots - 12; i++) {
    const scores = [0, 9, 18].map(j => contrast(view, (i - 12) * stride + j));
    const valid = scores.filter(v => v !== null);
    if (valid.length < 2) continue;
    const day = Math.floor(i / 48);
    const score = Number(Math.min(...valid).toFixed(8));
    for (const result of results) {
      if (valid.length < result.minimum) continue;
      result.centers++;
      const current = result.days[day];
      if (!current || current.score < score) result.days[day] = {day, slot: i, score, scores};
    }
  }
  for (const result of results) {
    result.ranked = result.days.filter(Boolean).sort((a, b) => b.score - a.score || a.day - b.day);
  }
  return results;
}
