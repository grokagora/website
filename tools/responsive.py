"""Generate narrow-screen renditions without cropping the scene coordinates."""

from pathlib import Path

from PIL import Image


def build(public: Path):
    assets = public / 'assets'
    compact = assets / 'compact'
    compact.mkdir(exist_ok=True)
    for name in ('mobile.webp', 'lift.webp', 'lift-wide.webp', 'transfer.webp', 'detour.webp'):
        folder = {'mobile.webp': '', 'lift-wide.webp': 'stills'}.get(name, 'motion')
        source = assets / folder
        with Image.open(source / name) as image:
            height = round(900 * image.height / image.width)
            small = image.resize((900, height), Image.Resampling.LANCZOS)
            small.save(compact / name, quality=80 if name == 'mobile.webp' else 72, method=6)


if __name__ == '__main__':
    build(Path(__file__).resolve().parents[1] / 'public')
