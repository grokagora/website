"""Export the viewer's opening poses for downloads, cards and posters."""

from base64 import b64decode
from hashlib import sha256
import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit

PUBLIC = Path(__file__).resolve().parents[1] / 'public'
STILLS = PUBLIC / 'assets/stills'
CUBES = PUBLIC / 'assets/cubes'
SCENES = {'lift': 'straight', 'transfer': 'diagonal', 'detour': 'bypass', 'detour-right': 'bypass'}
NAMES = [name + suffix + '.webp' for name in SCENES for suffix in ('', '-wide')]


def sample(scene, x, y):
    from PIL import Image

    # Both crops share one finish. Sample the lighting near pickup in the wide painting.
    with Image.open(PUBLIC / 'assets/motion' / f'{scene}-wide.webp') as image:
        pixels = image.load()
        area = [pixels[i, j][:3] for i in range(x - 86, x + 86, 2) for j in range(y - 72, y + 72, 2)]
    area.sort(key=lambda c: 3 * c[0] + 6 * c[1] + c[2])
    count = len(area) // 5

    def mean(group):
        return [round(sum(band) / len(band)) for band in zip(*group)]

    return dict(sun=mean(area[-count:]), mid=mean(area), bounce=mean(area[:count]))


def lighting():
    spots = {'lift': (972, 411), 'transfer': (641, 545), 'detour': (762, 749), 'detour-right': (915, 742)}
    rows = [f'  "{name}": {json.dumps(sample(name, *xy))}' for name, xy in spots.items()]
    header = '// Sampled from the paintings by tools/stills.py.\nexport const sceneLight = {\n'
    (PUBLIC / 'cube-light.js').write_text(header + ',\n'.join(rows) + '\n};\n')


def textures(page, work):
    CUBES.mkdir(exist_ok=True)
    page.goto('https://studio.invalid/')
    images = page.evaluate("""async () => {
      const {PaintedCube,cubeFinishes} = await import('/cube.js')
      const image = new Image()
      image.src = '/assets/gold-cube.webp'
      await image.decode()
      const cube = new PaintedCube(image)
      const textures = {}
      for (const scene of Object.keys(cubeFinishes)) {
        cube.light(scene)
        textures[scene] = cube.canvas.toDataURL().split(',')[1]
      }
      return textures
    }""")
    if set(images) != {*SCENES, 'diagram'} or len(set(images.values())) != len(images):
        raise ValueError('Each scene needs its own cube finish')
    frame = Path(work) / 'cube.png'
    for scene, data in images.items():
        frame.write_bytes(b64decode(data, validate=True))
        subprocess.run(['cwebp', '-quiet', '-lossless', str(frame), '-o', str(CUBES / f'{scene}.webp')], check=True)


def fingerprint():
    files = [PUBLIC / 'viewer.js', PUBLIC / 'results/motions.json', PUBLIC / 'assets/gold-cube.webp']
    files += [PUBLIC / 'cube.js', PUBLIC / 'cube-light.js']
    files += [CUBES / f'{scene}.webp' for scene in (*SCENES, 'diagram')]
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
    elif path in ('/viewer.js', '/cube.js', '/cube-light.js', '/results/motions.json') or path.startswith('/assets/'):
        route.fulfill(path=PUBLIC / path[1:])
    else:
        route.abort()


def render():
    from playwright.sync_api import sync_playwright

    STILLS.mkdir(exist_ok=True)
    lighting()
    with TemporaryDirectory() as work, sync_playwright() as runtime, runtime.webkit.launch() as browser:
        page = browser.new_page(service_workers='block', device_scale_factor=1)
        page.route('**/*', serve)
        textures(page, work)
        for name in NAMES:
            wide = name.endswith('-wide.webp')
            scene = name.removesuffix('.webp').removesuffix('-wide')
            page.set_viewport_size(dict(width=1774, height=887) if wide else dict(width=1254, height=1254))
            page.goto('https://studio.invalid/')
            page.evaluate("""async ({name,layout,side}) => {
              const {viewer,project} = await import('/viewer.js')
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
              const {poster,size} = project({frames,side},{layout},innerWidth > innerHeight)
              const {data} = canvas.getContext('2d').getImageData(poster.x-size/2,poster.y-size/2,size,size)
              let solid = 0
              for (let i=3;i<data.length;i+=4) if (data[i]>235) solid++
              if (solid < size*size*.55) throw Error('Missing cube in ' + name)
            }""", dict(name=name, layout=SCENES[scene], side='right' if scene.endswith('right') else 'left'))
            frame = Path(work) / 'frame.png'
            page.screenshot(path=frame)
            subprocess.run(['cwebp', '-quiet', '-q', '91', '-m', '5', str(frame), '-o', str(STILLS / name)], check=True)
    (STILLS / 'sources.json').write_text(json.dumps(fingerprint(), indent=2) + '\n')


if __name__ == '__main__':
    render()
