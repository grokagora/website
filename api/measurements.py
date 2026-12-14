"""Public measurement API. Only released snapshots are available to this process."""

import csv
import json
from pathlib import Path

PUBLIC = Path(__file__).resolve().parents[1] / 'public'
STUDIES = {'holdout': 'holdout.csv', 'stress': 'stress.csv', 'bypass': 'bypass_trials.csv'}


def summarize(filename):
    methods = {}
    with (PUBLIC / 'results' / filename).open(newline='', encoding='utf-8') as stream:
        for row in csv.DictReader(stream):
            name = row.get('method') or row['policy']
            counts = methods.setdefault(name, dict(count=0, placed=0, clean=0, distance=0., clean_distance=0.))
            placed = int(row['success'])
            clean = placed and not int(row['contact_sample'])
            distance = float(row['path_cm'])
            counts['count'] += 1
            counts['placed'] += placed
            counts['clean'] += int(clean)
            counts['distance'] += distance
            counts['clean_distance'] += distance * clean
    for stats in methods.values():
        stats['avg_path_cm'] = round(stats.pop('distance') / stats['count'], 2)
        clean_path = stats.pop('clean_distance')
        stats['avg_clean_path_cm'] = round(clean_path / stats['clean'], 2) if stats['clean'] else None
    return methods


def dataset():
    benchmarks = {name: summarize(path) for name, path in STUDIES.items()}
    snapshot = json.loads((PUBLIC / 'api/benchmarks.json').read_text())
    if benchmarks != snapshot:
        raise ValueError('Benchmark release and trial measurements disagree')
    experiments = json.loads((PUBLIC / 'scout/briefs.json').read_text())
    return {
        '/api/health': {'status': 'ok', 'mode': 'public', 'scout': False},
        '/api/benchmarks': benchmarks,
        '/api/research': experiments,
    }


DATA = dataset()


def application(environ, start_response):
    path = environ['PATH_INFO']
    method = environ['REQUEST_METHOD']
    if path not in DATA:
        status, result = '404 Not Found', {'error': 'Unknown endpoint'}
    elif method not in ('GET', 'HEAD'):
        status, result = '405 Method Not Allowed', {'error': 'Read-only endpoint'}
    else:
        status, result = '200 OK', DATA[path]
    body = json.dumps(result, separators=(',', ':'), allow_nan=False).encode()
    headers = [
        ('Content-Type', 'application/json'),
        ('Content-Length', str(len(body))),
        ('Access-Control-Allow-Origin', '*'),
        ('X-Content-Type-Options', 'nosniff'),
        ('Cache-Control', 'public, max-age=60' if path != '/api/health' and status == '200 OK' else 'no-store'),
    ]
    if status.startswith('405'):
        headers.append(('Allow', 'GET, HEAD'))
    start_response(status, headers)
    return [] if method == 'HEAD' else [body]
