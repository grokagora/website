# /// script
# requires-python = ">=3.12"
# dependencies = ["Pillow==13.0.0", "fonttools==4.69.1", "brotli==1.2.1", "resvg-py==0.5.0"]
# ///
"""From the site root, run `uv run tools/film/rehearsal.py` with FFmpeg on PATH."""

import json
import math
import subprocess
from bisect import bisect_right
from functools import cache
from io import BytesIO
from pathlib import Path

from fontTools.ttLib import TTFont
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont, ImageOps
from resvg_py import svg_to_bytes

PUBLIC = Path("public")
OUT = PUBLIC / "results"
FPS = 30
DURATION = 12
INK = "#103f3d"
TEAL = "#3f685e"
PAPER = "#fff8eb"
BRASS = "#895429"
SIDES = ("baseline", "adapted")
CENTERS = (475, 1445)


def load_run():
    tour = (PUBLIC / "tour/index.html").read_text()
    runs, _ = json.JSONDecoder().raw_decode(tour.split("const cases=", 1)[1])
    run = next(r for r in runs if r["seed"] == 107 and r["wall_cm"] == 19.5)
    result = json.loads((OUT / "rehearsal.json").read_text())["result"]
    for side in SIDES:
        trace = run[side]
        samples = trace["frames"]
        if [s["tick"] for s in samples] != list(range(1, 101)):
            raise ValueError(f"Incomplete {side} track")
        last = samples[-1]
        error = round(math.dist(last["block"], last["target"]) * 100, 3)
        if error != trace["final_error_cm"] or any(
            trace[k] != v for k, v in result[side].items()
        ):
            raise ValueError(f"The {side} track disagrees with rehearsal.json")
    return run


REHEARSAL = load_run()


@cache
def font_data(name):
    tt = TTFont(PUBLIC / "vendor" / (name + ".woff2"))
    tt.flavor = None
    data = BytesIO()
    tt.save(data)
    return data.getvalue()


@cache
def font(name, size, weight=400):
    face = ImageFont.truetype(BytesIO(font_data(name)), size)
    if name.startswith("newsreader"):
        face.set_variation_by_axes([weight, 56])
    elif name == "dm-sans":
        face.set_variation_by_axes([22, weight])
    return face


def label(draw, x, y, words, face, color=INK, anchor="mm"):
    draw.text((x, y), words, font=face, anchor=anchor, fill=color)


def raster(body, w=900, h=564):
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="{w}" height="{h}">{body}</svg>'
    return Image.open(
        BytesIO(svg_to_bytes(svg_string=svg, skip_system_fonts=True))
    ).convert("RGBA")


def gradient(name, colors, direction='x2="0" y2="1"'):
    stops = "".join(
        f'<stop offset="{i / (len(colors) - 1):.3f}" stop-color="#{c}"/>'
        for i, c in enumerate(colors)
    )
    return f'<linearGradient id="{name}" {direction}>{stops}</linearGradient>'


def sample(samples, tick):
    i = int(tick) - 1
    prev, a, b, after = [
        samples[max(0, min(i + j, len(samples) - 1))] for j in (-1, 0, 1, 2)
    ]
    u = tick - int(tick)

    # Monotone tangents preserve the recorded stops without overshoot.
    def slope(a, b):
        return 2 * a * b / (a + b) if a * b > 0 else 0

    def curve(p, q, r, s):
        left = slope(q - p, r - q)
        right = slope(r - q, s - r)
        return (
            q
            + (r - q) * u * u * (3 - 2 * u)
            + u * (1 - u) * ((1 - u) * left - u * right)
        )

    data = {
        k: [curve(*coords) for coords in zip(prev[k], a[k], b[k], after[k])]
        for k in ("block", "grip")
    }
    data["opening"] = curve(
        prev["opening"], a["opening"], b["opening"], after["opening"]
    )
    data["quat"] = [p + u * (q - p) for p, q in zip(a["quat"], b["quat"])]
    return data


def roll(q):
    w, x, y, z = q
    return math.degrees(math.atan2(2 * (y * z + w * x), 1 - 2 * (x * x + z * z)))


ASSETS = PUBLIC / "assets"
PANEL = (950, 660)
ATLAS = Image.open(ASSETS / "replay.webp").convert("RGBA")
UPPER = ImageOps.mirror(ATLAS.crop((576, 1280, 732, 1560)))
FOREARM = ImageOps.mirror(ATLAS.crop((732, 1280, 888, 1600)))
# Feather the overlapping marble at the shoulder and elbow.
join = raster(
    '<path d="M0 0H156V215H100V240C100 274 49 274 49 240V215H0Z" fill="#fff"/>',
    156,
    280,
)
UPPER.putalpha(ImageChops.multiply(UPPER.getchannel("A"), join.getchannel("A")))
for part, start, end in [(UPPER, 56, 94), (FOREARM, 69, 105)]:
    opacity = Image.new("L", (1, part.height))
    opacity.putdata(
        [
            round(255 * min(1, max(0, (y - start) / (end - start))))
            for y in range(part.height)
        ]
    )
    part.putalpha(ImageChops.multiply(part.getchannel("A"), opacity.resize(part.size)))
HAND = ImageOps.mirror(ATLAS.crop((888, 1280, 1152, 1540)))
THUMB = HAND.copy()
ImageDraw.Draw(THUMB).polygon(
    [(0, 0), (0, 175), (91, 175), (129, 210), (129, 260), (264, 260), (264, 0)], fill=0
)
ImageDraw.Draw(HAND).polygon(
    [(0, 190), (93, 190), (129, 217), (129, 260), (0, 260)], fill=0
)


FINGERS = HAND.copy()
ImageDraw.Draw(FINGERS).polygon(
    [
        (0, 0),
        (264, 0),
        (264, 170),
        (155, 165),
        (140, 162),
        (127, 167),
        (112, 188),
        (0, 195),
    ],
    fill=0,
)
ImageDraw.Draw(HAND).polygon(
    [
        (112, 190),
        (123, 186),
        (138, 178),
        (149, 160),
        (264, 160),
        (264, 260),
        (112, 260),
    ],
    fill=0,
)


def terrace():
    bay = Image.open(ASSETS / "transfer-wide.webp").convert("RGB")
    clean = ATLAS.crop((576, 768, 1152, 1280))
    bay.paste(clean, (540, 140), clean)
    return ImageOps.mirror(bay).crop((351, 34, 1281, 680))


def partition(garden):
    # A fluted marble partition. Its top edge is level with the measured wall.
    flutes = "".join(
        f'<path d="M{i} 13v75" stroke="#925628" stroke-width="4" opacity=".24"/>'
        f'<path d="M{i + 2} 13v75" stroke="#fff2c2" stroke-width="1.6" opacity=".65"/>'
        for i in range(6, 82, 9)
    )
    relief = raster(
        "<defs>"
        + gradient("shaded", ["e1b976", "eac18a", "e9c997", "bd8c57"])
        + gradient("face", ["f6d790", "fff2ce", "f7ce91", "deb479"])
        + gradient("lip", ["ffeab1", "bb7c36", "f6d383"])
        + "</defs>"
        + f"""
        <g transform="translate(7 58)" stroke="#bc8853" stroke-width=".7" stroke-linejoin="round">
        <path d="M0 0H22V105H0Z" fill="url(#face)"/>
        <g transform="translate(22 0) skewY(-12)">
          <path d="M0 0H86V105H0Z" fill="url(#shaded)"/>
          {flutes}
          <path d="M0 6H86V10H0ZM0 93H86V96H0Z" fill="url(#lip)"/>
          <path d="M0 2H86M0 89H86M0 97H86" stroke="#ffe0a6" stroke-width="2"/>
        </g>
        <path d="M4 13H18V89H4Z" fill="none" stroke="#d7a364"/>
        <path d="M11 21V83 M11 34Q4 30 7 26Q12 26 11 34M11 42Q17 40 15 35Q11 37 11 42 M11 51Q6 48 7 44Q11 44 11 51 M11 61Q17 58 15 53Q11 54 11 61M11 69Q6 65 7 61Q11 63 11 69" fill="#d2a368"/>
        <path d="M0 6H22V10H0Z M0 93H22V96H0Z" fill="url(#lip)"/>
        <path d="M-1 0L85 -18H109L22 0Z" fill="#fff3d4" stroke="#f8ce90"/>
        <path d="M0 0H22L108 -18 M0 90H22L108 72 M0 97H22L108 79" stroke="#fff5c3" stroke-width="1.8" fill="none"/>
        </g>""",
        124,
        170,
    )

    marble = (
        garden.crop((523, 478, 693, 602))
        .transpose(Image.Transpose.ROTATE_90)
        .convert("RGBA")
    )
    surface = Image.blend(relief, marble, 0.18)
    surface.putalpha(relief.getchannel("A"))
    return surface


GARDEN = terrace()
WALL = partition(GARDEN).resize((67, 144), Image.Resampling.LANCZOS)
WALL_POS = (696, 391)
shade = raster(
    '<path d="M5 24L51 9L61 9L89 16L35 28L4 25Z" fill="#6d471f" fill-opacity=".29"/>',
    104,
    57,
)
GARDEN.paste(shade, (696, 506), shade.filter(ImageFilter.GaussianBlur(2.4)))


def project(point):
    x, y, z = point
    source = REHEARSAL["adapted"]["frames"][0]
    start, target = source["block"], source["target"]
    u = (y - start[1]) / (target[1] - start[1])
    depth = x - start[0] - u * (target[0] - start[0])
    return 613 + u * 190 - depth * 162, 497 + u * 31 + depth * 128 - (z - 0.4) * 461


def pivot(image, part, center, origin, angle, scale=1, length=1):
    """Project a rigid joint around its pin, allowing for foreshortening."""
    c, s = math.cos(angle), math.sin(angle)
    x, y = center
    a, b = origin
    corners = [
        (
            x + (u - a) * c * scale - (v - b) * s * length,
            y + (u - a) * s * scale + (v - b) * c * length,
        )
        for u in (0, part.width)
        for v in (0, part.height)
    ]
    xs, ys = zip(*corners)
    left, top = math.floor(min(xs)), math.floor(min(ys))
    width, height = math.ceil(max(xs)) - left, math.ceil(max(ys)) - top
    transform = (
        c / scale,
        s / scale,
        a + ((left - x) * c + (top - y) * s) / scale,
        -s / length,
        c / length,
        b + ((top - y) * c - (left - x) * s) / length,
    )
    patch = part.transform(
        (width, height), Image.Transform.AFFINE, transform, Image.Resampling.BICUBIC
    )
    image.paste(patch, (left, top), patch)


# The phone hero contains the largest version of the original painted fittings.
HERO = Image.open(ASSETS / "mobile.webp").convert("RGB")


def fitting(box, contour):
    x, y = box[:2]
    part = HERO.crop(box)
    shape = raster(
        f'<path d="{contour}" transform="translate({-x} {-y})" fill="white"/>',
        *part.size,
    )
    part.putalpha(shape.getchannel("A").filter(ImageFilter.GaussianBlur(0.52)))
    return ImageOps.mirror(part)


EAR = fitting(
    (1022, 200, 1068, 244), "M1024 221A21 20 0 1 1 1066 223A21 20 0 1 1 1024 221"
)
NECK = fitting(
    (1028, 292, 1116, 356),
    "M1031 326Q1048 301 1097 295L1098 299Q1104 299 1101 303L1103 307Q1107 306 1106 311L1108 314Q1113 314 1111 318L1114 323Q1073 350 1050 354L1048 349Q1041 350 1044 345L1041 341Q1037 341 1039 337L1036 333Q1032 333 1034 328Z",
)
SHOULDER = fitting(
    (1154, 350, 1206, 400),
    "M1156 370C1158 345 1194 348 1203 373C1212 404 1157 405 1156 370Z",
)
ELBOW = fitting(
    (1178, 505, 1242, 566),
    "M1180 518Q1184 507 1212 511L1219 519C1233 524 1240 534 1239 543C1237 561 1211 566 1205 548Q1201 535 1192 531L1181 526Z",
)
INNER_SHOULDER = fitting(
    (944, 382, 1000, 442),
    "M948 392Q951 383 972 388Q996 395 997 425L995 436L978 440Q994 406 964 394Z",
)
HINGE = fitting(
    (873, 408, 915, 460), "M876 411C915 403 922 456 894 459L882 458Q897 432 876 418Z"
)
WRIST = fitting(
    (1035, 573, 1072, 614),
    "M1038 581Q1054 571 1060 578Q1073 590 1066 607L1046 613Q1055 593 1038 581Z",
)


def seams(surface, path, width=1.1):
    relief = raster(
        f"""
        <g fill="none" stroke-linecap="round" stroke-width="{width}">
          <path d="{path}" stroke="#fff4cc" stroke-opacity=".86" transform="translate(-.6 1.15)"/>
          <path d="{path}" stroke="#714516" stroke-opacity=".58"/>
        </g>""",
        *surface.size,
    )
    if surface.mode == "RGBA":
        relief.putalpha(
            ImageChops.multiply(relief.getchannel("A"), surface.getchannel("A"))
        )
    surface.paste(relief, (0, 0), relief)


# Keep the engraving on the individual segments as the fingers close.
seams(FOREARM, "M41 194Q76 176 106 192 M45 196Q76 180 104 196", 1.3)
seams(
    HAND, "M85 183Q79 156 112 144M103 182Q97 159 120 148 M117 167Q120 156 131 154", 1.2
)
seams(
    FINGERS,
    "M132 190Q135 182 148 183 M136 213Q146 206 155 211 M137 216Q146 209 155 214 M151 181Q154 174 159 176 M154 207L165 204",
    1.5,
)
seams(
    THUMB, "M88 215Q93 208 101 207 M90 218Q95 211 103 210 M105 230Q112 225 116 227", 1.5
)


def neck_rings():
    # Project the ribs around the cylinder of the tilted neck.
    rings = NECK.rotate(22, Image.Resampling.BICUBIC, expand=True)
    radius, drop = 40, 42
    w, h = rings.width, rings.height + drop

    def offset(x):
        u = (x - w / 2) / radius
        return -drop * math.sqrt(max(0, 1 - u * u))

    strips = []
    for x in range(w):
        a, b = offset(x), offset(x + 1)
        quad = (x, a, x, a + h, x + 1, b + h, x + 1, b)
        strips.append(((x, 0, x + 1, h), quad))
    return rings.transform(
        (w, h), Image.Transform.MESH, strips, Image.Resampling.BICUBIC
    )


def resting_joints():
    seams(
        GARDEN,
        "M276 352Q296 329 328 333 M268 274Q281 294 290 338 M286 341L293 338L295 342 "
        "M260 275Q247 276 244 289 M295 344L311 378 "
        "M368 455Q372 430 394 425 M335 407Q348 411 380 436",
        0.87,
    )
    seams(
        GARDEN,
        "M477 507Q470 494 486 499 M488 499Q484 488 497 492 M498 491Q497 483 507 486 "
        "M492 509Q492 501 498 500 M495 510Q495 503 501 502 "
        "M507 505Q507 498 511 496 M510 506Q510 500 514 497 "
        "M519 497Q518 491 523 489 M522 499Q521 494 526 491 "
        "M500 484Q499 480 503 480 M534 495L537 492",
        1.05,
    )
    pivot(GARDEN, EAR, (412.5, 140.5), (23, 22), 0, 0.87, 0.87)
    pivot(GARDEN, neck_rings(), (375, 211), (53, 71), math.radians(40), 0.89, 0.70)
    pivot(GARDEN, SHOULDER, (263, 255), (26, 25), -0.16, 0.95, 0.95)
    pivot(GARDEN, ELBOW, (318, 398), (22, 25), -0.65, 0.96, 0.96)
    pivot(GARDEN, WRIST, (442, 489), (18, 23), 0.22, 0.92, 0.92)


resting_joints()


def limb(image, part, start, end):
    dx, dy = end[0] - start[0], end[1] - start[1]
    angle = math.atan2(-dx, dy)
    if part is UPPER:
        pivot(image, part, start, (75, 93), angle, 0.89, math.hypot(dx, dy) / 154)
    else:
        pivot(image, part, start, (78, 83), angle, 0.66, math.hypot(dx, dy) / 211)


def clamp(x):
    return min(1, max(0, x))


def solve_elbow(shoulder, wrist, depth):
    # The elbow moves on the circle where two fixed-length bones can meet.
    dx, dy = wrist[0] - shoulder[0], wrist[1] - shoulder[1]
    d = math.hypot(dx, dy, depth)
    a, b = 184, 187
    along = (a * a - b * b + d * d) / (2 * d)
    radius = math.sqrt(a * a - along * along)
    ux, uy, uz = dx / d, dy / d, depth / d
    pole = (-0.26, 1, -0.29)
    dot = sum(v * p for v, p in zip((ux, uy, uz), pole))
    px, py, pz = (p - dot * u for p, u in zip(pole, (ux, uy, uz)))
    scale = radius / math.hypot(px, py, pz)
    return shoulder[0] + along * ux + scale * px, shoulder[1] + along * uy + scale * py


def arm(image, pose):
    gx, gy = project(pose["grip"])
    bx, by = project(pose["block"])
    spread = clamp((pose["opening"] - 0.05) / 0.052)
    x = gx + (bx - gx) * 0.9 * clamp(1 - abs(gy - by) / 18)
    y = gy - 1
    reach = clamp((x - 613) / 190)
    height = clamp((497 + reach * 31 - gy - 12) / 100)
    angle = -0.035 + 0.38 * reach - 0.32 * height
    release = reach * spread * clamp((by - gy - 2) / 42)
    y -= 15 * release
    angle -= 0.09 * release
    scale = 0.655
    c, s = math.cos(angle) * scale, math.sin(angle) * scale
    wrist = x - 84 * c + 81 * s, y - 84 * s - 81 * c
    shoulder = (453 + 4 * reach, 267 + 2 * reach)
    elbow = solve_elbow(shoulder, wrist, -246 + 220 * reach)
    grip = x, y
    limb(image, UPPER, shoulder, elbow)
    limb(image, FOREARM, elbow, wrist)
    upper = math.atan2(elbow[1] - shoulder[1], elbow[0] - shoulder[0])
    tilt = math.atan2(wrist[1] - elbow[1], wrist[0] - elbow[0])
    socket = shoulder[0] + 30 * math.cos(upper), shoulder[1] + 30 * math.sin(upper)
    pivot(image, INNER_SHOULDER, socket, (26, 30), upper - 0.29, 0.75, 0.90)
    pivot(image, HINGE, elbow, (22, 26), tilt - 0.29, 0.83, 0.83)
    # The hand passes behind the divider as the cube descends on the far side.
    across = x > WALL_POS[0] + WALL.width + 10
    if not across:
        image.paste(WALL, WALL_POS, WALL)

    def digit(part, u, v, rotation):
        point = (
            grip[0] + (u - 132) * c - (v - 239) * s,
            grip[1] + (u - 132) * s + (v - 239) * c,
        )
        pivot(image, part, point, (u, v), angle + rotation, scale, scale)

    digit(FINGERS, 140, 177, -0.15 * spread - 0.17 * release)
    pivot(image, HAND, grip, (132, 239), angle, scale, scale)
    cube(image, pose)
    digit(THUMB, 83, 180, 0.06 + 0.21 * spread - 0.26 * release)
    cuff = wrist[0] - 6 * math.cos(tilt), wrist[1] - 6 * math.sin(tilt)
    pivot(image, WRIST, cuff, (18, 23), tilt - 0.38, 0.69, 0.81)
    if across:
        image.paste(WALL, WALL_POS, WALL)


def cube(image, pose):
    # Rotate all eight vertices using the measured cube quaternion.
    w, i, j, k = pose["quat"]
    x, y, z = pose["block"]

    def vertex(a, b, c):
        u, v, t = j * c - k * b, k * a - i * c, i * b - j * a
        return project(
            (
                x + 0.025 * (a + 2 * (w * u + j * t - k * v)),
                y + 0.025 * (b + 2 * (w * v + k * u - i * t)),
                z + 0.025 * (c + 2 * (w * t + i * v - j * u)),
            )
        )

    points = [
        vertex(*p)
        for p in [
            (1, -1, 1),
            (1, 1, 1),
            (-1, 1, 1),
            (-1, -1, 1),
            (1, -1, -1),
            (1, 1, -1),
            (-1, 1, -1),
        ]
    ]
    x0, y0 = project(pose["block"])
    left, top = round(x0) - 36, round(y0) - 36
    points = [(x - left, y - top) for x, y in points]
    faces = [
        ([0, 1, 2, 3], "#ffe094"),
        ([1, 2, 6, 5], "#946129"),
        ([0, 1, 5, 4], "url(#gold)"),
    ]
    svg = "<defs>" + gradient("gold", ["ffe8a5", "edac50", "b9762d"]) + "</defs>"
    for indices, color in faces:
        corners = " ".join(f"{points[n][0]:.2f},{points[n][1]:.2f}" for n in indices)
        svg += f'<polygon points="{corners}" fill="{color}" stroke="#825024" stroke-width="1" stroke-linejoin="round"/>'
    a, b = points[0]
    svg += f"""<g transform="translate({a} {b}) rotate({9 - roll(pose["quat"])}) scale(.80)">
        <path d="M1 1H27V26H1Z" stroke="#ffe59a" stroke-width=".8" fill="none"/>
        <path d="M3 3H25V24H3Z" stroke="#975124" stroke-width=".55" fill="none"/>
        <path d="M7 20Q7 7 21 6Q21 19 7 20ZM7 20L19 8" fill="#ffe18b" stroke="#9e6124" stroke-width=".9"/>
    </g>"""
    patch = raster(svg, 72, 72)
    image.paste(patch, (left, top), patch)


def stage(side, tick, zoom):
    pose = sample(REHEARSAL[side]["frames"], tick)
    image = GARDEN.copy()
    x, floor = project((*pose["block"][:2], 0.40))
    rise = max(0, pose["block"][2] - 0.425)
    shadow = Image.new("RGBA", (90, 32))
    pen = ImageDraw.Draw(shadow)
    for n in range(18):
        w = 34 - n
        h = 12 - n / 2
        pen.ellipse(
            (45 - w, 16 - h, 45 + w, 16 + h),
            fill=(80, 42, 12, round(7 * n / (1 + 19 * rise))),
        )
    image.paste(shadow, (round(x) - 45, round(floor) - 16), shadow)
    arm(image, pose)
    width = 927 - zoom * 116
    height = width * PANEL[1] / PANEL[0]
    x = 465 + 47 * zoom
    y = 323 + 14 * zoom
    return image.resize(
        PANEL,
        Image.Resampling.LANCZOS,
        box=(x - width / 2, y - height / 2, x + width / 2, y + height / 2),
    )


def backdrop():
    image = Image.new("RGB", (1920, 1080), PAPER)
    tile = Image.open(ASSETS / "paper.webp")
    for x in range(0, image.width, tile.width):
        for y in range(0, image.height, tile.height):
            image.paste(tile, (x, y))
    draw = ImageDraw.Draw(image)
    logo = Image.open(
        BytesIO(
            svg_to_bytes(
                svg_path=str(PUBLIC / "logo.svg"), width=279, skip_system_fonts=True
            )
        )
    ).convert("RGBA")
    image.paste(logo, (38, 37), logo)
    label(draw, 1882, 67, "grokagora.com", font("dm-sans", 33, 400), anchor="rm")
    regular, italic = font("newsreader", 82, 300), font("newsreader-italic", 82, 400)
    first, last = "What does ", "5 cm change?"
    x = (1920 - regular.getlength(first) - italic.getlength(last)) / 2
    label(draw, x, 96, first, regular, anchor="ls")
    label(draw, x + regular.getlength(first), 96, last, italic, TEAL, anchor="ls")
    draw.line((960, 137, 960, 1045), fill="#a88a5b", width=1)
    for cx, side, title in zip(CENTERS, SIDES, ("Direct replay", "After practice")):
        lift = f"{REHEARSAL[side]['carry_cm']:.0f} cm lift"
        heading, number = (
            font("newsreader", 60, 300),
            font("newsreader-italic", 60, 400),
        )
        start = cx - (heading.getlength(title) + number.getlength(lift) + 72) / 2
        label(draw, start, 877, title, heading, anchor="ls")
        mid = start + heading.getlength(title) + 36
        draw.polygon(
            ((mid - 5, 856), (mid, 849), (mid + 5, 856), (mid, 863)), fill=BRASS
        )
        label(draw, mid + 36, 877, lift, number, TEAL, anchor="ls")
    return image


# Ease each gesture in recording order. Leave time to close and relax the grip.
KEYS = [
    (0, 1),
    (0.83, 5.6),
    (0.98, 14),
    (1.81, 18.55),
    (1.91, 24),
    (2.32, 26),
    (2.5, 30),
    (3.77, 38),
    (3.95, 46),
    (6.22, 60),
    (6.36, 69),
    (7.54, 77),
    (7.65, 83),
    (8.02, 84),
    (8.11, 90),
    (8.96, 94),
    (9, 100),
]


def tick_at(t):
    i = bisect_right(KEYS, (t, 101))
    if i == len(KEYS):
        return 100
    t0, a = KEYS[i - 1]
    t1, b = KEYS[i]
    u = (t - t0) / (t1 - t0)
    return a + (b - a) * u * u * (3 - 2 * u)


def frame(base, t, results=False):
    tick = tick_at(t)
    image = base.copy()
    draw = ImageDraw.Draw(image)
    progress = min(1, max(0, (t - 0.7) / 3.9))
    zoom = 0.28 if results else progress**2 * (3 - 2 * progress)
    for cx, side, accent in zip(CENTERS, SIDES, [BRASS, TEAL]):
        image.paste(stage(side, tick, zoom), (cx - PANEL[0] // 2, 135))
        if t >= 9 or results:
            value = f"{REHEARSAL[side]['final_error_cm']:.3f} cm"
            label(draw, cx, 961, value, font("newsreader", 82, 400), accent)
            label(
                draw, cx, 1031, "Final distance from target", font("dm-sans", 35, 300)
            )
        else:
            if tick < 53:
                text = (
                    "Original lift height"
                    if side == "baseline"
                    else "Selected after eight trials"
                )
            else:
                text = (
                    "Contact with the divider"
                    if side == "baseline"
                    else "Clear of the divider"
                )
            label(draw, cx, 952, text, font("dm-sans", 42, 400), accent)
            label(
                draw,
                cx,
                1026,
                f"{REHEARSAL['wall_cm']} CM DIVIDER",
                font("mono", 28, 500),
                TEAL,
            )
    return image


VTT = f"""WEBVTT

00:00:00.000 --> 00:00:02.000 line:0
Grokagora · Illustrated MuJoCo replay, seed 107.

00:00:02.000 --> 00:00:05.100 line:0
Left, a 19 cm lift. Right, the 24 cm lift selected after practice.

00:00:05.100 --> 00:00:09.000 line:0
The original lift hits the 19.5 cm divider. The higher lift clears it.

00:00:09.000 --> 00:00:12.000 line:0
Distance from target, left {REHEARSAL["baseline"]["final_error_cm"]:.3f} cm and right {REHEARSAL["adapted"]["final_error_cm"]:.3f} cm.
"""


def render():
    base = backdrop()
    cmd = [
        "ffmpeg",
        "-v",
        "error",
        "-y",
        "-f",
        "rawvideo",
        "-pix_fmt",
        "rgb24",
        "-s",
        "1920x1080",
        "-framerate",
        str(FPS),
        "-i",
        "-",
        "-an",
        "-c:v",
        "libx264",
        "-preset",
        "fast",
        "-crf",
        "16",
        "-pix_fmt",
        "yuv420p",
        "-movflags",
        "+faststart",
        str(OUT / "rehearsal.mp4"),
        "-an",
        "-vf",
        "scale=1280:720:flags=lanczos",
        "-c:v",
        "libvpx-vp9",
        "-row-mt",
        "1",
        "-cpu-used",
        "3",
        "-crf",
        "24",
        "-b:v",
        "0",
        "-pix_fmt",
        "yuv420p",
        str(OUT / "rehearsal.webm"),
    ]
    with subprocess.Popen(cmd, stdin=subprocess.PIPE) as encoder:
        for i in range(DURATION * FPS):
            encoder.stdin.write(frame(base, i / FPS).tobytes())
        encoder.stdin.close()
        if encoder.wait():
            raise subprocess.CalledProcessError(encoder.returncode, cmd)
    frame(base, 5.85, True).save(OUT / "rehearsal-poster.webp", quality=84, method=6)
    (OUT / "rehearsal.vtt").write_text(VTT)


if __name__ == "__main__":
    render()
