"""Publish lighter web editions beside the self-contained replay and study."""

import base64
import hashlib
import json
import re
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

EMBEDDED = re.compile(r'data:(?:font/woff2|image/svg\+xml|image/webp);base64,([A-Za-z0-9+/=]+)')


def study(html, media):
    media.mkdir(exist_ok=True)
    csv = re.search(r'data:text/csv;base64,([A-Za-z0-9+/=]+)', html)
    if not csv:
        raise ValueError('Missing study results')
    (media / 'outcomes.csv').write_bytes(base64.b64decode(csv[1], validate=True))
    html = html.replace(csv[0], '/downloads/study-media/outcomes.csv')

    start = html.index('const data=') + len('const data=')
    end = html.index(';\n', start)
    data = json.loads(html[start:end])
    for case in data['cases'].values():
        clips = case['media']
        for key, encoded in clips.items():
            video = base64.b64decode(encoded, validate=True)
            if video[4:8] != b'ftyp':
                raise ValueError('Invalid recording in study')
            name = hashlib.sha256(video).hexdigest()[:16] + '.mp4'
            (media / name).write_bytes(video)
            clips[key] = '/downloads/study-media/' + name

    payload = json.dumps(data, separators=(',', ':')).replace('<', r'\u003c')
    html = html[:start] + payload + html[end:]
    source = 'film.src="data:video/mp4;base64,"+item().media[id+type]'
    if html.count(source) != 1:
        raise ValueError('Study playback source changed')
    return html.replace(source, 'film.src=item().media[id+type]').replace('preload="auto"', 'preload="metadata"')


def build(public: Path):
    if public.resolve() == Path(__file__).resolve().parents[1] / 'public':
        raise ValueError('Use a staged copy of public to preserve the standalone originals')

    files = [public / 'mark.svg', public / 'logo.svg', *public.glob('vendor/*.woff2'), *public.glob('assets/*.webp'),
             *public.glob('assets/stills/*.webp'), *public.glob('assets/motion/*.webp')]
    assets = {hashlib.sha256(f.read_bytes()).digest(): '/' + f.relative_to(public).as_posix() for f in files}

    def lookup(match):
        digest = hashlib.sha256(base64.b64decode(match[1], validate=True)).digest()
        if digest not in assets:
            raise ValueError('Embedded artwork or font does not match the published assets')
        return assets[digest]

    downloads = public / 'downloads'
    for name, path, intro in (
        ('replay', public / 'tour/index.html', '<div class="intro">'),
        ('study', downloads / 'study.html', '<p class="lead">'),
    ):
        original = path.read_bytes()
        html = EMBEDDED.sub(lookup, original.decode())
        if name == 'replay':
            policy = 'font-src data:; img-src data: blob:'
            if html.count(policy) != 1:
                raise ValueError('Unexpected replay content security policy')
            html = html.replace(policy, "font-src 'self'; img-src 'self' blob:; connect-src 'self'")
            html = html.replace('image.src = paintingSrc(key);', """image.src = matchMedia('(max-width: 500px)').matches && ['lift','detour','transfer'].includes(key)
    ? '/assets/compact/' + key + '.webp' : paintingSrc(key);""")
            preload = '<link rel="preload" as="image" href="/assets/compact/lift.webp" media="(max-width: 500px)" fetchpriority="high">'
        else:
            html = study(html, downloads / 'study-media')
            html = html.replace('poster="/assets/stills/lift-wide.webp"', 'poster="/assets/compact/lift-wide.webp"')
            preload = '<link rel="preload" as="image" href="/assets/compact/lift-wide.webp" fetchpriority="high">'

        html = html.replace('</head>', preload + '\n</head>', 1)
        archive = downloads / f'grokagora-{name}.zip'
        with ZipFile(archive, 'w') as bundle:
            bundle.writestr(ZipInfo(archive.stem + '.html'), original, ZIP_DEFLATED)
        size = archive.stat().st_size / 1_000_000
        link = (f' <a href="/downloads/{archive.name}" download style="text-decoration:underline;text-underline-offset:.2em">'
                f'Download the offline {name} (ZIP, {size:.1f} MB)</a>')
        end = html.index('</p>', html.index(intro))
        path.write_text(html[:end] + link + html[end:])
