# /// script
# requires-python = ">=3.12"
# dependencies = ["Pillow==13.0.0", "fonttools==4.69.1", "brotli==1.2.1", "resvg-py==0.5.0"]
# ///
"""Render the landing film with `uv run tools/film/demo.py` and FFmpeg."""

import json
from functools import cache, partial
from io import BytesIO
from pathlib import Path

import garden
import rehearsal as r
from PIL import Image, ImageDraw, ImageFilter, ImageOps
from resvg_py import svg_to_bytes

# The opening lift and right detour are separate trials from the paired replay.
EXTRA = json.loads(Path(__file__).with_name("poses.json").read_text())
TRACKS = (
    EXTRA["first"],
    r.REHEARSAL["baseline"]["frames"],
    r.REHEARSAL["adapted"]["frames"],
    EXTRA["detour"],
)
TITLES = [
    ("I   /   THE TASK", "Clear the ", "wall.", "10.5", "19"),
    ("II   /   DIRECT REPLAY", "A taller ", "wall.", "19.5", "19"),
    ("III   /   AFTER PRACTICE", "Lift ", "higher.", "19.5", "24"),
    ("IV   /   NEW ROUTE", "Go ", "around.", "38", "12"),
]
SIZE = (1920, 1080)
SECONDS = 5


@cache
def timing(shot):
    # Spend more time in contact and less in the simulator's stationary holds.
    crossing = (
        [(2.67, 51), (2.73, 54), (3.17, 61), (3.62, 66)]
        if shot == 3
        else [(3.54, 58 if shot == 0 else 60)]
    )
    return [
        (0, 1),
        (0.50, 5),
        (0.56, 14),
        (1.12, 18.5),
        (1.19, 24),
        (1.45, 26),
        (1.53, 30),
        (1.99 if shot == 3 else 2.24, [36.5, 36.5, 38, 34][shot]),
        (2.06 if shot == 3 else 2.33, 46),
        *crossing,
        (3.68 if shot == 3 else 3.59, 69),
        (4.11, [75, 76, 76, 73][shot]),
        (4.16, 83),
        (4.36, 84),
        (4.41, 90),
        (4.89, 94.5),
        (4.95, 100),
    ]


@cache
def terrace(low):
    # Match the vertical scale of the cube. Both walls have the same footprint.
    h = round(461 * (0.105 if low else 0.195))
    wall = r.partition(r.GARDEN, depth=round(6 * 105 / h)).resize(
        (43, round(h * 170 / 105)), Image.Resampling.LANCZOS
    )
    position = (716, 529 - round(h * 163 / 105))
    base = r.BAY.copy()
    shadow = r.shade.resize((72, 46))
    base.paste(shadow, (1067, 542), shadow.filter(ImageFilter.GaussianBlur(2)))
    return base, wall, position


def lift(shot, pose):
    base, wall, position = terrace(shot == 0)
    image = base.copy()
    scene = image.crop((351, 34, 1281, 680))
    project = partial(r.project, source=TRACKS[shot][0])
    r.perform(scene, pose, project, 0.562)
    scene.paste(wall, position, wall)
    image.paste(scene, (351, 34))
    return image


def camera(image, shot, t):
    u = r.clamp(t / SECONDS)
    ease = u * u * (3 - 2 * u)
    if shot == 3:
        if t < 1.53:
            width = 1576 - 29 * t
            x = 0
        else:
            width = 919 - 33 * ease
            x = 325 - 50 * ease
        y = image.height - width * 9 / 16
    elif shot == 0:
        width = 1430 - 165 * ease
        x, y = 245 + 117 * ease, 6 + 30 * ease
    elif t < 1.53:
        width = 1170 - 36 * t
        x, y = 470 + 25 * t, 36 + 13 * t
    else:
        width = 771 - 66 * ease
        x, y = 728 + 48 * ease, 241 + 15 * ease
    return image.resize(
        SIZE, Image.Resampling.LANCZOS, box=(x, y, x + width, y + width * 9 / 16)
    )


@cache
def titles(shot):
    chapter, intro, action, wall, lift = TITLES[shot]
    # Let the sky come through the same warm stock as the rest of the site.
    paper = Image.open(r.ASSETS / "paper.webp").convert("RGB")
    layer = Image.new("RGB", SIZE, r.PAPER)
    for x in range(0, layer.width, paper.width):
        for y in range(0, layer.height, paper.height):
            layer.paste(paper, (x, y))
    fade = r.raster(
        """
        <defs>
          <radialGradient id="wash" cx="0" cy="0" r="1" gradientTransform="scale(1 .82)">
          <stop offset="0" stop-color="white"/>
          <stop offset=".50" stop-color="white" stop-opacity=".99"/>
          <stop offset=".72" stop-color="white" stop-opacity=".85"/>
          <stop offset="1" stop-color="white" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <rect width="1110" height="1110" fill="url(#wash)"/>
        """,
        *SIZE,
    ).getchannel("A")
    left = shot == 3
    layer.putalpha(fade if left else ImageOps.mirror(fade))
    x = 81 if left else 1839
    anchor = "ls" if left else "rs"
    logo = Image.open(
        BytesIO(
            svg_to_bytes(
                svg_path=str(r.PUBLIC / "logo.svg"), width=305, skip_system_fonts=True
            )
        )
    ).convert("RGBA")
    layer.alpha_composite(logo, (x if left else x - logo.width, 63))
    draw = ImageDraw.Draw(layer)
    r.label(draw, x, 215, chapter, r.font("mono", 35, 500), r.BRASS, anchor)
    serif, italic = (
        r.font("newsreader", 104, 300),
        r.font("newsreader-italic", 104, 400),
    )
    start = x if left else x - serif.getlength(intro) - italic.getlength(action)
    r.label(draw, start, 342, intro, serif, anchor="ls")
    r.label(draw, start + serif.getlength(intro), 342, action, italic, r.TEAL, "ls")
    start = x if left else x - 528
    draw.line((start, 392, start + 528, 392), fill="#bda37a", width=2)
    draw.polygon(
        [
            (start + 257, 392),
            (start + 264, 384),
            (start + 271, 392),
            (start + 264, 400),
        ],
        fill=r.BRASS,
    )
    for offset, what, value in [(122, "DIVIDER", wall), (406, "LIFT", lift)]:
        cx = start + offset
        r.label(draw, cx, 453, what, r.font("mono", 36, 500), r.TEAL)
        number, unit = (
            r.font("newsreader", 82, 400),
            r.font("newsreader-italic", 54, 400),
        )
        lead = cx - (number.getlength(value) + unit.getlength(" cm")) / 2
        r.label(draw, lead, 564, value, number, anchor="ls")
        r.label(draw, lead + number.getlength(value), 564, " cm", unit, anchor="ls")
    return layer


def scene(shot, t):
    pose = r.sample(TRACKS[shot], r.tick_at(t, timing(shot)))
    return garden.stage(pose) if shot == 3 else lift(shot, pose)


def frame(shot, t):
    # A short shutter keeps the fingertips legible through the fastest turns.
    dt = 1 / (8 * r.FPS)
    exposure = Image.blend(scene(shot, max(0, t - dt)), scene(shot, t + dt), 0.5)
    exposure = Image.blend(exposure, scene(shot, t), 1 / 3)
    if shot == 3:
        garden.fountain(exposure, t)
    view = camera(exposure, shot, t)
    layer = titles(shot)
    view.paste(layer, (0, 0), layer)
    return view


def frames():
    for shot in range(4):
        for i in range(SECONDS * r.FPS):
            yield frame(shot, i / r.FPS)


if __name__ == "__main__":
    r.encode(r.ASSETS / "grokagora-demo", frames(), preset="slow", crf=21)
