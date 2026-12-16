"""Render the study's social preview from its published Azores counts with Pillow."""

import json
import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

PUBLIC = Path(__file__).resolve().parents[1] / 'public'
STUDY = PUBLIC / 'research' / 'backwards'
INK = '#103f3d'
SEA = '#35645c'
BRASS = '#936125'
PAPER = '#fff8eb'
EDGE = '#b3c2b9'
SCALE = 3


def label(x, y, text, face, size, color=INK, anchor='ls'):
    font = ImageFont.truetype(str(PUBLIC / 'vendor' / f'{face}.woff2'), SCALE * size)
    if face == 'newsreader':
        font.set_variation_by_axes([300, 30])
    draw.text((x * SCALE, y * SCALE), text, color, font=font, anchor=anchor)


def stripe(x, y, width, height, style):
    x, y, width, height = (round(value * SCALE) for value in (x, y, width, height))
    color, stripe_color = {
        'both': (INK, None),
        'lost': ('#f4d2a0', '#ab6e34'),
        'gained': ('#bce1cf', '#328678'),
    }[style]
    draw.rectangle((x, y, x + width - 1, y + height - 1), color)
    if not stripe_color:
        return
    for start in range(-height, width, 7 * SCALE):
        a, b = max(0, -start), min(height, width - start)
        top, bottom = (a, b) if style == 'gained' else (height - a, height - b)
        draw.line((x + start + a, y + top, x + start + b, y + bottom), stripe_color, 2 * SCALE)


def pulse():
    # The 30–15 Hz sweep with a Tukey taper, before the playback pitch shift.
    points = []
    for sample in range(1601):
        u = sample / 1600
        edge = min(u, 1 - u, .25)
        amplitude = .5 - .5 * math.cos(4 * math.pi * edge)
        phase = 2 * math.pi * 2.25 * (30 * u - 7.5 * u * u)
        points.append(((816 + 322 * u) * SCALE, (169 + 37 * amplitude * math.cos(phase)) * SCALE))
    draw.line(points, SEA, SCALE + 1)


def render(row):
    shared, lost, gained = (row[key] for key in ('both', 'forward_only', 'method_only'))
    forward, reverse = shared + lost, shared + gained
    label(60, 67, 'Grokagora', 'newsreader-italic', 36)
    label(252, 63, 'FIRST SIGNAL', 'mono', 18, BRASS)
    label(1140, 63, 'THE AZORES   /   168 HOURS', 'mono', 18, BRASS, 'rs')
    for y in (95, 534):
        draw.line((60 * SCALE, y * SCALE, 1140 * SCALE, y * SCALE), EDGE, SCALE)
    label(58, 205, 'Whale calls', 'newsreader', 82)
    label(451, 205, 'in reverse', 'newsreader-italic', 82, SEA)
    pulse()
    label(58, 333, f'{reverse / forward:.1%}', 'newsreader', 89)
    label(62, 370, 'as many marks', 'dm-sans', 26, SEA)
    label(58, 463, f'{shared / forward:.1%}', 'newsreader', 89)
    label(62, 500, 'of the original matches', 'dm-sans', 26, SEA)
    unit = 680 / forward
    for name, count, style, y in (('Forward', forward, 'lost', 282), ('Reversed', reverse, 'gained', 381)):
        label(460, y, name, 'dm-sans', 26)
        label(1140, y, f'{count:,}', 'mono', 26, INK, 'rs')
        stripe(460, y + 18, shared * unit, 38, 'both')
        stripe(460 + shared * unit, y + 18, (count - shared) * unit, 38, style)
    for x, name, value in ((460, 'both', shared), (717, 'lost', lost), (939, 'gained', gained)):
        stripe(x, 476, 20, 20, name)
        label(x + 32, 494, f'{value:,} {name}', 'dm-sans', 24)
    label(60, 591, f'Top 10% of clips   ·   {row["annotations"]:,} marked fin whale pulses', 'dm-sans', 24)
    label(1140, 591, 'grokagora.com', 'mono', 20, BRASS, 'rs')


if __name__ == '__main__':
    data = (STUDY / 'index.html').read_text().split('<script id="pair-data" type="application/json">')[1]
    image = Image.new('RGB', (1200 * SCALE, 630 * SCALE), PAPER)
    draw = ImageDraw.Draw(image)
    render(json.loads(data.split('</script>', 1)[0])['azores']['10'])
    image.resize((1200, 630), Image.Resampling.LANCZOS).save(STUDY / 'comparison.png')
