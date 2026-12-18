"""Refresh the shared graphics in the standalone replay, preserving its recorded trials."""

import base64
import json
from pathlib import Path

PUBLIC = Path(__file__).resolve().parent / 'public'


def refresh(html):
    head, script = html.split('const viewer=(()=>{\n')
    for tag, filename in (('<link rel="icon" href="', 'mark.svg'), ('<img class="lockup" src="', 'logo.svg')):
        start = head.index(tag + 'data:image/svg+xml;base64,') + len(tag)
        end = head.index('"', start)
        image = base64.b64encode((PUBLIC / filename).read_bytes()).decode('ascii')
        head = head[:start] + 'data:image/svg+xml;base64,' + image + head[end:]

    icons = script[script.index('const paths = '):script.index('const patterns = ')]
    embedded = script.split('const paintings=', 1)[1]
    images, tail = embedded.split(';\n', 1)
    paintings = {}
    for key in dict.fromkeys([*json.loads(images), 'gold-cube']):
        folder = PUBLIC / 'assets'
        if key not in ('replay', 'gold-cube'):
            folder /= 'motion'
        data = (folder / f'{key}.webp').read_bytes()
        paintings[key] = 'data:image/webp;base64,' + base64.b64encode(data).decode('ascii')

    modules = [(PUBLIC / name).read_text() for name in ('cube-light.js', 'cube.js', 'viewer.js')]
    effects = (PUBLIC / 'brand/distortion.js').read_text().strip()
    if 'export function viewer(' not in modules[-1] or any('</script' in code.lower() for code in (*modules, effects)):
        raise ValueError('Viewer and effects must be safe to embed in the tour')
    viewer = '\n'.join(line.removeprefix('export ') for module in modules
                       for line in module.splitlines() if not line.startswith('import '))
    return (
        head + 'const viewer=(()=>{\n' + viewer + '\nreturn viewer;\n})();\n'
        + icons + effects + '\n\nconst paintings='
        + json.dumps(paintings, separators=(',', ':')) + ';\n' + tail
    )


if __name__ == '__main__':
    tour = PUBLIC / 'tour/index.html'
    tour.write_text(refresh(tour.read_text()))
