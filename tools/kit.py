"""Package an explicit list of public files for local reproduction."""
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1] / 'public' / 'results'
ARCHIVE = ROOT / 'replicate' / 'grokagora-kit.zip'
FILES = {
    'replay.py': 'replicate/replay.py.txt',
    'challenge.py': 'replicate/challenge.py.txt',
    **{name: 'replicate/' + name for name in (
        'requirements.txt', 'report.json', 'challenge.json', 'README.md', 'challenge.md',
    )},
    **{name: name for name in (
        'rehearsal.json', 'skill.schema.json', 'skills.json', 'leaderboard.json', 'verify.py.txt',
        'holdout.csv', 'bypass_trials.csv', 'stress.csv', 'clearance.csv', 'protocol.md',
        'contact-audit.csv', 'travel.csv', 'waypoints.csv', 'grip.csv',
    )},
}


def content(source):
    data = (ROOT / source).read_bytes()
    if source.endswith('.md'):
        for original, local in [(b'../rehearsal.json', b'rehearsal.json'), (b'replay.py.txt', b'replay.py'),
                                (b'challenge.py.txt', b'challenge.py')]:
            data = data.replace(original, local)
        data = data.replace(b'https://grokagora.com/results/protocol.md', b'protocol.md')
    return data


def verify():
    with ZipFile(ARCHIVE) as kit:
        if sorted(kit.namelist()) != sorted(FILES):
            raise ValueError('Unexpected files in the replication kit')
        for name, source in FILES.items():
            entry = kit.getinfo(name)
            data = content(source)
            if entry.file_size != len(data) or entry.external_attr >> 16 != 0o100644 or kit.read(entry) != data:
                raise ValueError(f'Update {name} with python3 -I tools/kit.py')


if __name__ == '__main__':
    with ZipFile(ARCHIVE, 'w') as kit:
        for name, source in FILES.items():
            info = ZipInfo(name)
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            kit.writestr(info, content(source), ZIP_DEFLATED, compresslevel=9)
    verify()
