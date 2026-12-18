"""Reconcile the planned workflow with the recorded trials and the GitHub overview."""

from hashlib import sha256
import json
from pathlib import Path
import re
import sys

PUBLIC = Path(__file__).resolve().parents[1] / 'public'


def verify(home, community=None):
    intro, _, rest = home.partition('<section id="workflow"')
    panel, _, after = rest.partition('</section>')
    if 'id="thesis"' not in intro or 'id="discovery"' not in after:
        raise ValueError('Place the workflow between the thesis and robotics results')

    studies = json.loads((PUBLIC / 'scout/briefs.json').read_text())
    study = next(item for item in studies if item['id'] == 'twinwm')
    pairs = study['report']['trials']
    question = re.search(r'data-idea="twinwm" data-question="([^"]+)"', after)
    revision = re.search(r'/blob/([0-9a-f]{40})/research/trials.csv', panel)
    if not revision or not question or len(pairs) != 4:
        raise ValueError('Check the calibration question, trial count and evidence revision')
    archive = f'https://github.com/grokagora/.github/blob/{revision[1]}/research'
    record = {
        'status': 'Planned workflow',
        'roles': ['Operations', 'Scout', 'Researcher', 'Tester', 'Reviewer', 'Writer'],
        'study': study['id'],
        'question': question[1],
        'evidenceRevision': revision[1],
        'source': study['source'],
        'trials': f'{archive}/trials.csv',
        'report': f'{archive}/README.md#clean-placements',
        'pairs': len(pairs),
    }
    if re.findall(r'<strong>([^<]+)</strong>', panel) != record['roles']:
        raise ValueError('Check the Grok Bot role order')
    text = re.sub('<[^>]+>', '', panel)
    if 'Grok Bot teams · Planned workflow' not in text or record['question'] not in text:
        raise ValueError('Keep the proposed workflow distinct from the recorded simulation')
    links = [record[k] for k in ('source', 'trials', 'report')] + ['/scout/?trials=1#twinwm']
    if 'data-study="twinwm"' not in panel or any(f'href="{link}"' not in panel for link in links):
        raise ValueError('Check calibration study and evidence links')

    for method, side in (('Raw', 'baseline'), ('Calibrated', 'candidate')):
        contacts = [i for i, pair in enumerate(pairs, 1) if pair[side]['contact_sample']]
        clean = sum(pair[side]['clean'] for pair in pairs)
        if contacts != ([1, 4] if side == 'baseline' else []) or not all(pair[side]['success'] for pair in pairs):
            raise ValueError(f'Check the {method} contact and placement description')
        cells = f'<th scope="row">{method}</th><td>{clean}/{len(pairs)}</td><td>{len(contacts)}</td>'
        if cells not in panel:
            raise ValueError(f'Check the {method} counts in the workflow')
        record[method.lower()] = {'clean': clean, 'contacts': len(contacts)}
    if community is not None and record != community:
        raise ValueError('Website evidence differs from the GitHub workflow record')


def verify_assets(manifest):
    sources = json.loads(manifest.read_text()).get('website')
    if not isinstance(sources, dict) or not sources:
        raise ValueError('Missing website inputs for the GitHub diagrams')
    for name, expected in sources.items():
        relative = Path(name)
        if relative.is_absolute() or '..' in relative.parts or relative.as_posix() != name or '\\' in name:
            raise ValueError('Expected a relative website asset path')
        asset = (PUBLIC / relative).resolve()
        if not asset.is_relative_to(PUBLIC) or not asset.is_file():
            raise ValueError(f'Invalid website input for GitHub diagrams: {name}')
        if sha256(asset.read_bytes()).hexdigest() != expected:
            raise ValueError(f'Website input differs from the GitHub diagrams: {name}')
    return len(sources)


if __name__ == '__main__':
    if len(sys.argv) != 2:
        raise SystemExit('Usage: python3 -I tools/check_workflow.py path/to/research/workflow.json')
    record = Path(sys.argv[1]).resolve()
    verify((PUBLIC / 'index.html').read_text(), json.loads(record.read_text()))
    manifest = record.parent.parent / 'scripts/diagrams/sources.json'
    if manifest.exists():
        print(f'{verify_assets(manifest)} website inputs match the GitHub diagrams.')
    print('Calibration roles, evidence and links match the GitHub workflow record.')
