"""Reconcile the published search index, chart and validation hashes."""
import csv
import hashlib
import json
import sys
import zlib
from pathlib import Path

STUDY = Path(__file__).resolve().parents[1] / 'public/research/one-bit'
MARKER = '<script id="pair-data" type="application/json">'


def extract(folder):
    with (folder / 'october.csv').open() as stream:
        table = {(r['channel'], r['budget'], r['method']): r
                 for r in csv.DictReader(stream) if r['scope'] == 'month'}
    data = {}
    for channel in ('CDH', 'CHZ'):
        data[channel] = {}
        for pct in ('5', '10', '20'):
            bits = table[channel, pct, 'bits']
            competitors = [v for (c, p, k), v in table.items()
                           if c == channel and p == pct and k not in ('bits', 'sign', 'density')]
            best = max(competitors, key=lambda row: int(row['any']))
            data[channel][pct] = dict(bits=int(bits['any']), full=int(best['any']),
                                      method=best['method'], both=int(best['both']),
                                      selected=int(bits['selected']))
    return data


def verify(folder=None):
    page = (STUDY / 'index.html').read_text()
    worker = (STUDY / 'scan.js').read_text()
    data = json.loads(page.split(MARKER)[1].split('</script>', 1)[0])
    if folder is not None and data != extract(folder):
        raise ValueError('Review the one-bit chart against the source tables')
    if hashlib.sha256(json.dumps(data, sort_keys=True).encode()).hexdigest() != '435dec0e8e7f8c1e4528cb22ea5fc25b07fee26c9360d9edf00fc6aaeba7de23':
        raise ValueError('Compare the chart against all six published combinations')
    packed = (STUDY / 'pressure.dat').read_bytes()
    if hashlib.sha256(packed).hexdigest() != '330ed1bce49ce4b276f58b0bf5bcb5c484fb905e1affd005e8fe8b92c3807db7':
        raise ValueError('Different compressed pressure index')
    raw = zlib.decompress(packed)
    if len(raw) != 33480000 or hashlib.sha256(raw).hexdigest() not in worker:
        raise ValueError('The search input does not match the worker')
    if '59d32fd1e33f05e75e681f1f85c6bee6569e529a36a161b24472ab651a7e4d6a' not in worker:
        raise ValueError('Review the independent score digest')


if __name__ == '__main__':
    verify(Path(sys.argv[1]) if len(sys.argv) > 1 else None)
