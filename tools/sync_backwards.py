"""Reconcile the time reversal figure with the public First Signal tables."""
import csv
import hashlib
import json
import sys
from pathlib import Path

PAGE = Path(__file__).resolve().parents[1] / 'public/research/backwards/index.html'
MARKER = '<script id="pair-data" type="application/json">'
FIELDS = ('annotations', 'selected', 'both', 'forward_only', 'method_only', 'shared_clips')


def extract(folder):
    data = {}
    for name in ('azores', 'reversal'):
        with (folder / f'{name}.csv').open(newline='') as stream:
            for row in csv.DictReader(stream):
                site = row['archive']
                if row['method'] != 'reverse' or (name == 'azores' and site != 'azores'):
                    continue
                rows = data.setdefault(site, {})
                if row['budget'] in rows:
                    raise ValueError(f'Duplicate budget for {site}')
                rows[row['budget']] = {k: int(row[k]) for k in FIELDS}
    return data


def verify(page, source=None):
    data = json.loads(page.split(MARKER)[1].split('</script>', 1)[0])
    if source is not None and data != extract(source):
        raise ValueError('The reversal plot differs from the published tables')
    canonical = json.dumps(data, sort_keys=True).encode()
    if hashlib.sha256(canonical).hexdigest() != 'cd0f56c0e72cabcdd19db51d34a8e994928c585626adee3cead106495d0fc554':
        raise ValueError('Review all 15 reversal comparisons against the source tables')
    row = data['azores']['10']
    for key, value in {'shared': row['both'], 'lost': row['forward_only'], 'gained': row['method_only'],
                       'original-total': row['both'] + row['forward_only'],
                       'reverse-total': row['both'] + row['method_only']}.items():
        if f'id="{key}">{value:,}<' not in page:
            raise ValueError(f'Check the static reversal figure for {key}')


if __name__ == '__main__':
    verify(PAGE.read_text(), Path(sys.argv[1]))
