"""Download the pinned recordings once and trim them."""
import hashlib
import json
import os
import sys
import threading
import urllib.parse
import urllib.request
import zipfile
from concurrent.futures import ThreadPoolExecutor
from math import gcd
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy.signal import resample_poly

RATE = 44100
MANIFEST = json.loads((Path(__file__).parent / "manifest.json").read_text())
# Seconds kept from each sample.
MAX_SECONDS = {"piano": 7.0, "epiano": 6.0, "violin": 7.0, "strings": 9.0, "cellos": 9.0,
               "bass": 3.0, "harp": 5.0, "glock": 4.0, "drums": 1.5,
               "upright": 6.0, "marimba": 3.0, "organ": 7.0, "flute": 7.0, "oboe": 6.0, "clarinet": 7.0,
               "bassoon": 6.0, "horn": 7.0, "timpani": 3.5, "solocello": 8.0, "guitar": 5.0, "sitar": 6.0,
               "tabla": 2.0, "brushes": 3.0, "musicbox": 4.0}
# VSCO names some instruments an octave below (or above) where they sound.
OCTAVE_FIX = {"strings": 1, "cellos": 1, "bass": 1, "glock": 1, "marimba": 1, "solocello": 1,
              "flute": 1, "oboe": 1, "clarinet": 1, "bassoon": 1, "horn": 1}  # measured by tools/check_pitch.py
TARGET_PEAK = 0.7


def cache_dir() -> Path:
    if override := os.environ.get("DRIFTMUSIC_CACHE"):
        return Path(override)
    if sys.platform == "win32":
        return Path(os.environ.get("LOCALAPPDATA", Path.home())) / "driftmusic"
    return Path(os.environ.get("XDG_CACHE_HOME", Path.home() / ".cache")) / "driftmusic"


def _processed_path(entry: dict) -> Path:
    return cache_dir() / "processed" / entry["instrument"] / f"{entry['sha'][:16]}.flac"


def _process(raw: bytes, instrument: str) -> np.ndarray:
    import io

    audio, rate = sf.read(io.BytesIO(raw), dtype="float32", always_2d=True)
    audio = np.repeat(audio, 2, axis=1) if audio.shape[1] == 1 else audio[:, :2]
    if rate != RATE:
        common = gcd(rate, RATE)
        audio = resample_poly(audio, RATE // common, rate // common, axis=0).astype("float32")
    level = np.abs(audio).max(axis=1)
    peak = float(level.max())
    start = max(0, int(np.argmax(level > peak * 0.02)) - 64)
    audio = audio[start : start + int(MAX_SECONDS[instrument] * RATE)].copy()
    fade = min(len(audio), int(0.3 * RATE))
    audio[-fade:] *= np.linspace(1, 0, fade, dtype="float32")[:, None]
    return audio * (TARGET_PEAK / max(float(np.abs(audio).max()), 1e-6))


def _download(url: str) -> bytes:
    for attempt in range(4):
        try:
            with urllib.request.urlopen(url, timeout=60) as response:
                return response.read()
        except OSError:
            if attempt == 3:
                raise
    raise AssertionError


_zip_lock = threading.Lock()


def _from_zip(repo: dict, member: str) -> bytes:
    """One file out of a checksummed release zip, which is downloaded once."""
    path = cache_dir() / "zips" / f"{repo['sha256'][:16]}.zip"
    with _zip_lock:
        if not path.exists():
            raw = _download(repo["zip"])
            if hashlib.sha256(raw).hexdigest() != repo["sha256"]:
                raise RuntimeError(f"checksum mismatch for {repo['zip']}")
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(raw)
    with zipfile.ZipFile(path) as archive:
        name = next(n for n in archive.namelist() if n.rsplit("/", 1)[-1] == member)
        return archive.read(name)


def _fetch_one(entry: dict) -> None:
    target = _processed_path(entry)
    if target.exists():
        return
    repo = MANIFEST["repos"][entry["repo"]]
    if "zip" in repo:
        raw = _from_zip(repo, entry["path"])
    else:
        url = f"https://raw.githubusercontent.com/{repo['name']}/{repo['commit']}/{urllib.parse.quote(entry['path'])}"
        raw = _download(url)
        if hashlib.sha1(b"blob %d\0" % len(raw) + raw).hexdigest() != entry["sha"]:
            raise RuntimeError(f"checksum mismatch for {entry['path']}")
    audio = _process(raw, entry["instrument"])
    target.parent.mkdir(parents=True, exist_ok=True)
    partial = target.with_suffix(".part")
    sf.write(partial, audio, RATE, format="FLAC", subtype="PCM_16")
    partial.replace(target)


def ensure(instruments, log=print) -> None:
    """Download whatever is missing for these instruments."""
    missing = [e for e in MANIFEST["files"] if e["instrument"] in instruments and not _processed_path(e).exists()]
    if not missing:
        return
    total = sum(e["size"] for e in missing) / 1e6
    log(f"Downloading {len(missing)} samples ({total:.0f} MB), one time only, into {cache_dir()}")
    with ThreadPoolExecutor(8) as pool:
        for done, _ in enumerate(pool.map(_fetch_one, missing), 1):
            if done % 20 == 0 or done == len(missing):
                log(f"  {done}/{len(missing)}")
