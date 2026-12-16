"""Generate the month graphic and sharing preview from the compressed index."""

import json
import re
import zlib
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

PUBLIC = Path(__file__).resolve().parents[1] / 'public'
STUDY = PUBLIC / 'research' / 'one-bit'
PAPER = '#fff8eb'
INK = '#103f3d'
SEA = '#35645c'
BRASS = '#936125'
EDGE = '#b3c2b9'
SCALE = 3


def traces():
    data = zlib.decompress((STUDY / 'pressure.dat').read_bytes())
    # One quarter hour at 100 Hz, packed eight samples per byte.
    step = 15 * 60 * 100 // 8
    if len(data) != 31 * 96 * step:
        raise ValueError('Expected the entire October search index')
    counts = [int.from_bytes(data[i:i + step], 'big').bit_count() for i in range(0, len(data), step)]
    return [counts[i:i + 96] for i in range(0, len(counts), 96)]


def update_page(rows):
    page = STUDY / 'index.html'
    source = page.read_text()
    start, body = source.split('<g id="traces">')
    _, rest = body.split('</g>', 1)
    lines = []
    for i, row in enumerate(rows):
        points = ' '.join(f'{3 + 6*j},{n}' for j, n in enumerate(row))
        lines.append(f'            <polyline transform="translate(0 {28 + 10*i}) scale(1 -.0045)" points="{points}"/>')
    page.write_text(start + '<g id="traces">\n' + '\n'.join(lines) + '\n          </g>' + rest)
    data = re.search(r'<script id="pair-data" type="application/json">(.*?)</script>', source)
    return json.loads(data.group(1))['CDH']['10']


def render(rows, result):
    image = Image.new('RGB', (1200 * SCALE, 630 * SCALE), PAPER)
    draw = ImageDraw.Draw(image)

    def label(x, y, text, face, size, color=INK, anchor='ls'):
        font = ImageFont.truetype(str(PUBLIC / 'vendor' / f'{face}.woff2'), SCALE * size)
        if face == 'newsreader':
            font.set_variation_by_axes([300, 30])
        draw.text((x * SCALE, y * SCALE), text, color, font=font, anchor=anchor)

    label(60, 67, 'Grokagora', 'newsreader-italic', 36)
    label(252, 63, 'FIRST SIGNAL', 'mono', 18, BRASS)
    label(1140, 63, 'THE AZORES   /   744 HOURS', 'mono', 18, BRASS, 'rs')
    for y in (95, 534):
        draw.line((60 * SCALE, y * SCALE, 1140 * SCALE, y * SCALE), EDGE, SCALE)

    label(58, 205, 'A month at sea,', 'newsreader', 77)
    label(58, 286, 'one bit at a time', 'newsreader-italic', 74, SEA)
    label(58, 399, f"{result['bits'] / result['full']:.1%}", 'newsreader', 93)
    label(60, 441, 'as many marked fin whale pulses', 'dm-sans', 27)
    label(60, 478, 'as the best full-signal method we tested', 'dm-sans', 24, SEA)

    for i, row in enumerate(rows):
        gold = 16 <= i <= 20
        color = '#b2712a' if gold else '#618c83' if i < 16 else '#225d55'
        points = [((615 + 5.5*j)*SCALE, (171 + 10.7*i - .005*n)*SCALE) for j, n in enumerate(row)]
        draw.line(points, color, width=6 if gold else 4, joint='curve')

    label(60, 592, '10% of clips reviewed   ·   Score the month on your device   ·   4.41 MB', 'dm-sans', 24)
    label(1140, 591, 'grokagora.com', 'mono', 20, BRASS, 'rs')
    image.resize((1200, 630), Image.Resampling.LANCZOS).save(STUDY / 'month.png')


if __name__ == '__main__':
    month = traces()
    render(month, update_page(month))
