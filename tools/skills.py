"""Build the two simulation examples from the published rehearsal, without fitting to its test seed."""
import json
from hashlib import sha256
from pathlib import Path
from statistics import mean

ROOT = Path(__file__).resolve().parents[1] / 'public' / 'results'


def registry():
    raw = (ROOT / 'rehearsal.json').read_bytes()
    record = json.loads(raw)
    result = record['result']
    scene = record['request']
    trials = result['trials']
    groups = {}
    for trial in trials:
        groups.setdefault(trial['option'], []).append(trial)
    if len(groups) != 4 or any(sorted(t['seed'] for t in pair) != [40, 41] for pair in groups.values()):
        raise ValueError('Every candidate needs the same two practice placements.')
    eligible = {i: mean(t['path_cm'] for t in pair) for i, pair in groups.items()
                if all(t['success'] and not t['contact_sample'] for t in pair)}
    winner = min(eligible, key=eligible.get)
    if winner != result['winner'] or any(t['carry_cm'] != result['adapted']['carry_cm'] for t in groups[winner]):
        raise ValueError('The selected lift does not match the practice trials.')
    items = []
    for version, method in enumerate(['baseline', 'adapted'], start=1):
        run = result[method]
        if run['seed'] in {40, 41} or run['seed'] != scene['seed']:
            raise ValueError('The evaluation seed must be independent of practice.')
        items.append({
            'id': 'fetch-lift', 'version': version, 'parent': version-1 if version > 1 else None,
            'contributor': 'Grokagora', 'status': 'simulation-example',
            'scene': {'robot': 'Fetch', 'layout': 'diagonal' if scene['diagonal'] else 'straight',
                      'divider_cm': scene['wallMm'] / 10, 'object': 'cube'},
            'steps': ['grasp', 'lift', 'cross', 'place'], 'carry_cm': run['carry_cm'],
            'selection': 'Use the maximum lift height from the original demonstration.' if method == 'baseline' else
                         'Choose the lift with the shortest average path among those that cleared the divider from both starting positions.',
            'evaluation': {'seed': run['seed'], 'error_cm': run['final_error_cm'], 'travel_cm': run['path_cm'],
                           'placed': bool(run['success']), 'contact': bool(run['contact_sample'])},
            'limits': ['The original lift struck the raised divider.' if method == 'baseline' else
                       'We tested one starting position at this divider height. Performance in other scenes remains unknown.',
                       'The simulation uses a scripted grasp. We have not tested it on a physical robot.'],
            'evidence': {'file': 'rehearsal.json', 'sha256': sha256(raw).hexdigest(),
                         'pointer': '/result/' + method},
            'reuse': 'For reproduction and comparison in the Fetch simulation. No transfer or commercial license is specified.',
        })
    return items


if __name__ == '__main__':
    (ROOT / 'skills.json').write_text(json.dumps(registry(), indent=2) + '\n')
