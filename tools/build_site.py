"""Assemble the static site without changing the two self-contained source documents."""

from pathlib import Path
import runpy
import shutil

TOOLS = Path(__file__).resolve().parent
ROOT = TOOLS.parent
OUT = ROOT / 'output/site'


def build():
    runpy.run_path(str(ROOT / 'check.py'))
    if OUT.exists():
        shutil.rmtree(OUT)
    shutil.copytree(ROOT / 'public', OUT)
    # Legacy direct links to the paintings should also download the finished pose.
    for still in (OUT / 'assets/stills').glob('*.webp'):
        shutil.copyfile(still, OUT / 'assets' / still.name)
    for module in ('seo', 'responsive', 'online'):
        runpy.run_path(str(TOOLS / f'{module}.py'))['build'](OUT)
    runpy.run_path(str(TOOLS / 'public_copy.py'))['check_release'](OUT)
    print('Static site ready in output/site')


if __name__ == '__main__':
    build()
