"""Build the 10% Casey date comparison from the published aggregates."""
import csv
import json
import sys
from pathlib import Path

PAGE = Path(__file__).resolve().parents[1] / 'public/research/index.html'
MARKER = '<script type="application/json" id="breadth-data">'
WINDOWS = ('uniform', 'file', 'month')
FIELDS = ('reached', 'days_hit', 'first_hit')
TOTALS = {'A': (517, 10), 'B': (2176, 45)}


def rows(folder, name, keys):
    records = {}
    with (folder / f'casey-{name}.csv').open(newline='') as stream:
        for row in csv.DictReader(stream):
            # The gap only affects groups of marks, outside this comparison.
            if row['budget'] != '10' or row.get('gap', '60') != '60':
                continue
            if 'before' in row and (row['before'], row['after']) != ('uniform', 'file'):
                continue
            key = tuple(row[field] for field in keys)
            if key in records or row.get('selected', '13121') != '13121':
                raise ValueError(f'Check the {name} rows for {key}')
            records[key] = row
    return records


def extract(folder):
    keys = ('observer', 'family', 'method')
    counts = rows(folder, 'breadth', (*keys, 'policy'))
    swaps = rows(folder, 'exchanges', keys)
    random = rows(folder, 'random', ('observer', 'policy'))
    data = {}
    for observer, (marks, days) in TOTALS.items():
        means = [[float(random[observer, window][k]) for k in FIELDS] for window in WINDOWS]
        panel = {'marks': marks, 'days': days, 'random': means}
        for family in ('logistic', 'trees'):
            panel[family] = {}
            for method in ('current', 'relative'):
                key = observer, family, method
                sample = [counts[key + (window,)] for window in WINDOWS]
                if any((int(r['annotations']), int(r['days'])) != (marks, days) for r in sample):
                    raise ValueError(f'Check Casey denominators for {key}')
                panel[family][method] = {
                    'counts': [[int(r[k]) for k in FIELDS] for r in sample],
                    'added': int(swaps[key]['dates_added']),
                    'lost': int(swaps[key]['dates_lost']),
                }
        data[observer] = panel
    verify(data)
    return json.dumps(data, separators=(',', ':'))


def verify(data):
    losses = exchanges = 0
    for observer, (marks, days) in TOTALS.items():
        panel = data[observer]
        if (panel['marks'], panel['days']) != (marks, days) or len(panel['random']) != len(WINDOWS):
            raise ValueError('Check the marked dates and annotations')
        for family in ('logistic', 'trees'):
            for method in ('current', 'relative'):
                sample = panel[family][method]
                short, whole, month = sample['counts']
                for reached, dates, first in (short, whole, month, *panel['random']):
                    if not (0 <= first <= dates <= days and dates <= reached <= marks):
                        raise ValueError('Inconsistent Casey coverage')
                added, lost = sample['added'], sample['lost']
                if not (0 <= added <= days - short[1] and 0 <= lost <= short[1]):
                    raise ValueError('Inconsistent Casey date exchange')
                if whole[0] <= short[0] or whole[1] - short[1] != added - lost or lost < added:
                    raise ValueError('Reconcile gains and date changes with the published result')
                losses += lost > added
                exchanges += lost == added > 0
    if (losses, exchanges) != (2, 3):
        raise ValueError('Check date losses and exchanges across the eight comparisons')
    if data['B']['logistic']['relative'] != {
        'counts': [[447, 34, 15], [507, 32, 13], [677, 30, 14]], 'added': 1, 'lost': 3,
    }:
        raise ValueError('Reconcile the headline and static Casey table')


if __name__ == '__main__':
    before, remainder = PAGE.read_text().split(MARKER)
    _, after = remainder.split('</script>', 1)
    PAGE.write_text(before + MARKER + extract(Path(sys.argv[1])) + '</script>' + after)
