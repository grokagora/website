# /// script
# requires-python = ">=3.12"
# dependencies = ["Pillow==13.0.0", "fonttools==4.69.1", "brotli==1.2.1", "resvg-py==0.5.0"]
# ///
"""From the site root, run `uv run tools/film/rehearsal.py` with FFmpeg on PATH."""

import json
import math
import random
import subprocess
from bisect import bisect_right
from functools import cache
from io import BytesIO
from pathlib import Path

from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFont, ImageOps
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
CENTERS = (505, 1415)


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
        if error != trace["final_error_cm"] or any(trace[k] != v for k, v in result[side].items()):
            raise ValueError(f"The {side} track disagrees with rehearsal.json")
    return run


REHEARSAL = load_run()
COIN = (PUBLIC / "mark.svg").read_text().partition(">")[2].rpartition("</svg>")[0]


@cache
def font_data(name):
    tt = TTFont(PUBLIC / "vendor" / (name + ".woff2"))
    tt.flavor = None
    data = BytesIO()
    tt.save(data)
    return data.getvalue()


@cache
def font(name, size, weight=450):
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
    return Image.open(BytesIO(svg_to_bytes(svg_string=svg, skip_system_fonts=True))).convert("RGBA")


def gradient(name, colors, direction='x2="0" y2="1"'):
    stops = "".join(
        f'<stop offset="{i / (len(colors) - 1):.3f}" stop-color="#{c}"/>'
        for i, c in enumerate(colors)
    )
    return f'<linearGradient id="{name}" {direction}>{stops}</linearGradient>'


DEFS = (
    "<defs>"
    + "".join(
        [
            gradient("brass", ["fff1a7", "f8c575", "d6872f", "b96325"]),
            gradient("rim", ["ac722f", "ffdc93", "f9ebb9", "e5b668", "98602b"], 'x2="1" y2="0"'),
            gradient("stone", ["fff8e4", "e7d5b9", "d5b58c", "f2dbb8"]),
            gradient("claw", ["fff9ee", "f7ebd8", "baa27e"]),
            gradient("body", ["84ac97", "3e7167", "174741"]),
            gradient("rod", ["a28763", "fff0cf", "fffcf2", "e7cfaf", "b3905d"], 'x2="1" y2="0"'),
            gradient("wall", ["d6e0bf", "b0c7af", "739c8b"]),
            '<radialGradient id="shadow"><stop stop-color="#34514c" stop-opacity=".4"/><stop offset="1" stop-color="#34514c" stop-opacity="0"/></radialGradient>',
            (
                '<pattern id="key" width="38" height="22" patternUnits="userSpaceOnUse">'
                '<path d="M0 4H26V14H16V10H20M0 18H33V4H38" stroke="#926b3c" stroke-width="2" fill="none"/></pattern>'
            ),
        ]
    )
    + "</defs>"
)


def project(point):
    """Side view of the Fetch table, with a shallow depth offset along world X."""
    x, y, z = point
    return 450 + 1490 * (y - 0.806) + 225 * (x - 1.3), 492 - 1420 * (z - 0.4) + 290 * (x - 1.3)


def scene():
    wall_x, wall_y = project((1.3, 0.856, 0.4 + REHEARSAL["wall_cm"] / 100))
    gx, _ = project(REHEARSAL["baseline"]["frames"][0]["target"])
    ticks = "".join(f'<path d="M0 {i * 14.2} h{14 if i % 5 == 0 else 6}"/>' for i in range(1, 20))
    seams = "".join(f'<path d="M{x} 463l50 59"/>' for x in range(70, 820, 145))
    return raster(
        DEFS
        + f"""
        <g stroke="#987746" stroke-width="1.7" stroke-linejoin="round">
            <path d="M8 463H836L889 522H61Z" fill="url(#stone)"/>
            <g opacity=".37">{seams}<path d="M32 492H862"/></g>
            <path d="M8 463L61 522V557L8 498Z" fill="#b99569"/>
            <path d="M61 522H889V557H61Z" fill="url(#stone)"/>
            <rect x="61" y="529" width="828" height="22" stroke="none" fill="url(#key)" opacity=".8"/>
            <path d="M8 463L61 522H889V528H61L8 469Z" fill="#fff3d4"/>
            <path d="M9 492L61 551H889V557H61L9 498Z" fill="#ccab7b"/>
        </g>
        <ellipse cx="{gx}" cy="492" rx="76" ry="17" fill="#267260" stroke="#fef8d5" stroke-width="3"/>
        <ellipse cx="{gx}" cy="492" rx="62" ry="11" stroke="#e1edd1" stroke-width="4" fill="none"/>
        <ellipse cx="{gx}" cy="492" rx="20" ry="5" fill="#fff5c9"/>
        <g transform="translate({wall_x:.2f} {wall_y:.2f})">
            <ellipse cx="9" cy="282" rx="85" ry="26" fill="url(#shadow)"/>
            <g stroke="#46685b" stroke-width="2" stroke-linejoin="round">
                <path d="M-28 -18L0 18V295L-28 259Z" fill="url(#body)"/>
                <rect x="0" y="18" width="27" height="277" fill="url(#wall)"/>
                <path d="M-28 -18H-1L27 18H0Z" fill="#fff7d9"/>
                <path d="M-28 -18L0 18H27V26H0L-28 -10Z" fill="url(#rim)"/>
                <path d="M-28 251L0 287H27V295H0L-28 259Z" fill="url(#rim)"/>
                <path d="M-20 8V249L-8 264V23Z" fill="none" stroke="#a9bf99" opacity=".8"/>
                <g transform="translate(2 18)">{ticks}</g>
            </g>
        </g>"""
    )


def engraving():
    paper = Image.new("RGB", (1920, 1080), PAPER)
    tile = Image.open(PUBLIC / "assets/paper.webp")
    for x in range(0, paper.width, tile.width):
        for y in range(0, paper.height, tile.height):
            paper.paste(tile, (x, y))
    paper = Image.blend(paper, Image.new("RGB", paper.size, PAPER), 0.54)
    grove = ImageOps.fit(Image.open(PUBLIC / "assets/grove.webp").convert("RGB"), (1920, 888))
    # Keep the tree and marble figure visible around the heading and measured paths.
    wash = Image.new("L", (192, 89))
    wash.putdata(
        [
            round(
                255
                * (
                    0.23
                    + 0.54 * math.exp(-(((y - 61) / 20) ** 2))
                    + 0.35 * math.exp(-(((y - 16) / 7) ** 2))
                )
                * (0.49 + 0.51 * (abs(x - 96) / 96) ** 3)
                * min(1, (88 - y) / 9)
            )
            for y in range(89)
            for x in range(192)
        ]
    )
    paper.paste(grove, (0, 0), wash.resize(grove.size, Image.Resampling.BICUBIC))
    return paper


def cipher(image, x, y, seed):
    rng = random.Random(seed)
    draw = ImageDraw.Draw(image, "RGBA")
    for row in range(6):
        left = x + rng.randint(-24, 24)
        w, h = rng.randint(55, 116), rng.randint(2, 6)
        top = y + row * 5
        fragment = image.crop((left - 22, top, left + w - 22, top + h))
        image.paste(fragment, (left, top))
        draw.rectangle((left, top, left + w, top + h), fill=(20, 72, 64, 56))
        draw.rectangle((left + w, top, left + w + 12, top + h), fill=(189, 113, 48, 150))
    for row in range(2):
        text = "".join(rng.choices("0123456789ABCDEF/+=<>", k=7 - row))
        left = x + 12 * row
        top = y + 34 + row * 17
        draw.rectangle(
            (left - 4, top - 9, left + len(text) * 10 + 4, top + 8), fill=(18, 68, 61, 152)
        )
        label(draw, left, top, text, font("mono", 16), PAPER, "lm")


def backdrop():
    image = engraving()
    for x, y, seed in [(68, 176, 18), (1239, 692, 29), (793, 596, 34)]:
        cipher(image, x, y, seed)
    draw = ImageDraw.Draw(image)
    logo = Image.open(
        BytesIO(svg_to_bytes(svg_path=str(PUBLIC / "logo.svg"), width=320, skip_system_fonts=True))
    ).convert("RGBA")
    image.paste(logo, (64, 31), logo)
    label(draw, 1854, 63, "grokagora.com", font("dm-sans", 35, 560), anchor="rm")
    label(
        draw,
        960,
        64,
        f"MUJOCO SIMULATION   /   SEED {REHEARSAL['seed']}",
        font("mono", 26),
        "#664722",
    )
    lhs, rhs = "What does ", "5 cm change?"
    roman, italic = font("newsreader", 108, 410), font("newsreader-italic", 108, 410)
    x = (1920 - roman.getlength(lhs) - italic.getlength(rhs)) / 2
    label(draw, x, 203, lhs, roman, anchor="ls")
    label(draw, x + roman.getlength(lhs), 203, rhs, italic, TEAL, anchor="ls")
    draw.line((960, 266, 960, 1045), fill="#a2a889", width=2)
    stage = scene()
    for cx, side, title in zip(CENTERS, SIDES, ["Direct replay", "After rehearsal"]):
        face = font("newsreader", 61, 490)
        lift = f"{REHEARSAL[side]['carry_cm']:.0f} cm lift"
        small = font("newsreader-italic", 53, 480)
        w1, w2 = face.getlength(title), small.getlength(lift)
        x = cx - (w1 + w2 + 64) / 2
        label(draw, x, 306, title, face, anchor="ls")
        mid = round(x + w1 + 32)
        draw.polygon(((mid - 6, 289), (mid, 282), (mid + 6, 289), (mid, 296)), fill=BRASS)
        label(draw, x + w1 + 64, 306, lift, small, TEAL, anchor="ls")
        image.paste(stage, (cx - 450, 344), stage)
    return image


def sample(samples, tick):
    i = int(tick) - 1
    a, b = samples[i], samples[min(i + 1, 99)]
    u = tick - int(tick)
    data = {
        k: [p + u * (q - p) for p, q in zip(a[k], b[k])]
        for k in ("block", "grip", "quat", "grip_quat")
    }
    data["opening"] = a["opening"] + u * (b["opening"] - a["opening"])
    return data


def roll(q):
    w, x, y, z = q
    return math.degrees(math.atan2(2 * (y * z + w * x), 1 - 2 * (x * x + z * z)))


def claw(x, y, opening, angle):
    fingers = ""
    for sign in (-1, 1):
        fingers += f"""<g transform="translate({opening * 745 * sign:.2f} 0) scale({sign} 1)">
            <path d="M0 -72H26C26 -51 34 -49 25 -35S21 -7 20 17Q18 22 0 22Z" fill="url(#claw)"/>
            <path d="M0 -17H7V21H0Z" fill="#25544d"/>
            <path d="M15 -43C19 -30 11 -22 14 -9" fill="none" stroke="#99652f" stroke-width="2"/>
            <circle cx="13" cy="-54" r="7" fill="url(#rim)"/>
            <circle cx="13" cy="-54" r="2" fill="#6c532b" stroke="none"/>
            <path d="M8 3H20V11H8Z" fill="url(#rim)" stroke="#936635" stroke-width="1"/>
        </g>"""
    return f"""
    <g transform="translate({x:.2f} {y:.2f}) rotate({angle:.2f})" stroke="#37594f" stroke-width="2.1" stroke-linejoin="round">
        <rect x="-20" y="-660" height="535" width="40" fill="url(#rod)"/>
        <path d="M-12 -660V-133M-5 -660V-133M4 -660V-133M11 -660V-133" stroke="#a9814b" stroke-opacity=".6"/>
        <path d="M-29 -148H29L38 -127L57 -113H-57L-38 -127Z" fill="url(#rod)"/>
        <rect x="-29" y="-156" width="58" height="10" rx="4" fill="url(#rim)" stroke="#896537"/>
        <rect x="-39" y="-137" width="78" height="9" rx="4" fill="url(#rim)" stroke="#896537"/>
        {fingers}
        <path d="M-104 -66V-93Q-105 -111 -88 -111Q-60 -110 -34 -124H34Q60 -110 88 -111Q105 -111 104 -93V-66L91 -60H-91Z" fill="url(#body)"/>
        <path d="M-101 -70H101V-64H-101Z" fill="url(#rim)" stroke="#87552a" stroke-width="1.5"/>
        <g fill="#e1c38a" stroke="#e1c38a" stroke-width="1.6">
            <path fill="none" id="vine" d="M-92 -81Q-66 -104 -33 -91M-66 -93Q-68 -103 -83 -99Q-74 -89 -66 -93M-54 -93Q-49 -103 -38 -105Q-41 -96 -54 -93M-60 -93Q-46 -92 -42 -80Q-57 -82 -60 -93"/>
            <use xlink:href="#vine" transform="scale(-1 1)"/>
        </g>
        <circle cy="-91" r="37" fill="url(#rim)" stroke="#7d5429"/>
        <circle cy="-91" r="31" fill="#fff5db" stroke="#85683e" stroke-width="1.5"/>
        <g transform="translate(-28 -119) scale(.56)" stroke="none">{COIN}</g>
    </g>"""


def cube(x, y, angle):
    return f"""
    <g transform="translate({x:.2f} {y:.2f}) rotate({angle:.2f})" stroke-linejoin="round" stroke="#975223" stroke-width="2.2">
        <path d="M-43 -43 H31 L43 -28 H-31Z" fill="#ffd47a"/>
        <path d="M-43 -43 L-31 -28 V43 L-43 28Z" fill="#be6825"/>
        <rect x="-31" y="-28" width="74" height="71" rx="2" fill="url(#brass)"/>
        <path d="M-27 38 V-24 H39" stroke="#ffedab" fill="none" stroke-width="2"/>
        <path d="M-20 33 H32 V-18" stroke="#cd7528" fill="none" stroke-width="1.5"/>
        <path d="M-10 23Q-6 -5 22 -11Q21 14 -10 23ZM-10 23L13 -3" fill="#ffe5a0" stroke="#ca8028" stroke-width="1.4"/>
    </g>"""


def motion(side, tick):
    samples = REHEARSAL[side]["frames"]
    pose = sample(samples, tick)
    x, y = project(pose["block"])
    gx, gy = project(pose["grip"])
    _, floor = project((*pose["block"][:2], 0.4))
    trail = " ".join("{:.2f},{:.2f}".format(*project(s["block"])) for s in samples[: int(tick)])
    color = "#b95532" if samples[int(tick) - 1]["contact"] else TEAL
    shadow = f'<ellipse opacity="{1 - min(0.66, (pose["block"][2] - 0.425) * 3):.3f}" cx="{x}" cy="{floor}" rx="72" ry="14" fill="url(#shadow)" />'
    path = (
        f'<polyline points="{trail} {x},{y}" stroke="{PAPER}" stroke-opacity=".85" '
        'stroke-width="9" stroke-dasharray="11 10" fill="none" stroke-linecap="round"/>'
        f'<polyline points="{trail} {x},{y}" stroke="{color}" stroke-width="5" '
        'stroke-dasharray="11 10" fill="none" stroke-linecap="round"/>'
    )
    return raster(
        DEFS
        + shadow
        + path
        + claw(gx, gy, pose["opening"], roll(pose["grip_quat"]))
        + cube(x, y, roll(pose["quat"]))
    )


# Slow the crossing and interpolate only between adjacent recorded poses.
KEYS = [
    (0, 1),
    (0.85, 14),
    (2.0, 30),
    (3.3, 40),
    (3.65, 46),
    (5.15, 53),
    (6.3, 60),
    (6.75, 69),
    (7.7, 80),
    (8.2, 90),
    (9, 100),
]


def frame(base, t, results=False):
    i = bisect_right(KEYS, (t, 101))
    tick = 100
    if i < len(KEYS):
        t0, a = KEYS[i - 1]
        t1, b = KEYS[i]
        tick = a + (b - a) * (t - t0) / (t1 - t0)
    image = base.copy()
    draw = ImageDraw.Draw(image)
    for cx, side, accent in zip(CENTERS, SIDES, [BRASS, TEAL]):
        stage = motion(side, tick)
        image.paste(stage, (cx - 450, 344), stage)
        draw.line((cx - 429, 344, cx + 429, 344), fill="#a28d63", width=2)
        replay = side == "baseline"
        if t >= 9 or results:
            value = f"{REHEARSAL[side]['final_error_cm']:.3f} cm"
            label(draw, cx, 971, value, font("newsreader", 88, 520), accent)
            label(draw, cx, 1038, "Final distance from target", font("dm-sans", 37, 530), INK)
        else:
            if tick < 56:
                text = "From a lower divider." if replay else "Chosen after eight trials."
            else:
                text = "Blocked by the divider." if replay else "Clear of the divider."
            label(draw, cx, 963, f"{REHEARSAL['wall_cm']} CM DIVIDER", font("mono", 30), accent)
            label(draw, cx, 1027, text, font("newsreader", 56), INK)
    return image


VTT = f"""WEBVTT

00:00:00.000 --> 00:00:02.000 line:0
Grokagora · MuJoCo simulation, seed 107.

00:00:02.000 --> 00:00:05.650 line:0
Left, a 19 cm lift. Right, the 24 cm lift chosen in rehearsal.

00:00:05.650 --> 00:00:09.000 line:0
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
    ]
    with subprocess.Popen(cmd, stdin=subprocess.PIPE) as encoder:
        for i in range(DURATION * FPS):
            encoder.stdin.write(frame(base, i / FPS).tobytes())
        encoder.stdin.close()
        if encoder.wait():
            raise subprocess.CalledProcessError(encoder.returncode, cmd)
    frame(base, 5.75, True).save(OUT / "rehearsal-poster.webp", quality=84, method=6)
    (OUT / "rehearsal.vtt").write_text(VTT)


if __name__ == "__main__":
    render()
