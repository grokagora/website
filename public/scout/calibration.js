const referenceCm = 19.5;

function lift(trial, divider) {
  return {
    divider: divider.toFixed(1),
    error: (trial.final_error_cm * 10).toFixed(2),
    contact: trial.contact_sample === 1,
    reached: trial.success === 1
  };
}

export function calibrationPairs(report) {
  if (report.track !== 'twin' || report.trials.length !== 4) return [];

  // The explanation applies only to the published four placements.
  const pairs = [];
  for (const {seed, reading_cm, reference_reading_cm, wall_cm, baseline, candidate} of report.trials) {
    const offset = reference_reading_cm - referenceCm;
    const corrected = reading_cm - offset;
    const low = offset < 0;
    if (!Number.isInteger(seed) || !Number.isFinite(reading_cm) || !Number.isFinite(wall_cm)
        || !Number.isFinite(reference_reading_cm) || Math.abs(offset) !== 1.5
        || Math.abs(corrected - wall_cm) > 1e-6) return [];
    for (const trial of [baseline, candidate]) {
      if (trial.seed !== seed || trial.success !== 1 || !Number.isFinite(trial.final_error_cm)
          || trial.final_error_cm < 0 || ![0, 1].includes(trial.contact_sample)
          || trial.clean !== (trial.contact_sample === 0)) return [];
    }
    if (candidate.contact_sample || baseline.contact_sample !== Number(low)
        || (low && baseline.final_error_cm >= candidate.final_error_cm)) return [];
    pairs.push({
      seed, bias: low ? 'low' : 'high', reference: reference_reading_cm.toFixed(1),
      lifts: [lift(baseline, reading_cm), lift(candidate, corrected)]
    });
  }
  if (new Set(pairs.map(p => p.seed)).size !== 4 || pairs.filter(p => p.bias === 'low').length !== 2) return [];
  return pairs;
}
