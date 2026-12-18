"""Add the score after rendering demo.py. Run with the path to 14 Bronze Dusk - Afterglow.wav."""

import argparse
import hashlib
from pathlib import Path
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[2]
ASSETS = ROOT / "public" / "assets"
MASTER = "7c0ed0c4fd744102f8df4f5668ebb4ef8a2731a102c94078b8e62f7c399d034b"

# Start just before the pickup in bar 24 and let the last chord decay with the fourth shot.
SCORE = (
    "atrim=start=31.32:duration=20,asetpts=PTS-STARTPTS,"
    "afade=t=in:d=0.07:curve=hsin,afade=t=out:st=19:d=0.992:curve=hsin,volume=-1.4dB"
)


def mux(master):
    if hashlib.sha256(master.read_bytes()).hexdigest() != MASTER:
        raise ValueError("Expected the 48 kHz stereo master of Bronze Dusk – Afterglow.")
    formats = {
        "mp4": ["-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart"],
        "webm": ["-c:a", "libopus", "-b:a", "128k"],
    }
    with tempfile.TemporaryDirectory(dir=ROOT) as tmp:
        for ext, codec in formats.items():
            name = f"grokagora-demo.{ext}"
            # WebM includes the Opus encoder delay in the container duration.
            score = SCORE + ",atrim=duration=19.992" if ext == "webm" else SCORE
            subprocess.run(
                [
                    "ffmpeg", "-v", "error", "-nostdin",
                    "-i", ASSETS / name, "-i", master,
                    "-map", "0:v:0", "-map", "1:a:0", "-map_metadata", "-1",
                    "-fflags", "+bitexact", "-avoid_negative_ts", "disabled",
                    "-c:v", "copy", "-af", score, *codec, Path(tmp) / name,
                ],
                check=True,
            )
        for film in Path(tmp).iterdir():
            film.replace(ASSETS / film.name)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("master", type=Path)
    mux(parser.parse_args().master)
