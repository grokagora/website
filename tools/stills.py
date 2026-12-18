"""Export the viewer's opening poses for downloads, cards and posters."""

from hashlib import sha256
import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit

PUBLIC = Path(__file__).resolve().parents[1] / 'public'
STILLS = PUBLIC / 'assets/stills'
SCENES = {'lift': 'straight', 'transfer': 'diagonal', 'detour': 'bypass', 'detour-right': 'bypass'}
NAMES = [name + suffix + '.webp' for name in SCENES for suffix in ('', '-wide')]


def fingerprint():
    files = [PUBLIC / 'viewer.js', PUBLIC / 'results/motions.json', PUBLIC / 'assets/gold-cube.webp']
    files += [PUBLIC / 'assets/motion' / name for name in NAMES]
    files += [STILLS / name for name in NAMES]
    return {str(file.relative_to(PUBLIC)): sha256(file.read_bytes()).hexdigest() for file in files}


def verify():
    sources = fingerprint()
    for name in NAMES:
        if sources[f'assets/motion/{name}'] == sources[f'assets/stills/{name}']:
            raise ValueError(f'The {name} download is missing its cube')
    if sources != json.loads((STILLS / 'sources.json').read_text()):
        raise ValueError('Run tools/stills.py to refresh the illustrated poses')


def serve(route):
    path = urlsplit(route.request.url).path
    if path == '/':
        route.fulfill(content_type='text/html', body='<style>body{margin:0}div{position:absolute;inset:0}</style><img><div></div>')
    elif path in ('/viewer.js', '/results/motions.json') or path.startswith('/assets/'):
        route.fulfill(path=PUBLIC / path[1:])
    else:
        route.abort()


def render():
    from playwright.sync_api import sync_playwright

    STILLS.mkdir(exist_ok=True)
    with TemporaryDirectory() as work, sync_playwright() as runtime, runtime.webkit.launch() as browser:
        page = browser.new_page(service_workers='block', device_scale_factor=1)
        page.route('**/*', serve)
        for name in NAMES:
            wide = name.endswith('-wide.webp')
            scene = name.removesuffix('.webp').removesuffix('-wide')
            page.set_viewport_size(dict(width=1774, height=887) if wide else dict(width=1254, height=1254))
            page.goto('https://studio.invalid/')
            page.evaluate("""async ({name,layout,side}) => {
              const {viewer} = await import('/viewer.js')
              const image = document.querySelector('img')
              image.src = '/assets/motion/' + name
              const motion = viewer(document.querySelector('div'))
              const runs = await fetch('/results/motions.json').then(r => r.json())
              const {points,grips,target,wall} = runs.find(r => r.layout === layout)
              const metres = p => p.map(n => n / 100)
              const frames = points.map((p,i) => ({block:metres(p),grip:metres(grips[i]),target:metres(target)}))
              await Promise.all([motion.ready, image.decode()])
              if (image.naturalWidth !== innerWidth || image.naturalHeight !== innerHeight) throw Error(name)
              motion.load({frames,side}, wall, {layout,poster:true})
              const canvas = document.querySelector('canvas')
              const {data} = canvas.getContext('2d').getImageData(0,0,innerWidth,innerHeight)
              if (!data.some((v,i) => i%4 === 3 && v === 255)) throw Error('Missing cube in ' + name)
            }""", dict(name=name, layout=SCENES[scene], side='right' if scene.endswith('right') else 'left'))
            frame = Path(work) / 'frame.png'
            page.screenshot(path=frame)
            subprocess.run(['cwebp', '-quiet', '-q', '91', '-m', '5', str(frame), '-o', str(STILLS / name)], check=True)
    (STILLS / 'sources.json').write_text(json.dumps(fingerprint(), indent=2) + '\n')


if __name__ == '__main__':
    render()
