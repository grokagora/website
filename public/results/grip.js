export const levels = {
  mass_kg: ['1', '2', '4'],
  grip_mu: ['0.25', '0.5', '1'],
  force_n: ['0', '150', '300'],
  command_limit: ['0.4', '0.85']
};
const counts = ['pairs', 'both_clean', 'vertical_only', 'forward_only', 'both_failed', 'vertical_contacts', 'forward_contacts'];

export function parseGrip(csv) {
  const [header, ...lines] = csv.trim().split(/\r?\n/);
  const fields = header.split(',');
  const seen = new Set();
  const rows = lines.map(line => {
    const cells = line.split(',');
    const row = Object.fromEntries(fields.map((field, i) => [field, cells[i]]));
    const key = Object.keys(levels).map(field => row[field]).join('/');
    if (seen.has(key) || !Object.entries(levels).every(([field, values]) => values.includes(row[field]))) {
      throw new Error('Invalid load or grip setting');
    }
    seen.add(key);
    for (const field of counts) {
      if (!/^\d+$/.test(row[field])) throw new Error('Missing trial count');
      row[field] = Number(row[field]);
    }
    if (row.pairs !== 96 || row.both_clean + row.vertical_only + row.forward_only + row.both_failed !== row.pairs ||
        row.vertical_contacts > row.forward_only + row.both_failed ||
        row.forward_contacts > row.vertical_only + row.both_failed) {
      throw new Error('Inconsistent trial counts');
    }
    return row;
  });
  if (rows.length !== 54) throw new Error('Incomplete grip comparison');
  return rows;
}

export function compare(rows, filters) {
  const active = Object.entries(filters).filter(([, value]) => value !== '');
  const matches = rows.filter(row => active.every(([field, value]) => row[field] === value));
  const result = {settings: matches.length};
  for (const field of counts) result[field] = matches.reduce((total, row) => total + row[field], 0);
  result.vertical = result.both_clean + result.vertical_only;
  result.forward = result.both_clean + result.forward_only;
  return result;
}
