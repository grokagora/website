"""Build the California chart from the two public classifier tables."""
import csv
import json
import sys
from pathlib import Path

PAGE = Path(__file__).resolve().parents[1] / 'public/research/index.html'
MARKER = '<script type="application/json" id="transfer-data">'
BUDGETS = {5: 16774, 10: 33545, 20: 67090}
METRICS = ('any', 'half', 'complete')
SEEDS = range(20261215, 20261220)


def pooled(path):
    records = {}
    with path.open(newline='') as stream:
        for row in csv.DictReader(stream):
            if row['recording'] != 'ALL' or row['method'] not in ('current', 'relative'):
                continue
            budget = int(row['budget'])
            key = budget, int(row['seed']), row['method']
            if key in records or int(row['annotations']) != 2947 or int(row['selected']) != BUDGETS[budget]:
                raise ValueError(f'Unmatched review queue in {path.name}')
            records[key] = {field: int(row[field]) for field in METRICS}
    if len(records) != 30:
        raise ValueError(f'Expected 30 pooled review queues in {path.name}')
    return records


def extract(folder):
    models = [pooled(folder / f'pacific-{name}.csv') for name in ('linear', 'seed-controls')]
    data = {}
    for budget in BUDGETS:
        data[str(budget)] = {
            field: [
                [model[budget, seed, 'relative'][field] - model[budget, seed, 'current'][field]
                 for model in models]
                for seed in SEEDS
            ] for field in METRICS
        }
    verify(data)
    return json.dumps(data, separators=(',', ':'))


def verify(data):
    for budget in BUDGETS:
        for field in METRICS:
            pairs = data[str(budget)][field]
            if len(pairs) != 5 or any(not (-200 <= a < b <= 500) for a, b in pairs):
                raise ValueError('Check the California chart scale and number of pairs')
            if field != 'complete' and any(a >= 0 or b <= 0 for a, b in pairs):
                raise ValueError('Classifier comparison differs from the published result')
    if data['10']['any'] != [[-146, 345], [-88, 467], [-98, 288], [-121, 349], [-110, 280]]:
        raise ValueError('Reconcile California results with the static table')
    full = [a for a, _ in data['10']['complete']]
    if min(full) != -23 or max(full) != 9 or full.count(0) != 1:
        raise ValueError('Check the full-coverage exception')


if __name__ == '__main__':
    before, remainder = PAGE.read_text().split(MARKER)
    _, after = remainder.split('</script>', 1)
    PAGE.write_text(before + MARKER + extract(Path(sys.argv[1])) + '</script>' + after)
