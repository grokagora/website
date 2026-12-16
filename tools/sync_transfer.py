"""Build the California chart from the public review window counts."""
import csv
import json
import sys
from pathlib import Path

PAGE = Path(__file__).resolve().parents[1] / 'public/research/index.html'
MARKER = '<script type="application/json" id="transfer-data">'
BUDGETS = {5: 16774, 10: 33545, 20: 67090}
POLICIES = ('file', 'uniform')
METRICS = ('any', 'half', 'complete')
SEEDS = range(20261215, 20261220)


def extract(folder):
    records = {}
    with (folder / 'pacific-windows.csv').open(newline='') as stream:
        for row in csv.DictReader(stream):
            if row['recording'] != 'ALL' or row['policy'] not in POLICIES:
                continue
            budget = int(row['budget'])
            key = row['policy'], budget, int(row['seed']), row['family'], row['method']
            if key in records or int(row['annotations']) != 2947 or int(row['selected']) != BUDGETS[budget]:
                raise ValueError(f'Unmatched review queue {key}')
            records[key] = {field: int(row[field]) for field in METRICS}
    if len(records) != 120:
        raise ValueError('Expected 120 pooled review queues')

    data = {}
    for policy in POLICIES:
        data[policy] = {}
        for budget in BUDGETS:
            data[policy][str(budget)] = {
                field: [
                    [records[policy, budget, seed, family, method][field]
                     for family in ('logistic', 'trees') for method in ('current', 'relative')]
                    for seed in SEEDS
                ] for field in METRICS
            }
    verify(data)
    return json.dumps(data, separators=(',', ':'))


def verify(data):
    for policy in POLICIES:
        for budget in BUDGETS:
            counts = data[policy][str(budget)]
            for field in METRICS:
                if len(counts[field]) != len(SEEDS):
                    raise ValueError('Expected five paired training samples')
                for a, b, c, d in counts[field]:
                    if not (-200 <= b - a <= 500 and 0 < d - c <= 500):
                        raise ValueError('Check the California scale and boosted tree gains')
            for sample in zip(*(counts[field] for field in METRICS)):
                for any_hit, half, full in zip(*sample):
                    if not 0 <= full <= half <= any_hit <= 2947:
                        raise ValueError('Inconsistent coverage counts')
    if data['file']['10']['any'] != [
        [1174, 1028, 1084, 1429], [1173, 1085, 1037, 1504], [1184, 1086, 1120, 1408],
        [1200, 1079, 1170, 1519], [1110, 1000, 1019, 1299],
    ]:
        raise ValueError('Reconcile California results with the static tables')
    if data['uniform']['10']['any'] != [
        [1010, 1042, 1030, 1134], [1005, 1048, 1039, 1166], [1024, 1076, 1056, 1152],
        [1017, 1058, 1058, 1152], [984, 1018, 988, 1112],
    ]:
        raise ValueError('Check the ten-minute comparison')
    if [b - a for a, b, _, _ in data['uniform']['20']['any']] != [-9, 23, 33, 22, 44]:
        raise ValueError('Check the 20% review exception')
    full = [b - a for a, b, _, _ in data['file']['10']['complete']]
    if min(full) != -23 or max(full) != 9 or full.count(0) != 1:
        raise ValueError('Check the full-coverage exception')


if __name__ == '__main__':
    before, remainder = PAGE.read_text().split(MARKER)
    _, after = remainder.split('</script>', 1)
    PAGE.write_text(before + MARKER + extract(Path(sys.argv[1])) + '</script>' + after)
