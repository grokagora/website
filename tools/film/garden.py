"""The right-hand route around the curved garden partition."""

import math

import rehearsal as r
from PIL import Image, ImageDraw, ImageFilter, ImageOps


def garden():
    image = Image.open(r.ASSETS / "detour-right-wide.webp").convert("RGB")
    clean = r.ATLAS.crop((1728, 768, 2304, 1280))
    image.paste(clean, (830, 260), clean)
    stone = r.raster(
        "<defs>"
        + r.gradient("edge", ["a8733d", "f7d99d", "d7a364", "966735"], 'x2="1" y2="0"')
        + r.gradient("top", ["ffeabc", "fff0cf", "dcb478"])
        + """</defs>
        <ellipse cx="70" cy="46" rx="60" ry="19" fill="#50370e" opacity=".37"/>
        <g transform="translate(70 25)">
          <path d="M-54 0V13A54 19 0 0 0 54 13V0Z" fill="url(#edge)" stroke="#91622c"/>
          <path d="M-54 5A54 19 0 0 0 54 5" fill="none" stroke="#805427" opacity=".68"/>
          <path d="M-54 7A54 19 0 0 0 54 7" fill="none" stroke="#f8d78e"/>
          <ellipse rx="54" ry="19" fill="url(#top)" stroke="#fff1cd" stroke-width="2"/>
          <ellipse rx="42" ry="14" fill="none" stroke="#a16b2b" stroke-width="2"/>
          <ellipse cy="1" rx="42" ry="14" fill="none" stroke="#ffe590" stroke-width="1.5"/>
          <ellipse rx="38" ry="12" fill="none" stroke="#c28c43" stroke-width=".8"/>
        </g>""",
        140,
        70,
    )
    marble = image.crop((1110, 715, 1250, 785)).convert("RGBA")
    surface = Image.blend(stone, marble, 0.3)
    image.paste(surface, (663, 710), stone)
    return image


BASE = garden()
UPPER = r.ATLAS.crop((1728, 1280, 1884, 1610))
FOREARM = r.ATLAS.crop((1884, 1280, 2040, 1640))
PALM = r.ATLAS.crop((2040, 1280, 2304, 1570))
THUMB = PALM.copy()
FINGERS = PALM.copy()
ImageDraw.Draw(THUMB).polygon(
    [
        (0, 0),
        (0, 153),
        (161, 147),
        (168, 155),
        (159, 186),
        (115, 290),
        (264, 290),
        (264, 0),
    ],
    fill=0,
)
ImageDraw.Draw(FINGERS).polygon(
    [(0, 0), (0, 290), (115, 290), (159, 186), (173, 166), (264, 176), (264, 0)], fill=0
)
ImageDraw.Draw(PALM).polygon(
    [
        (0, 154),
        (156, 154),
        (167, 166),
        (166, 192),
        (194, 180),
        (264, 193),
        (264, 290),
        (0, 290),
    ],
    fill=0,
)

SHOULDER = r.ATLAS.crop((0, 1728, 128, 1856))
ELBOW = ImageOps.mirror(r.ATLAS.crop((128, 1728, 256, 1856)))
WRIST = ImageOps.mirror(r.ATLAS.crop((512, 1728, 640, 1856)))
GOLD = r.raster(
    "<defs>"
    + r.gradient("gold", ["ffe8a5", "edac50", "b9762d"])
    + "</defs>"
    + """<g transform="translate(24 24)" stroke="#885322" stroke-width=".9" stroke-linejoin="round">
      <path d="M-17 -9L-8 -17L17 -15L8 -7Z" fill="#ffebae"/>
      <path d="M8 -7L17 -15V9L8 17Z" fill="#915523"/>
      <path d="M-17 -9L8 -7V17L-17 15Z" fill="url(#gold)"/>
      <g transform="translate(-17 -9) skewY(4)">
        <path d="M1 1H24V23H1Z" stroke="#ffe59a" stroke-width=".8" fill="none"/>
        <path d="M3 3H22V21H3Z" stroke="#975124" stroke-width=".55" fill="none"/>
        <path d="M6 18Q6 6 19 5Q19 17 6 18ZM6 18L17 7" fill="#ffe18b"/>
      </g>
    </g>""",
    48,
    48,
)


def fountain(image, t):
    # The falling water accelerates along the arc of the painted spout.
    glints = Image.new("RGBA", (320, 166))
    pen = ImageDraw.Draw(glints)
    for i in range(13):
        u = (2.1 * t + i * 0.618) % 1
        x = 214 + 4 * (i % 5) - 53 * u
        y = 19 + 97 * u**2
        alpha = round(163 * math.sin(math.pi * u))
        pen.line((x, y, x - 3, y + 11 * u), fill=(255, 255, 245, alpha), width=2)
    for i in range(5):
        phase = (0.32 * t + i / 5) % 1
        rx = 19 + phase * 128
        ry = rx * 0.245
        opacity = round(110 * math.sin(math.pi * phase))
        pen.arc(
            (160 - rx, 122 - ry, 160 + rx, 122 + ry),
            4,
            176,
            fill=(255, 246, 202, opacity),
            width=2,
        )
    glow = glints.filter(ImageFilter.GaussianBlur(0.65))
    image.paste(glow, (357, 532), glow)


def project(point):
    x, y, z = point
    travel = (y - 0.5970995) / 0.4181701
    depth = x - 1.3103975 + 0.0102059 * travel
    return 951 - 218 * travel, 753 - 18 * travel + 640 * depth - (z - 0.4) * 510


def stage(pose):
    image = BASE.copy()
    bx, by = project(pose["block"])
    x, y = project(pose["grip"])
    x += 0.6 * (bx - x) * r.clamp((by - y) / 45)
    floor = project((*pose["block"][:2], 0.4))[1]
    lift = r.clamp((floor - by - 13) / 46)
    shadow = Image.new("RGBA", (90, 40))
    ImageDraw.Draw(shadow).ellipse(
        (17, 12, 73, 28), fill=(71, 44, 13, round(140 - 110 * lift))
    )
    shadow = shadow.filter(ImageFilter.GaussianBlur(3 + 4 * lift))
    image.paste(shadow, (round(bx) - 42, round(floor) - 18), shadow)

    spread = r.clamp((pose["opening"] - 0.05) / 0.052)
    reach = r.clamp((951 - x) / 218)
    angle = -0.04 + 0.31 * reach
    scale = 0.535
    c, s = scale * math.cos(angle), scale * math.sin(angle)
    y += (by - y) * 0.8 * (1 - spread) * r.clamp((18 - abs(by - y)) / 10) - 1.5

    def anchor(u, v):
        return x + (u - 130) * c - (v - 239) * s, y + (u - 130) * s + (v - 239) * c

    wrist = anchor(221, 119)
    shoulder = (1083, 325)
    elbow = r.solve_elbow(
        shoulder, wrist, -190 + 160 * reach, a=228, b=247, pole=(1, 0.38, -1.05)
    )
    upper = math.atan2(shoulder[0] - elbow[0], elbow[1] - shoulder[1])
    lower = math.atan2(elbow[0] - wrist[0], wrist[1] - elbow[1])
    shade = Image.new("RGBA", (570, 508))
    pen = ImageDraw.Draw(shade)
    start, mid, end = [(u - 610, v - 295) for u, v in (shoulder, elbow, wrist)]
    pen.line((start, mid), fill=(80, 46, 11, 76), width=58)
    pen.line((mid, end), fill=(80, 46, 11, 51), width=36)
    shade = shade.filter(ImageFilter.GaussianBlur(12))
    image.paste(shade, (615, 306), shade)

    r.pivot(
        image, UPPER, shoulder, (78, 80), upper, 0.64, math.dist(shoulder, elbow) / 216
    )
    r.pivot(image, FOREARM, elbow, (78, 80), lower, 0.61, math.dist(elbow, wrist) / 257)
    r.pivot(image, SHOULDER, shoulder, (64, 64), upper, 0.76, 0.76)
    r.pivot(image, ELBOW, elbow, (64, 64), upper + 0.73, 0.72, 0.72)

    def digit(part, u, v, rotation):
        r.pivot(image, part, anchor(u, v), (u, v), angle + rotation, scale, scale)

    digit(THUMB, 159, 159, 0.16 + 0.14 * spread)
    digit(PALM, 130, 239, 0)
    r.pivot(image, GOLD, (bx, by), (24, 24), -math.radians(r.roll(pose["quat"])))
    digit(FINGERS, 193, 176, 0.08 - 0.33 * spread)
    r.pivot(image, WRIST, wrist, (64, 64), lower - math.pi / 2, 0.62, 0.62)
    return image
