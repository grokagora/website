const header = 'cone,step_ms,under_mm,motion,cases,baseline_on_target,baseline_contact,baseline_clean,early_clean,early_mean_path_cm';

export function parseTiming(csv) {
  const [columns, ...lines] = csv.trim().split(/\r?\n/);
  if (columns !== header || lines.length !== 16) throw new Error('Incomplete timing comparison');
  const seen = new Set();
  return lines.map(line => {
    const cells = line.split(',');
    const [cone, step, under_mm, motion, cases, target, contact, clean, early, path] = cells;
    const key = cells.slice(0, 4).join('/');
    if (cells.length !== 10 || seen.has(key) || !['pyramidal', 'elliptic'].includes(cone) ||
        !['1', '2'].includes(step) || !['0', '5'].includes(under_mm) || !['advance', 'vertical'].includes(motion)) {
      throw new Error('Invalid timing condition');
    }
    seen.add(key);
    // Only the clean count was published for early closure. It must cover every run
    // to infer the number near the goal and the absence of divider contact.
    if (cases !== '48' || early !== cases || ![target, contact, clean].every(n => /^\d+$/.test(n) && Number(n) <= 48) ||
        Number(clean) > Number(target) || Number(target) - Number(clean) > Number(contact) ||
        Number(clean) + Number(contact) > 48 || !/^\d+(\.\d+)?$/.test(path) || !(Number(path) > 0)) {
      throw new Error('Inconsistent timing counts');
    }
    return {
      model: cone + '/' + step, under_mm, motion, cases: Number(cases),
      target: Number(target), contact: Number(contact), clean: Number(clean)
    };
  });
}

export function compareTiming(rows, {motion, under_mm}) {
  const selected = rows.filter(r => (!motion || r.motion === motion) && (!under_mm || r.under_mm === under_mm));
  const sum = field => selected.reduce((n, r) => n + r[field], 0);
  const cases = sum('cases');
  const target = sum('target');
  const clean = sum('clean');
  const models = {};
  for (const row of selected) {
    const counts = models[row.model] ??= [0, 0];
    counts[0] += row.clean;
    counts[1] += row.cases;
  }
  return {
    cases, models,
    outcomes: {target: [target, cases], contact: [sum('contact'), 0], both: [target - clean, 0], clean: [clean, cases]}
  };
}
