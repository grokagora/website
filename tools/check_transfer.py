"""Reconcile the seven site tables and October allocation chart with the published CSVs."""
import csv
import hashlib
import sys
from pathlib import Path

STUDY = Path(__file__).resolve().parents[1] / 'public/research/one-bit'
SITES = ('Balleny Islands', 'Casey', 'Elephant Island', 'Greenwich', 'Kerguelen', 'Maud Rise', 'Ross Sea')
PERIODS = {1: 'Each hour', 6: 'Every six hours', 24: 'Each day', 744: 'Whole month'}


def read(path):
    with path.open() as stream:
        return list(csv.DictReader(stream))


def tables(folder):
    inventory = read(folder / 'inventory.csv')
    if len(inventory) != 11 or sum(int(row['files']) for row in inventory) != 6591:
        raise ValueError('Check the number of Antarctic files and deployments')
    rows = {(row['scope'], row['budget']): row for row in read(folder / 'comparison.csv')}
    for budget in ('10', '5', '20'):
        sites = [rows[name.lower().replace(' ', ''), budget] for name in SITES]
        total = sum(int(row['bits']) for row in sites)
        marks = sum(int(row['marks']) for row in sites)
        passed = sum(row['status'] == 'pass' for row in sites)
        evaluable = sum(int(row['marks']) > 0 for row in sites)
        summary = f'{total:,} of {marks:,} marks reached · {passed} of {evaluable} sites met both goals'
        yield f'        <tbody data-budget="{budget}" data-summary="{summary}">'
        yield f'          <tr><th colspan="5" scope="rowgroup">{budget}% review per file</th></tr>'
        for name, row in zip(SITES, sites):
            values = ''.join(f'<td>{int(row[key]):,}</td>' for key in ('marks', 'bits', 'best'))
            status = {'pass': 'Yes', 'fail': 'No', 'no marks': 'N/A'}[row['status']]
            yield f'          <tr><th scope="row">{name}</th>{values}<td>{status}</td></tr>'
        yield '        </tbody>'


def directions(folder):
    scores = {r['scope']: float(r['accuracy']) * 100
              for prefix in ('playback', 'transfer')
              for r in read(folder / f'{prefix}-counts.csv')
              if r['method'] == 'symmetric' and int(r['n']) > 0}
    groups = (
        ('stellwagen', 'Stellwagen'), ('Azores', 'Azores · October'),
        ('california', 'California'), ('Antarctica', 'Antarctica'),
        ('casey_union', 'Casey · Additional years'), ('azores', 'Azores · December'),
    )
    for key, label in groups:
        yield f'        <div>{label} <b>{scores[key]:.1f}%</b></div>'
        yield f'        <div class="bar" aria-hidden="true"><i style="width:{scores[key]:.2f}%"></i></div>'


def pacific(folder):
    data = read(folder / 'pacific' / 'summary.csv')
    methods = [('centered_review_single', 'Single sweep'), ('band_rank', 'Band energy'),
               ('original_review_bits', 'One-bit search')]
    for scope, availability in (('available', 'All available'), ('complete', 'All five')):
        for unit, period in (('date', 'dates'), ('window', 'windows')):
            block = [r for r in data if r['scope'] == scope and r['unit'] == unit]
            label = availability + ' · ' + period
            yield f'        <tbody data-group="{scope}-{unit}">'
            yield f'          <tr><th colspan="3" scope="rowgroup">{label}</th></tr>'
            for method, name in methods:
                values = []
                for channel in ('HDH', 'HHZ'):
                    rows = [r for r in block if r['channel'] == channel and r['method'] == method]
                    if len(rows) != 2:
                        raise ValueError(f'Check station counts for {method} {channel}')
                    count = sum(int(r['units']) for r in rows)
                    score = sum(float(r['right']) for r in rows)
                    values.append(f'<td>{score:g} / {count}</td>')
                cells = ''.join(values)
                yield f'          <tr><th scope="row">{name}</th>{cells}</tr>'
            yield '        </tbody>'


def pooling(folder):
    rows = {int(row['hours']): row for row in read(folder / 'pooled-days.csv')
            if row['method'] == 'bits' and row['budget'] == '10'}
    for hours, label in PERIODS.items():
        row = rows[hours]
        if (row['selected'], row['marks']) != ('52824', '9516'):
            raise ValueError('The October quota or eligible marks changed')
        hits = int(row['any'])
        yield f'        <div>{label} <b>{hits:,}</b></div>'
        yield f'        <div class="bar" aria-hidden="true"><i style="width:{100 * hits / 9516:.3f}%"></i></div>'


def verify(folder=None):
    page = (STUDY / 'index.html').read_text()
    for name in ('study.css', 'study.js'):
        version = hashlib.sha256((STUDY / name).read_bytes()).hexdigest()[:8]
        if f'/research/one-bit/{name}?v={version}' not in page:
            raise ValueError(f'Update the version for {name}')
    sites = page.split('<table id="site-results"', 1)[1].split('</thead>', 1)[1].split('\n      </table>', 1)[0]
    quotas = page.split('<div id="quota-bars" class="bars">', 1)[1].split('\n      </div>', 1)[0]
    playback = page.split('<div class="bars" id="direction-bars">', 1)[1].split('\n      </div>', 1)[0]
    stations = page.split('<table id="station-results"', 1)[1].split('</thead>', 1)[1].split('\n      </table>', 1)[0]
    if folder is not None:
        if stations != '\n' + '\n'.join(pacific(folder)):
            raise ValueError('Check the Pacific station results')
        if playback != '\n' + '\n'.join(directions(folder)):
            raise ValueError('Check the six playback scores')
        if sites != '\n' + '\n'.join(tables(folder)):
            raise ValueError('Check site counts and outcomes against comparison.csv')
        if quotas != '\n' + '\n'.join(pooling(folder)):
            raise ValueError('Check October quotas against pooled-days.csv')
    if hashlib.sha256(stations.encode()).hexdigest() != '76a42aadba4acbea8108fbd1e9441c96dfcbdc7d8beb3843dca1331f07dcf5a4':
        raise ValueError('Review the Pacific station results')
    if hashlib.sha256((sites + quotas + playback).encode()).hexdigest() != '3860459185bd3df59e66d7e7c3e39f01aee2f18a2ba8499326f8093f53563dd7':
        raise ValueError('Review the site and allocation charts against the source tables')


if __name__ == '__main__':
    verify(Path(sys.argv[1]) if len(sys.argv) > 1 else None)
