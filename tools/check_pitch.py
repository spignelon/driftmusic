# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy>=1.26", "scipy>=1.11", "soundfile>=0.13"]
# ///
"""Measure the pitch of every processed sample and report it against its key.

    uv run tools/check_pitch.py [instrument ...]
"""
import sys

import numpy as np
import soundfile as sf

import samples


def estimate(audio: np.ndarray, expected: int) -> float:
    """Fundamental in semitones relative to `expected`, searching +-2.5 octaves."""
    mono = audio.mean(axis=1)
    x = mono[int(0.08 * samples.RATE) :][: 1 << 15]
    if len(x) < 2048:  # a very short stroke: use all of it
        x = mono[: 1 << 15]
    size = 1 << 17
    spectrum = np.abs(np.fft.rfft(x * np.hanning(len(x)), size))
    corr = np.fft.irfft(spectrum**2)
    f0 = 440 * 2 ** ((expected - 69) / 12)
    lo, hi = max(2, int(samples.RATE / (f0 * 5.6))), min(len(corr) // 2, int(samples.RATE / (f0 / 5.6)))
    window = corr[lo:hi]
    peaks = [i for i in range(1, len(window) - 1) if window[i - 1] < window[i] >= window[i + 1]]
    if not peaks:
        return float("nan")
    best = max(window[i] for i in peaks)
    lag = lo + next(i for i in peaks if window[i] > 0.85 * best)
    return 69 + 12 * np.log2(samples.RATE / lag / 440) - expected


if __name__ == "__main__":
    PITCHED = ["piano", "epiano", "violin", "strings", "cellos", "bass", "harp", "glock", "upright", "marimba",
               "organ", "flute", "oboe", "clarinet", "bassoon", "horn", "timpani", "solocello", "guitar", "sitar",
               "musicbox"]

    for instrument in sys.argv[1:] or PITCHED:
        offsets = []
        for entry in samples.MANIFEST["files"]:
            if entry["instrument"] == instrument:
                audio, _ = sf.read(samples._processed_path(entry), dtype="float32", always_2d=True)
                offsets.append((entry["key"], round(float(estimate(audio, entry["key"] or 45)), 2)))
        print(instrument, "median", round(float(np.median([o for _, o in offsets])), 2), offsets)
