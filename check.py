"""Check the published tree without starting the research service."""

import hashlib
import csv
import json
import runpy
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parent / 'public'
FRICTION_KIT = ROOT / 'research/friction/friction-study.zip'
KIT_FILES = {
    'logo.svg': 'logos/Grokagora-lockup.svg',
    'mark.svg': 'logos/icon-small.svg',
    'brand/files/lockup.svg': 'logos/Grokagora-lockup.svg',
    'brand/files/lockup-reverse.svg': 'logos/Grokagora-lockup-light.svg',
    'brand/files/Grokagora-coin.svg': 'logos/coin-etched.svg',
    'brand/files/Grokagora-coin.png': 'logos/coin-etched.png',
    'brand/files/Grokagora-X-profile.svg': 'social/Grokagora-X-profile.svg',
    'brand/files/Grokagora-X-profile.png': 'social/Grokagora-X-profile.png',
    'assets/grokagora-share.png': 'social/Grokagora-share.png',
}


footer_tools = runpy.run_path(str(ROOT.parent / 'tools' / 'sync_footer.py'))


class Links(HTMLParser):
    def handle_starttag(self, tag, attrs):
        for name, value in attrs:
            if name not in ('href', 'src', 'poster') or not value or not value.startswith('/'):
                continue
            path = urlsplit(value).path
            target = ROOT / path.lstrip('/')
            if target.is_dir():
                target /= 'index.html'
            if not target.is_file() or not target.resolve().is_relative_to(ROOT):
                raise ValueError(f'Invalid public link {path}')


def check_clearance():
    def read(name):
        with (ROOT / 'results' / name).open(newline='') as source:
            return list(csv.DictReader(source))

    coarse = read('clearance.csv')
    audit = read('contact-audit.csv')
    travel = read('travel.csv')
    cases = sum(int(r['cases']) for r in audit)
    shared = sum(int(r['jointly_clean']) for r in audit)
    if cases != 72 or shared != 36 or sum(int(r['jointly_clean']) for r in travel) != shared:
        raise ValueError('Check the clearance placements and common subset')
    for before, after in zip(coarse, audit, strict=True):
        if before['height_cm'] != after['height_cm'] or int(after['within_target_runs']) != 3 * int(after['cases']):
            raise ValueError('Mismatched contact audit')
    results = (ROOT / 'results/index.html').read_text()
    for key, name in [('fixed', 'Fixed margin'), ('local', 'Nearest heights'), ('tree', 'Learned tree')]:
        old = sum(int(r[f'{key}_contacts']) for r in coarse)
        hits = sum(int(r[f'{key}_contacts']) for r in audit)
        path = sum(float(r[f'{key}_total_cm']) for r in travel) / shared
        cells = f'<th scope="row">{name}</th><td>{cases - old}/{cases}</td><td>{cases - hits}/{cases}</td><td>{path:.3f} cm</td>'
        if cells not in results:
            raise ValueError(f'Update the clearance results for {name}')

    rows = read('waypoints.csv')
    for offset, label in [('0', 'Exact'), ('5', '5 mm low')]:
        matched = [r for r in rows if r['under_mm'] == offset]
        for field in ('pairs', 'vertical_clean', 'forward_clean', 'forward_shorter'):
            if sum(int(r[field]) for r in matched) != 96:
                raise ValueError(f'Check the matched waypoint runs for {label}')
        up, forward = (sum(float(r[k + '_total_cm']) for r in matched) / 96 for k in ('vertical', 'forward'))
        cells = f'<th scope="row">{label}</th><td>{up:.2f}</td><td>{forward:.2f}</td><td>{up - forward:.2f}</td>'
        if cells not in results:
            raise ValueError(f'Update the paired distances for {label}')
    settings = read('grip.csv')
    passed = sum(int(r['both_clean']) == 96 and min(float(r['exact_saved_total_cm']),
                 float(r['low_saved_total_cm'])) >= 48 * 0.5 for r in settings)
    if len(settings) != 54 or passed != 12 or f'{passed} of {len(settings)}' not in results:
        raise ValueError('Check the load and grip comparison')


def check_friction():
    def counts(html):
        marker = '<script id="data" type="application/json">'
        if html.count(marker) != 1:
            raise ValueError('Missing or duplicate friction counts')
        return json.loads(html.split(marker)[1].split('</script>', 1)[0])

    digest = hashlib.sha256(FRICTION_KIT.read_bytes()).hexdigest()
    if digest != 'b373188af04f597324f44e07c9487f2d97d4f85984425bfe83b3187acb573a0f':
        raise ValueError('Unexpected friction study archive')
    folder = FRICTION_KIT.parent
    with ZipFile(FRICTION_KIT) as kit:
        for name in ('friction.mp4', 'robot.mp4', 'friction.vtt', 'lift.webp', 'plan.md', 'summary.csv'):
            entry = 'evidence/summary.csv' if name == 'summary.csv' else name
            if (folder / name).read_bytes() != kit.read('friction-study/discovery/cone/' + entry):
                raise ValueError(f'Friction study archive differs from {name}')
        if counts((folder / 'index.html').read_text()) != counts(kit.read('friction-study/index.html').decode()):
            raise ValueError('Friction counts differ from the study archive')


def check_review_queue():
    page = (ROOT / 'research/index.html').read_text()
    panel = page.split('id="upcalls"', 1)[1].split('</section>', 1)[0]
    groups = json.loads(panel.split('<script type="application/json">')[1].split('</script>')[0])
    parts = [groups['initial'], groups['additional']]
    combined = groups['all']
    for field in ('references', 'slots', 'candidates'):
        if combined[field] != sum(part[field] for part in parts):
            raise ValueError(f'Inconsistent right whale {field}')
    hits = [sum(pair) for pair in zip(*(part['hits'] for part in parts), strict=True)]
    if hits != combined['hits'] or len(hits) != 4:
        raise ValueError('Check the four upcall totals')
    if f"{combined['slots']:,} review slots · {combined['references']:,} reference calls" not in panel:
        raise ValueError('Review budget differs from the static table')
    passes = [combined['candidates'], 0, combined['slots'] * 2, combined['candidates']]
    for row, count, clips in zip(panel.split('<th scope="row">')[1:], hits, passes, strict=True):
        cells = row.split('</tr>')[0]
        if f'<td>{count:,}</td>' not in cells or not cells.endswith(f'>{clips:,}</td>'):
            raise ValueError('Refresh the static upcall comparison')
    clips = page.split('id="short-clips"', 1)[1].split('</section>', 1)[0]
    expected = [
        ('Single sweep', '0.6381', 240),
        ('103 sweeps', '0.6401', 209),
        ('Logistic regression', '0.6597', 226),
        ('Trees', '0.7214', 264),
    ]
    for row, (name, ap, hits) in zip(clips.split('<th scope="row">')[1:], expected, strict=True):
        if row.split('</tr>')[0] != f'{name}</th><td>{ap}</td><td style="--hits:{hits}">{hits}</td>':
            raise ValueError(f'Check the Cornell clip ranking for {name}')
    for asset in ('upcalls.js', 'upcalls.css'):
        digest = hashlib.sha256((ROOT / 'research' / asset).read_bytes()).hexdigest()[:8]
        if f'/research/{asset}?v={digest}' not in page:
            raise ValueError(f'Refresh the reference to {asset}')


check_clearance()
check_friction()
check_review_queue()
kit_tools = runpy.run_path(str(ROOT.parent / 'tools' / 'kit.py'))
kit_tools['verify']()
copy_tools = runpy.run_path(str(ROOT.parent / 'tools' / 'public_copy.py'))
copy_tools['check_release'](ROOT)

for file in ROOT.rglob('*'):
    if file.is_symlink() or file.name.startswith('.') or file.suffix in {'.py', '.db', '.pem', '.key', '.sqlite'}:
        raise ValueError(f'Unexpected publication path {file.name}')
    if file.suffix == '.html':
        html = file.read_text()
        if html != footer_tools['refresh'](file, html):
            raise ValueError(f'Run tools/sync_footer.py to refresh {file.relative_to(ROOT)}')
        Links().feed(html)
    if file.suffix == '.zip' and file not in (kit_tools['ARCHIVE'], FRICTION_KIT):
        if file.relative_to(ROOT).as_posix() != 'brand/files/Grokagora-identity.zip':
            raise ValueError('Unrecognized public archive')
        with ZipFile(file) as kit:
            if kit.testzip() is not None:
                raise ValueError('Damaged identity archive')
            for asset, entry in KIT_FILES.items():
                if kit.read('Grokagora-identity/' + entry) != (ROOT / asset).read_bytes():
                    raise ValueError(f'Brand kit differs from {asset}')

research = (ROOT / 'research/index.html').read_text()
if 'href="/research/friction/"' not in research:
    raise ValueError('Missing research link to the friction study')
home = (ROOT / 'index.html').read_text()
runpy.run_path(str(ROOT.parent / 'tools' / 'check_workflow.py'))['verify'](home)
one_bit = runpy.run_path(str(ROOT.parent / 'tools' / 'check_one_bit.py'))
one_bit['verify']()
runpy.run_path(str(ROOT.parent / 'tools' / 'check_transfer.py'))['verify']()
backwards = runpy.run_path(str(ROOT.parent / 'tools' / 'sync_backwards.py'))
backwards['verify'](backwards['PAGE'].read_text())
for source in (home, research, (ROOT / 'docs/index.html').read_text()):
    if 'href="/research/one-bit/"' not in source:
        raise ValueError('Missing link to the one-bit study')
    if 'href="/research/backwards/"' not in source:
        raise ValueError('Missing link to the time reversal study')
    for study in ('apollo', 'apollo/calendar', 'apollo/shadow', 'apollo/locate', 'apollo/pairs', 'apollo/dawn', 'squares', 'clock'):
        if f'href="/research/{study}/"' not in source:
            raise ValueError(f'Missing link to {study}')
for name, digest in {
    'clock/patterns.txt': '086c5e29ace0b0c721e833dc5dc84dc86f0c7c9455364abdc95fe43c5d4f9122',
    'clock/ranks.bin': 'c5e5f69df07cd304aab3f3ca1b6570b3807d5dbdb62eb76d58738333cfd8e781',
    'clock/answers.csv': '07151bf960bcbf966a215503538cfc449d3195d0aefd858dc75719407d6d14f3',
    'apollo/shadow/bands.bin': '929eac5bb61247b328de826a2f4149d97d30eea73890c7404d0f907f67dac503',
    'apollo/shadow/dates.json': '692f21b29ea1701142174929e1e9d23fdbea3eef782db0d35d953dd06e3f99c7',
    'apollo/shadow/globe.json': '053243e33001ebca22f68044af62ae84c96083eeb97c919505a6c9ecfda9e881',
    'apollo/locate/times.bin': '6d43faafb55256e3341e53758ce2d63fa6e3b4161007b8bab985b65756273015',
    'apollo/locate/sky.json': '005503ad39885ee1569b6d4a3940abd4bd4a7eff833effe7a30864aa640cd790',
    'apollo/locate/sites.json': '2d941e1fe9abd9cdbe456fa0be5b3efcd3f2c51d31a37450816971313e636b38',
    'apollo/locate/signals.json': 'ab0e7c0e240dcd223992fc38e77f20122dcb85df2ccb0fc669b53537ec3262f2',
    'apollo/pairs/clips.bin': '97dca3c1728a8554edf7b5c391981e664b4a743b8348f83830d01decf2e7e1ed',
    'apollo/pairs/answers.json': 'f1a7cbfe3c7f4a896279d8b69604169b5ca49793d1aafbb5fe80b843b58ca04f',
    'apollo/dawn/data.json': '10446ab55ef7a4f8ccfdaf0b3eef9865a3ba7bae3d88b17fbb4c1d9aaa382ede',
    'apollo/dawn/dawn.bin': '9fc5a7186a73095627f64f7c1ece816b18df140743989ee44a437e42b51f660e',
    'apollo/dawn/sightlines.json': 'e9b09c501eacc95b6f5082dd546df00c3bc91311257344582a39e00dfbad3851',
    'apollo/dawn/AS15-82-11055.jpg': '465321f85aeb0d3d88ddde0decf056062427da24265e101577075d8fe58f41e6',
    'apollo/april.json': '46ffd2f36c5a49b9cc55cf062fed0f05966417596bd836dbcbb9ba7315ebb473',
    'apollo/september.json': 'ffa0c607299fe89877d4ec8d0cce77183f4416e3cbc662cd5d9849a40575b5a2',
    'apollo/calendar/calendar.js': 'e0908723e545d8aa432d6c3654e6dd0a2f2838a99759db48a7c4ef888eff5168',
    'apollo/waveforms.json': '6f9bd6803ead80c21c3677e3fdd4de32641671c599aa99b3b733178d4d927d91',
    'apollo/lroc_color_2k.jpg': 'f7130a1822681fa7512d7dcfd40db8c10b9ba4f06777910348698260ed7a2170',
    'squares/tiles.csv': '9713e9e7bd45ac59c4a3823b5909a7cfbbaa481320558704c5efec7fdbff0922',
    'squares/tiles-9-14.csv': 'c05b5891e539c2785046f1f81e4182026d7d1db9f6f4c7fefcee5301ddb2d302',
    'eclipses.png': 'd67af90723292ca4866cdfff9cb8372f1d1a97d31461558a47632b8c059a2296',
}.items():
    if hashlib.sha256((ROOT / 'research' / name).read_bytes()).hexdigest() != digest:
        raise ValueError(f'Check the research source for {name}')
coverage = runpy.run_path(str(ROOT.parent / 'tools' / 'sync_coverage.py'))
dataset = research.split(coverage['MARKER'])[1].split('</script>', 1)[0]
coverage['verify'](json.loads(dataset))
transfer = runpy.run_path(str(ROOT.parent / 'tools' / 'sync_transfer.py'))
comparison = research.split(transfer['MARKER'])[1].split('</script>', 1)[0]
transfer['verify'](json.loads(comparison))
breadth = runpy.run_path(str(ROOT.parent / 'tools' / 'sync_breadth.py'))
dates = research.split(breadth['MARKER'])[1].split('</script>', 1)[0]
breadth['verify'](json.loads(dates))
if research.count('id="casey-dates"') != 1 or 'href="#casey-dates"' not in research:
    raise ValueError('Missing Casey date comparison or section link')
if research.count('id="california"') != 1 or 'href="/research/#california"' not in home:
    raise ValueError('Missing California model comparison or home link')
for field in ('bioacoustics', 'casey', 'astronomy', 'lunar', 'mathematics', 'manufacturing', 'coastal', 'robotics'):
    if research.count(f'id="{field}"') != 1 or f'href="/research/#{field}"' not in home or f'href="#{field}"' not in research:
        raise ValueError(f'Missing research section or home link for {field}')

runpy.run_path(str(ROOT.parent / 'tools' / 'stills.py'))['verify']()

study_tools = runpy.run_path(str(ROOT.parent / 'tools' / 'sync_study.py'))
study = (ROOT / 'downloads/study.html').read_text()
if study != study_tools['refresh'](study):
    raise ValueError('Run tools/sync_study.py to refresh the offline study')

tour_tools = runpy.run_path(str(ROOT.parent / 'sync_tour.py'))
tour = (ROOT / 'tour/index.html').read_text()
if tour != tour_tools['refresh'](tour):
    raise ValueError('Run sync_tour.py to refresh the offline tour')

for path in ('index.html', 'docs/index.html', 'tour/index.html', 'brand/index.html', 'scout/index.html',
             'results/index.html', 'results/replicate/index.html', 'results/rehearsal.vtt',
             'results/rehearsal.mp4', 'results/rehearsal.webm',
             'assets/replay.webp', 'assets/grokagora-demo.mp4', 'assets/grokagora-demo.webm', 'measurements.js'):
    if not (ROOT / path).is_file():
        raise FileNotFoundError(path)

for name in ('c024.png', 'paths.png', 'motion.png', 'scores.png', 'fields.png', 'stacks.png', 'c024-forecast.png',
             'a7.png', 'deblend.png', 'displacement.png', 'prediction.png'):
    if not (ROOT / 'research' / name).read_bytes().startswith(b'\x89PNG\r\n\x1a\n'):
        raise ValueError(f'Invalid research figure {name}')

for name in ('interval.pdf', 'two-vectors.pdf'):
    if not (ROOT / 'research' / name).read_bytes().startswith(b'%PDF-'):
        raise ValueError(f'Invalid research note {name}')

for motion in json.loads((ROOT / 'results/motions.json').read_text()):
    if not motion['points'] or len(motion['points']) != len(motion['grips']):
        raise ValueError(f"Unpaired cube and gripper samples in {motion['layout']}")

if set(json.loads((ROOT / 'api/benchmarks.json').read_text())) != {'holdout', 'stress', 'bypass'}:
    raise ValueError('Incomplete benchmark snapshot')
for experiment in json.loads((ROOT / 'scout/briefs.json').read_text()):
    if len(experiment['report']['trials']) != 4:
        raise ValueError('Incomplete trial pairs')
print('Public copy, pages, research snapshots and archives verified')
