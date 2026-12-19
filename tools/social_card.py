"""Render the page title and its illustration or study figure as a social preview."""

from functools import lru_cache
from hashlib import sha256
from io import BytesIO
from pathlib import Path
import re

from PIL import Image, ImageDraw, ImageFont, ImageOps

PUBLIC = Path(__file__).resolve().parents[1] / 'public'
INK = '#103f3d'
SEA = '#3f685e'
BRASS = '#965730'
PAPER = '#fff8eb'
SIZE = (1200, 630)
SCALE = 2

# Keep the published figures, including their labels, separate from the old headlines.
FIGURES = {
    '/research/apollo/': ('cover.png', (590, 110, 1082, 580), 'Lunar seismology',
                          'Five Apollo sites marked on the Moon.'),
    '/research/apollo/calendar/': ('cover.png', (620, 135, 1140, 552), 'Lunar seismology',
                                   'A grid compares the order of pairs of moonquake recordings.'),
    '/research/apollo/dawn/': ('cover.png', (605, 188, 1140, 517), 'Lunar seismology',
                               'Sunlight reaches a ridge above the Apollo 15 station.'),
    '/research/apollo/pairs/': ('cover.png', (600, 165, 1120, 520), 'Lunar seismology',
                                'Two Apollo stations record the same eclipse.'),
    '/research/apollo/shadow/': ('cover.png', (584, 110, 1150, 580), 'Lunar seismology',
                                 'Three Apollo stations marked on a Moon in partial shadow.'),
    '/research/squares/': ('cover.png', (590, 238, 1138, 455), 'Mathematics',
                           'A rectangle tiled with squares of three sizes.'),
    '/research/one-bit/': ('month.png', (604, 138, 1148, 493), 'Bioacoustics',
                           'A month of underwater recordings shown as daily traces.'),
    '/research/backwards/': ('comparison.png', (440, 248, 1152, 511), 'Bioacoustics',
                             'Bar charts compare fin whale detections before and after reversing the sound.'),
}

SCENES = {
    '/': ('terrain', 'A marble figure overlooks a mountain valley.'),
    '/research/': ('correspondence', 'A marble scholar gestures across a bridge.'),
    '/research/clock/': ('harbor', 'A coastal town and harbor beneath distant hills.'),
    '/results/': ('transfer', 'A marble figure reaches over a stone wall.'),
    '/results/replicate/': ('lift', 'A seated marble figure reaches over a barrier.'),
    '/tour/': ('detour-right', 'An articulated marble figure reaches around a barrier.'),
    '/scout/': ('grove', 'A marble figure pours water from a jar.'),
    '/docs/': ('courtyard', 'A statue shelters beneath a stone portico.'),
    '/downloads/study.html': ('lift-wide', 'A seated marble figure demonstrates a lift.'),
    '/brand/': ('grokagora-profile', 'The teal Grokagora coin above a mountain range.'),
    '/brand/effects.html': ('crossing-mobile', 'A floating bridge and a marble figure above the clouds.'),
}


@lru_cache(maxsize=64)
def font(face, size):
    file = PUBLIC / 'vendor' / f'{face}.woff2'
    if face == 'wordmark':
        file = PUBLIC / 'brand/files/GrokagoraDisplay-Italic.ttf'
    result = ImageFont.truetype(str(file), size * SCALE, layout_engine=ImageFont.Layout.BASIC)
    if face.startswith('newsreader'):
        result.set_variation_by_axes([360 if face.endswith('italic') else 320, 36])
    return result


def wrap(text, face, width, split_words=False):
    lines = []
    line = ''
    for word in text.split():
        if line and face.getlength(f'{line} {word}') > width * SCALE:
            lines.append(line)
            line = ''
        if split_words and face.getlength(word) > width * SCALE:
            for char in word:
                if face.getlength(line + char) > width * SCALE:
                    lines.append(line)
                    line = ''
                line += char
            continue
        line = f'{line} {word}'.strip()
    if line:
        lines.append(line)
    return lines


def headline(title, width, height):
    # Balance the headline at each size before giving up a line of type.
    for size in range(94, 15, -2):
        face = font('newsreader', size)
        lines = wrap(title, face, width, split_words=size <= 32)
        if len(lines) * size > height:
            continue
        if any(face.getlength(line) > width * SCALE for line in lines):
            continue
        for i in reversed(range(1, len(lines))):
            while ' ' in lines[i - 1]:
                head, end = lines[i - 1].rsplit(' ', 1)
                tail = end + ' ' + lines[i]
                if face.getlength(tail) >= face.getlength(lines[i - 1]):
                    break
                lines[i - 1:i + 1] = head, tail
        if size > 46 and any(re.search(r'\d$', a) and re.match(r'(seconds?|hours?|days?)\b', b)
                             for a, b in zip(lines, lines[1:])):
            continue
        if font('newsreader-italic', size).getlength(lines[-1]) <= width * SCALE:
            return lines, size
    raise ValueError(f'Cannot fit page title on a social card: {title!r}')


def landscape(path):
    if path in SCENES:
        scene, alt = SCENES[path]
    else:
        choices = ('/docs/', '/research/', '/research/clock/', '/scout/', '/brand/effects.html')
        index = int.from_bytes(sha256(path.encode()).digest()[:4], 'big') % len(choices)
        scene, alt = SCENES[choices[index]]
    image = Image.new('RGB', (SIZE[0] * SCALE, SIZE[1] * SCALE), PAPER)
    folder = PUBLIC / 'assets'
    if scene in ('lift', 'lift-wide', 'transfer', 'detour-right'):
        folder /= 'stills'
    with Image.open(folder / f'{scene}.webp') as art:
        width = min(image.width, round(image.height * art.width / art.height))
        if scene == 'lift-wide':
            plate = ImageOps.fit(art, (810 * SCALE, image.height), Image.Resampling.LANCZOS, centering=(0, .5))
        else:
            plate = ImageOps.fit(art, (width, image.height), Image.Resampling.LANCZOS, centering=(1, .5))
    # A paper vignette leaves the lower landscape visible below the lettering.
    mask = Image.new('L', (120, 63))
    offset = image.width - plate.width
    start = offset / (10 * SCALE)
    if scene == 'correspondence':
        start = 20  # The left figure is outside the visible composition.
    for y in range(mask.height):
        for x in range(mask.width):
            t = max(0, (x - 47) / 32) + max(0, (y - 43) / 18) ** 1.4
            t = max(0, min(1, t, (x - start) / 18 if start else 1))
            mask.putpixel((x, y), round(255 * t * t * (3 - 2 * t)))
    image.paste(plate, (offset, 0), mask.resize(image.size).crop((offset, 0, *image.size)))
    if scene == 'terrain':
        with Image.open(PUBLIC / 'assets/temple.webp') as temple:
            island = temple.resize((145 * SCALE, 105 * SCALE), Image.Resampling.LANCZOS)
            image.paste(island, (650 * SCALE, 57 * SCALE), island)
    return image, alt


def friction(draw, label):
    label(58, 194, 'Clean placements', 'newsreader', 77, INK, 'ls')
    label(637, 194, 'by friction model', 'newsreader-italic', 77, SEA, 'ls')
    label(60, 242, '0.40-second grasp    ·    Grip friction 0.5    ·    150 N per finger', 'dm-sans', 31)
    draw.line((600 * SCALE, 312 * SCALE, 600 * SCALE, 543 * SCALE), '#b3c2b9', SCALE)
    total = 192
    pyramidal, elliptic = 0, 192
    for x, name, clean, color in [(60, 'Pyramidal', pyramidal, BRASS), (646, 'Elliptic', elliptic, INK)]:
        label(x, 336, name, 'dm-sans', 37)
        label(x + 493, 341, f'{clean} / {total}', 'newsreader', 61, color, 'rm')
        radius = 6 * SCALE
        for i in range(total):
            cx = (x + 6 + 21 * (i % 24)) * SCALE
            cy = (396 + 20 * (i // 24)) * SCALE
            draw.circle((cx, cy), radius, fill=color if i < clean else None, outline=color, width=2 * SCALE)
    return ('Simulated clean placements with a 0.40-second grasp, grip friction 0.5 and a 150 N cap '
            f'per finger. Pyramidal friction gave {pyramidal} of {total} and elliptic friction gave '
            f'{elliptic} of {total}.')


def location(draw, label):
    label(58, 194, 'Apollo 15', 'newsreader', 79, INK, 'ls')
    label(406, 194, 'location error', 'newsreader-italic', 79, SEA, 'ls')
    label(60, 242, 'Eclipse timings with a one-minute clock correction', 'dm-sans', 31)
    # The corrected distances are independently checked in check_locations.mjs.
    all_five, omit_1974, omit_1975 = 77, 161, 23
    rows = [('All five eclipses', all_five, INK), ('Omit Nov 1974', omit_1974, BRASS), ('Omit Nov 1975', omit_1975, SEA)]
    for i, (name, km, color) in enumerate(rows):
        y = 336 + 89 * i
        end = 385 + km * 3.4
        label(60, y, name, 'dm-sans', 36)
        draw.line((385 * SCALE, y * SCALE, end * SCALE, y * SCALE), color, 6 * SCALE)
        draw.circle((end * SCALE, y * SCALE), 11 * SCALE, color)
        label(end + 32, y + 4, f'{km} km', 'newsreader', 55, color)
    return ('Apollo 15 location error with a one-minute clock correction. '
            f'All five eclipses gave {all_five} km. Omitting November 1974 gave {omit_1974} km. '
            f'Omitting November 1975 gave {omit_1975} km.')


COMPARISONS = {
    '/research/friction/': ('MuJoCo simulation', friction),
    '/research/apollo/locate/': ('Lunar seismology', location),
}


def render(path: str, title: str, description: str) -> tuple[bytes, str]:
    title = ' '.join(title.split())
    heading = re.sub(r'^Grokagora · | · Grokagora(?: Docs)?$', '', title) or title
    section, comparison = COMPARISONS.get(path, (None, None))
    if comparison or path in FIGURES:
        image = Image.new('RGB', (SIZE[0] * SCALE, SIZE[1] * SCALE), PAPER)
    else:
        image, alt = landscape(path)

    if path in FIGURES:
        file, crop, section, alt = FIGURES[path]
        with Image.open(PUBLIC / path.strip('/') / file) as source:
            chart = ImageOps.contain(source.crop(crop), (546 * SCALE, 464 * SCALE), Image.Resampling.LANCZOS)
        image.paste(chart, (876 * SCALE - chart.width // 2, 355 * SCALE - chart.height // 2))
        body = wrap(description, font('dm-sans', 24), 502, split_words=True)
        if len(body) > 6:
            body = []
        width, center, height = 506, 354, 424
    else:
        body = []
        width, center, height = 570, 294, 300

    draw = ImageDraw.Draw(image)

    def label(x, y, text, face, size, color=INK, anchor='lm'):
        draw.text((x * SCALE, y * SCALE), text, color, font=font(face, size), anchor=anchor)

    with Image.open(PUBLIC / 'brand/files/Grokagora-coin.png') as coin:
        coin = coin.resize((45 * SCALE, 45 * SCALE), Image.Resampling.LANCZOS)
        image.paste(coin, (58 * SCALE, 35 * SCALE), coin)
    label(110, 59, 'Grokagora', 'wordmark', 35)
    if section:
        label(1140, 59, section.upper(), 'mono', 18, SEA, 'rm')
        draw.line((60 * SCALE, 101 * SCALE, 1140 * SCALE, 101 * SCALE), '#b3c2b9', SCALE)
    else:
        draw.line((287 * SCALE, 42 * SCALE, 287 * SCALE, 72 * SCALE), '#bfaf93', SCALE)
        label(308, 58, 'grokagora.com', 'dm-sans', 22, SEA)

    if comparison:
        alt = comparison(draw, label)
    else:
        body_height = 33 * len(body) + 25 if body else 0
        lines, size = headline(heading, width, height - body_height)
        y = center - (len(lines) * size + body_height) // 2
        for i, line in enumerate(lines):
            italic = i > 0 and i == len(lines) - 1
            label(58, y + size * .77, line, 'newsreader-italic' if italic else 'newsreader',
                  size, SEA if italic else INK, 'ls')
            y += size
        y += 17
        for line in body:
            y += 33
            label(60, y, line, 'dm-sans', 24, INK, 'ls')

    jpeg = BytesIO()
    image.resize(SIZE, Image.Resampling.LANCZOS).save(jpeg, 'JPEG', quality=91, optimize=True)
    stop = '' if heading.endswith(('.', '?', '!')) else '.'
    return jpeg.getvalue(), f'Grokagora. {heading}{stop} {alt}'
