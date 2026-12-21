const methods = ['earlier', 'route', 'two', 'full', 'ease'];
const header = 'cone,mu,step_ms,method,cases,clean,controlled,min_clearance_mm,mean_path_mm';

export function parseRecovery(csv) {
  const [columns, ...lines] = csv.trim().split(/\r?\n/);
  if (columns !== header || lines.length !== 40) throw new Error('Incomplete recovery comparison');
  const seen = new Set();
  return lines.map(line => {
    const cells = line.split(',');
    const [cone, mu, step_ms, method, count, clean, controlled, clearance, travel] = cells;
    const key = cells.slice(0, 4).join('/');
    if (cells.length !== 9 || seen.has(key) || !methods.includes(method) ||
        !['pyramidal', 'elliptic'].includes(cone) || !['0.5', '1'].includes(mu) || !['1', '2'].includes(step_ms)) {
      throw new Error('Invalid recovery condition');
    }
    seen.add(key);
    if (count !== '192' || !/^\d+$/.test(clean) || !/^\d+$/.test(controlled) ||
        Number(clean) > 192 || Number(controlled) > Number(clean)) {
      throw new Error('Inconsistent placement counts');
    }
    if (![clearance, travel].every(v => /^-?\d+(\.\d+)?$/.test(v) && Number.isFinite(Number(v))) || Number(travel) <= 0) {
      throw new Error('Invalid wrist motion');
    }
    return {
      cone, mu, step_ms, method, cases: Number(count), clean: Number(clean), controlled: Number(controlled),
      min_clearance_mm: Number(clearance), mean_path_mm: Number(travel)
    };
  });
}

export function compareRecovery(rows, filters) {
  const active = Object.entries(filters).filter(([, value]) => value !== '');
  const selected = rows.filter(row => active.every(([key, value]) => row[key] === value));
  return Object.fromEntries(methods.map(method => {
    const group = selected.filter(row => row.method === method);
    const sum = field => group.reduce((n, row) => n + row[field], 0);
    const cases = sum('cases');
    return [method, {
      cases, clean: sum('clean'), controlled: sum('controlled'),
      min_clearance_mm: Math.min(...group.map(row => row.min_clearance_mm)),
      mean_path_mm: group.reduce((n, row) => n + row.mean_path_mm * row.cases, 0) / cases
    }];
  }));
}
