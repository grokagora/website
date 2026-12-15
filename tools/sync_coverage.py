"""Extract the two published 10% review curves from the community archive."""
import csv
import json
import sys
from pathlib import Path

PAGE = Path(__file__).resolve().parents[1] / 'public/research/index.html'
MARKER = '<script type="application/json" id="coverage-data">'


def extract(source):
    curves = {'current': [], 'symmetric': []}
    with source.open(newline='') as stream:
        for row in csv.DictReader(stream):
            method = row['method']
            if method not in curves or row['budget'] != '10' or row['subset'] != 'all':
                continue
            if row['eligible'] != '67018' or int(row['percent']) != len(curves[method]):
                raise ValueError('Unexpected duration threshold or annotation denominator')
            curves[method].append(int(row['covered']))
    verify(curves)
    return json.dumps(curves, separators=(',', ':'))


def verify(curves):
    alone, context = curves['current'], curves['symmetric']
    for counts in (alone, context):
        if len(counts) != 101 or sorted(counts, reverse=True) != counts:
            raise ValueError('Expected 101 non-increasing counts per method')
    if alone[::50] != [32531, 27502, 11188] or context[::50] != [28881, 25418, 16547]:
        raise ValueError('Duration chart differs from the published comparison table')
    if any((a < b) != (i >= 61) for i, (a, b) in enumerate(zip(alone, context))):
        raise ValueError('The reported 61% crossover has changed')


if __name__ == '__main__':
    before, remainder = PAGE.read_text().split(MARKER)
    _, after = remainder.split('</script>', 1)
    PAGE.write_text(before + MARKER + extract(Path(sys.argv[1])) + '</script>' + after)
