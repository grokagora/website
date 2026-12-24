"""Recompute the Grokagora leaderboard from the three released trial tables."""

from __future__ import annotations

import argparse
import csv
import json
from collections import Counter, defaultdict
from dataclasses import dataclass
from decimal import Decimal
from hashlib import sha256
from io import StringIO
from math import comb, floor, log
from pathlib import Path

SUITES = {
    'holdout': ('holdout.csv', 'learned', ('uncorrected', 'replay', 'geometry', 'tight_geometry', 'fixed_high')),
    'stress': ('stress.csv', 'learned', ('empirical', 'extra_quarter', 'fixed_margin')),
    'bypass': ('bypass_trials.csv', 'search', ('near_end', 'replay_x', 'over', 'high')),
}
LABELS = {
    'learned': 'Learned lift', 'uncorrected': 'First model', 'replay': 'Direct replay',
    'geometry': 'Fixed 4.5 cm', 'tight_geometry': 'Fixed 3 cm', 'fixed_high': 'Fixed 28 cm',
    'empirical': 'Fitted 3.25 cm', 'extra_quarter': 'Fixed 3.5 cm', 'fixed_margin': 'Fixed 4.5 cm',
    'search': 'Agent detour', 'near_end': 'Nearest edge', 'replay_x': 'Replay route',
    'over': 'Lift over the top', 'high': 'Fixed 28 cm',
}


@dataclass(frozen=True)
class Case:
    seed: int
    height: Decimal
    layout: str
    width: Decimal | None = None
    offset: Decimal | None = None

    @property
    def split(self):
        if self.layout == 'bypass':
            return f'{self.height} × {self.width} cm · {self.offset:+} cm'
        return self.layout.title()


@dataclass(frozen=True)
class Trial:
    placed: bool
    contact: bool
    path: Decimal

    @property
    def clean(self):
        return self.placed and not self.contact


def parse(data, suite):
    filename, candidate, references = SUITES[suite]
    methods = {candidate, *references}
    cases = defaultdict(dict)
    rows = csv.DictReader(StringIO(data.decode('utf-8-sig'), newline=''), strict=True)
    if not rows.fieldnames or len(set(rows.fieldnames)) != len(rows.fieldnames):
        raise ValueError(f'{filename} needs a unique column header.')
    for row in rows:
        try:
            if None in row or None in row.values():
                raise ValueError('incomplete row')
            seed, height = int(row['seed']), Decimal(row['wall_cm'])
            if seed < 0 or not height.is_finite() or height <= 0:
                raise ValueError('invalid case')
            if suite == 'bypass':
                width, offset = Decimal(row['width_cm']), Decimal(row['offset_cm'])
                if not width.is_finite() or width <= 0 or not offset.is_finite():
                    raise ValueError('invalid detour geometry')
                case, method = Case(seed, height, 'bypass', width, offset), row['policy']
            else:
                if row['layout'] not in ('straight', 'diagonal'):
                    raise ValueError('unknown lift layout')
                case, method = Case(seed, height, row['layout']), row['method']
            if method not in methods or method in cases[case]:
                raise ValueError('unknown or duplicate method on this case')
            if any(row[key] not in ('0', '1') for key in ('success', 'contact_sample')):
                raise ValueError('invalid trial flags')
            error, path = Decimal(row['final_error_cm']), Decimal(row['path_cm'])
            if not error.is_finite() or error < 0 or not path.is_finite() or path <= 0:
                raise ValueError('invalid error or path')
            trial = Trial(row['success'] == '1', row['contact_sample'] == '1', path)
            # Success is evaluated before final_error_cm is rounded for export.
            if error != 5 and trial.placed != (error < 5):
                raise ValueError('placement flag disagrees with error')
            if suite == 'bypass' and row['clean'] != str(int(trial.clean)):
                raise ValueError('clean flag disagrees with trial')
            cases[case][method] = trial
        except (KeyError, ArithmeticError, ValueError) as exc:
            raise ValueError(f'{filename} line {rows.line_num} — {exc}') from exc
    if not cases or any(group.keys() != methods for group in cases.values()):
        raise ValueError(f'{filename} has missing method pairs.')
    return cases


def clean_interval(clean, count, seeds):
    """Invert the two one-sided Chernoff bounds on the mean of independent seed scores in [0,1]."""
    def lower(p):
        if not p:
            return 0
        low, high = 0, p
        while high - low > 1e-12:
            q = (low + high) / 2
            divergence = p * log(p / q)
            if p < 1:
                divergence += (1 - p) * log((1 - p) / (1 - q))
            if seeds * divergence > log(40):
                low = q
            else:
                high = q
        return floor(low * 1_000_000)

    return [lower(clean / count) / 1_000_000, (1_000_000 - lower((count - clean) / count)) / 1_000_000]


def ranking(cases):
    repetitions = Counter(case.seed for case in cases)
    if len(set(repetitions.values())) != 1:
        raise ValueError('Seed blocks must have equal numbers of placements.')
    count, seeds = len(cases), len(repetitions)
    methods = []
    for name in next(iter(cases.values())):
        trials = [group[name] for group in cases.values()]
        clean = sum(t.clean for t in trials)
        placed = sum(t.placed for t in trials)
        total = sum(t.path for t in trials if t.clean)
        method = {
            'id': name, 'label': LABELS[name], 'count': count, 'clean': clean, 'placed': placed,
            'failures': count - clean, 'misses': count - placed, 'contacts': sum(t.contact for t in trials),
            'avg_path_cm': float(round(sum(t.path for t in trials) / count, 2)),
            'avg_clean_path_cm': float(round(total / clean, 2)) if clean else None,
            'clean_ci95': clean_interval(clean, count, seeds), 'clean_path_total_cm': float(total),
        }
        # Equal clean counts make total and mean path orderings identical.
        methods.append(((-clean, total), name, method))

    ordered = []
    previous = None
    for index, (score, _, method) in enumerate(sorted(methods), 1):
        if score != previous:
            rank = index
        method['rank'] = rank
        ordered.append(method)
        previous = score
    return {'count': count, 'seeds': seeds, 'methods': ordered}


def sign_test(differences):
    positive = sum(d > 0 for d in differences)
    negative = sum(d < 0 for d in differences)
    n = positive + negative
    counts = {'positive': positive, 'negative': negative, 'tied': len(differences) - n}
    if not n:
        return counts, None
    tail = sum(comb(n, k) for k in range(min(positive, negative) + 1))
    return counts, min(1.0, 2 * tail / 2**n)


def compare(cases, candidate, reference, *, inference=True):
    clean = defaultdict(int)
    paths = defaultdict(Decimal)
    gains = losses = both = shorter = longer = 0
    for case, group in cases.items():
        a, b = group[candidate], group[reference]
        gains += a.clean and not b.clean
        losses += b.clean and not a.clean
        clean[case.seed] += a.clean - b.clean
        if a.clean and b.clean:
            both += 1
            shorter += a.path < b.path
            longer += a.path > b.path
            paths[case.seed] += a.path - b.path
    result = {
        'candidate': candidate, 'reference': reference, 'count': len(cases), 'seeds': len(clean),
        'gains': gains, 'losses': losses, 'both_clean': both, 'neither_clean': len(cases) - gains - losses - both,
        'delta_pp': round(100 * (gains - losses) / len(cases), 4),
        'shorter': shorter, 'tied': both - shorter - longer, 'longer': longer,
        'path_delta_cm': float(round(sum(paths.values()) / both, 6)) if both else None,
    }
    # Count individual placements above. Only full suites get a test, with one vote per seed.
    if inference:
        result['clean_signs'], result['clean_p'] = sign_test(clean.values())
        result['path_seeds'] = len(paths)
        result['path_signs'], result['path_p'] = sign_test(paths.values())
    return result


def adjust(comparisons):
    tests = [(row, key) for row in comparisons for key in ('clean_p', 'path_p')]
    tests.sort(key=lambda test: test[0][test[1]] or 1)
    adjusted = 0
    for index, (row, key) in enumerate(tests):
        p = row[key]
        if p is not None:
            adjusted = max(adjusted, min(1.0, p * (len(tests) - index)))
        row[key + '_holm'] = adjusted if p is not None else None
    return len(tests)


def leaderboard(directory):
    suites = {}
    for name, (filename, candidate, references) in SUITES.items():
        data = (directory / filename).read_bytes()
        cases = parse(data, name)
        groups = defaultdict(dict)
        for case, trials in cases.items():
            groups[case.split][case] = trials
        suites[name] = dict(
            file=filename, sha256=sha256(data).hexdigest(), rows=sum(map(len, cases.values())),
            **ranking(cases),
            splits=[dict(label=label, **ranking(subset),
                         comparisons=[compare(subset, candidate, ref, inference=False) for ref in references])
                    for label, subset in groups.items()],
            comparisons=[compare(cases, candidate, ref) for ref in references],
        )
    tests = adjust(row for suite in suites.values() for row in suite['comparisons'])
    return {'version': 1, 'verifier_sha256': sha256(Path(__file__).read_bytes()).hexdigest(),
                'holm_tests': tests, 'suites': suites}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    source = Path(__file__).resolve()
    in_repo = source.parent.name == 'tools' and source.name == 'benchmark.py'
    default = source.parents[1] / 'public/results' if in_repo else source.parent
    parser.add_argument('--data', type=Path, default=default, help='directory containing the three trial CSVs')
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--json', action='store_true', help='print the recomputed JSON instead of checking it')
    mode.add_argument('--write', action='store_true', help='rebuild leaderboard.json and verify.py.txt')
    args = parser.parse_args()
    published = args.data / 'leaderboard.json'
    verifier = args.data / 'verify.py.txt'
    try:
        result = leaderboard(args.data)
        output = json.dumps(result, indent=2, allow_nan=False, ensure_ascii=False) + '\n'
        if args.json:
            print(output, end='')
            return
        if args.write:
            published.write_bytes(output.encode())
            if verifier.resolve() != source:
                verifier.write_bytes(source.read_bytes())
            print('Wrote leaderboard.json and verify.py.txt.')
            return
        saved = json.loads(published.read_bytes())
        if saved.get('verifier_sha256') != result['verifier_sha256'] or verifier.read_bytes() != source.read_bytes():
            raise ValueError('Verifier SHA-256 mismatch.')
        for name, suite in result['suites'].items():
            if saved['suites'][name]['sha256'] != suite['sha256']:
                raise ValueError(f"SHA-256 mismatch for {suite['file']}.")
        if json.dumps(saved, sort_keys=True, allow_nan=False) != json.dumps(result, sort_keys=True):
            raise ValueError('Computed leaderboard differs from leaderboard.json.')
    except (OSError, ValueError, csv.Error, KeyError, TypeError, AttributeError) as exc:
        parser.exit(1, f'Verification failed — {exc}\n')
    for name, suite in result['suites'].items():
        print(f"{name} · {suite['rows']} trials · {suite['count']} placements · {suite['seeds']} seeds")
    print('All measurements, ranks, paired comparisons and SHA-256 checks match.')


if __name__ == '__main__':
    main()
