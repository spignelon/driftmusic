# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy>=1.26", "scipy>=1.11", "soundfile>=0.13"]
# ///
"""Download the recordings and write the compressed copies the site serves.

    uv run tools/export_web_samples.py
"""
import json
import shutil
from pathlib import Path

import numpy as np
import soundfile as sf

import samples
from check_pitch import estimate

OUT = Path(__file__).resolve().parent.parent / "public" / "samples"
MONO = {"bass", "drums", "glock", "epiano", "upright", "marimba", "organ", "flute", "oboe", "clarinet",
        "bassoon", "horn", "timpani", "solocello", "guitar", "sitar", "tabla", "brushes", "musicbox"}
# Tabla strokes that ring with a pitch, so the browser can tune them to the raga.
TUNED_STROKES = {"na", "na_s", "na_o"}
# Instruments whose out-of-tune notes are corrected from a measurement.
CORRECTED = {"upright", "marimba", "organ", "flute", "oboe", "clarinet", "bassoon", "horn", "solocello",
             "guitar", "sitar"}


def main():
    shutil.rmtree(OUT, ignore_errors=True)
    samples.ensure({e["instrument"] for e in samples.MANIFEST["files"]})
    manifest: dict = {}
    total = 0
    for entry in samples.MANIFEST["files"]:
        instrument, key = entry["instrument"], entry["key"]
        if isinstance(key, int):
            key += 12 * samples.OCTAVE_FIX.get(instrument, 0)
        audio, rate = sf.read(samples._processed_path(entry), dtype="float32", always_2d=True)
        if instrument in MONO:
            audio = audio.mean(axis=1)
        path = OUT / instrument / f"{entry['sha'][:16]}.mp3"
        path.parent.mkdir(parents=True, exist_ok=True)
        sf.write(path, audio, rate, format="MP3", bitrate_mode="VARIABLE", compression_level=0.3)
        total += path.stat().st_size
        item = {"key": key, "layer": entry["layer"], "cents": entry["tune"], "file": f"{instrument}/{path.name}"}
        if instrument == "tabla" and key in TUNED_STROKES:
            item["pitch"] = round(60 + float(estimate(np.atleast_2d(audio.T).T, 60)), 2)
        if instrument in CORRECTED:
            off = float(estimate(np.atleast_2d(audio.T).T, key))
            off = (off + 6) % 12 - 6  # a reading an octave out is a strong overtone, not an error
            if 0.1 < abs(off) < 0.5:
                item["cents"] -= round(off * 100)
        manifest.setdefault(instrument, []).append(item)
    (OUT / "manifest.json").write_text(json.dumps(manifest, separators=(",", ":")))
    print(f"{sum(map(len, manifest.values()))} files, {total / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
