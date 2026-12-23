"""Regenerate tools/manifest.json: the exact sample files to download.

Run from the project root:  python3 tools/make_manifest.py
Each entry is pinned to a commit and carries the file's git blob hash.
"""
import hashlib
import json
import re
import urllib.parse
import urllib.request
from pathlib import Path

REPOS = {
    "salamander": ("sfzinstruments/SalamanderGrandPiano", "3382bf9496bba2486f5ab0de55a264d1dfc38404"),
    "wurli": ("sfzinstruments/GregSullivan.E-Pianos", "8c3e581acda3594b553948ff0222d4f84a698376"),
    "vsco": ("sgossner/VSCO-2-CE", "440300901dfe9275fd84e0b7763af1f8443ae62e"),
    "drums": ("sfzinstruments/virtuosity_drums", "9f04cf9a734527edfbb0a4eee1f674e45bbf71bc"),
    "cello": ("sfzinstruments/karoryfer-bigcat.cello", "6fd75fbfc1dbb3109bf26220ba1adea46188a18b"),
    "guitar": ("freepats/spanish-classical-guitar", "6f4eb1b092acc88f5448cea1a0001bd07b971af8"),
    "gm": ("sfzinstruments/Discord-SFZ-GM-Bank", "7a9c478fe331f94f246d33332f0adedb25bbbe27"),
    "tabla": ("sonic-pi-net/sonic-pi", "938f04141868bb4a8cdaa1abac4a2763fe3543e7"),
    "brushes": ("sfzinstruments/karoryfer.swirly-drums", "c40dafe0011cb2e54c0c220ff0fa308a11fc60f5"),
}
# Joseph Sardin's music box comes as one release zip (CC0).
MUSICBOX_ZIP = ("https://github.com/iamkaf/music-library/releases/download/samples-a6e5e9f9a048/"
                "sardin-music-box--01-of-01--cdcee7b9dc4643c4.zip")
MUSICBOX_SHA256 = "cdcee7b9dc4643c40031f3574a48dd6355ad00718ced97cf00ef33fab8027360"
MUSICBOX_MAP = ("https://raw.githubusercontent.com/iamkaf/music-library/"
                "a771ef1bf906292558d0716ec32b652795d3f5ff/maps/sardin-music-box.sfz")


def fetch(url: str) -> bytes:
    for attempt in range(5):
        try:
            with urllib.request.urlopen(url, timeout=30) as response:
                return response.read()
        except OSError:
            if attempt == 4:
                raise
    raise AssertionError


def tree(repo: str) -> dict:
    name, commit = REPOS[repo]
    data = json.loads(fetch(f"https://api.github.com/repos/{name}/git/trees/{commit}?recursive=1"))
    assert not data["truncated"]
    return {t["path"]: t for t in data["tree"] if t["type"] == "blob"}


def midi(name: str) -> int:
    letter, sharp, octave = re.fullmatch(r"([A-G])(#?)(\d)", name).groups()
    return 12 * (int(octave) + 1) + {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}[letter] + len(sharp)


def main():
    trees = {repo: tree(repo) for repo in REPOS}
    out = []

    def add(instrument, repo, path, key, layer=0.5, tune=0):
        blob = trees[repo][path]
        out.append({"instrument": instrument, "repo": repo, "path": path, "key": key,
                    "layer": layer, "tune": tune, "size": blob["size"], "sha": blob["sha"]})

    def matching(repo, pattern):
        for path in sorted(trees[repo]):
            found = re.fullmatch(pattern, path)
            if found:
                yield path, found

    for layer, level in ((4, 0.25), (8, 0.5), (12, 0.75)):
        for path, m in matching("salamander", rf"Samples/([A-G]#?\d)v{layer}\.flac"):
            if 33 <= midi(m[1]) <= 96:
                add("piano", "salamander", path, midi(m[1]), level)

    name, commit = REPOS["wurli"]
    sfz = fetch(f"https://raw.githubusercontent.com/{name}/{commit}/Wurlitzer%20EP200/Wurlitzer%20EP200.sfz").decode()
    group = None
    for line in sfz.splitlines():
        if line.startswith("group_label="):
            group = line.split("=")[1].strip()
        if line.startswith("<region>") and group in ("mp", "f"):
            fields = dict(re.findall(r"(\w+)=(\S+)", line))
            path = "Wurlitzer EP200/Samples/" + fields["sample"].replace("$EXT", "flac")
            key = int(fields["pitch_keycenter"])
            level = {"mp": 0.4, "f": 0.7}[group]
            if not any(e["instrument"] == "epiano" and e["path"] == path and e["layer"] == level for e in out):
                add("epiano", "wurli", path, key, level, int(fields.get("tune", 0)))

    for path, m in matching("vsco", r"Strings/Solo Violin/Arco Vib/LLVln_ArcoVib_([A-G]#?\d)_p\.wav"):
        add("violin", "vsco", path, midi(m[1]))
    for path, m in matching("vsco", r"Strings/Violin Section/susVib/VlnEns_susVib_([A-G]#?\d)_v1\.wav"):
        add("strings", "vsco", path, midi(m[1]))
    for path, m in matching("vsco", r"Strings/Cello Section/susvib/susvib_([A-G]#?\d)_v1_1\.wav"):
        add("cellos", "vsco", path, midi(m[1]))
    for path, m in matching("vsco", r"Strings/Solo Contrabass/Pizz/BKCtbss_Pizz_([A-G]#?\d)_v1_rr1\.wav"):
        add("bass", "vsco", path, midi(m[1]))
    harp = sorted(matching("vsco", r"Strings/Harp/KSHarp_([A-G]#?\d)_\w+\.wav"), key=lambda p: midi(p[1][1]))
    for path, m in harp[::2]:
        add("harp", "vsco", path, midi(m[1]))
    for path, m in matching("vsco", r"Percussion/Glock/glock_medium_([A-G]#?\d)\.wav"):
        add("glock", "vsco", path, midi(m[1]))

    drums = {
        "kick": [f"kick/lofi_kick_snon_vl{v}_rr{r}" for v in (2, 3) for r in (1, 2)],
        "snare": [f"snare/lofi_snare_center_vl{v}" for v in (10, 17, 24)],
        "rim": [f"snare/lofi_snare_crossstick_vl{v}" for v in (8, 11)],
        "hat": [f"hh/lofi_hh_closed_vl{v}_rr{r}" for v in (2, 3) for r in (1, 2, 3)],
        "hat_open": ["hh/lofi_hh_half_vl2_rr1", "hh/lofi_hh_half_vl2_rr2"],
    }
    for hit, names in drums.items():
        for stem in names:
            add("drums", "drums", f"Samples/lofi/{stem}.flac", hit)

    # ---------------------------------------------------------- orchestra and keys
    for path, m in matching("vsco", r"Keys/Upright Nr1/UR1_([CG]\d)_(pp|mf)_RR2\.wav"):
        if 36 <= midi(m[1]) <= 96:
            add("upright", "vsco", path, midi(m[1]), {"pp": 0.3, "mf": 0.6}[m[2]])
    have = {(e["key"], e["layer"]) for e in out if e["instrument"] == "upright"}
    for path, m in matching("vsco", r"Keys/Upright Nr1/UR1_([CG]\d)_(pp|mf)_RR1\.wav"):
        key, layer = midi(m[1]), {"pp": 0.3, "mf": 0.6}[m[2]]
        if 36 <= key <= 96 and (key, layer) not in have:
            add("upright", "vsco", path, key, layer)
    for path, m in matching("vsco", r"Percussion/Marimba/Marimba_hit_Outrigger_([A-G]#?\d)_loud_01\.wav"):
        add("marimba", "vsco", path, midi(m[1]))
    organ = list(matching("vsco", r"Keys/Organ/Quiet/NT5_Man3Quiet_(\d+)_rr1\.wav"))
    for path, m in organ[::2]:
        add("organ", "vsco", path, int(m[1]) - 86)
    for instrument, pattern in [
        ("flute", r"Woodwinds/Flute/susvib/LDFlute_susvib_([A-G]#?\d)_v1_1\.wav"),
        ("oboe", r"Woodwinds/Oboe/Vib/Oboe_Vib_([A-G]#?\d)_v1_Main\.wav"),
        ("clarinet", r"Woodwinds/Clarinet/susLong/DCClar_susLong_([A-G]#?\d)_v2_rr1_sum\.wav"),
        ("bassoon", r"Woodwinds/Bassoon/sus/PSBassoon_([A-G]#?\d)_v1_1\.wav"),
        ("horn", r"Brass/F Horn/sus/MOHorn_sus_([A-G]#?\d)_v1_1\.wav"),
    ]:
        for path, m in matching("vsco", pattern):
            # One file is named a semitone higher than it plays.
            add(instrument, "vsco", path, midi(m[1]) - path.endswith("susLong_F#5_v2_rr1_sum.wav"))
    # The five drums' names carry no pitch; these were read from their spectra.
    for number, pitch in enumerate([41.46, 46.86, 49.5, 52.42, 54.55], 1):
        path = f"Percussion/Timpani/Timpani{number}_Hit_v3_rr1_Sum.wav"
        add("timpani", "vsco", path, round(pitch), tune=round((round(pitch) - pitch) * 100))

    # ------------------------------------------------------- cello, guitar, sitar
    for path, m in matching("cello", r"Samples/sus/(C|Eb|Gb|A)([1-4])_mf_d\.wav"):
        add("solocello", "cello", path, 12 * (int(m[2]) + 1) + {"C": 0, "Eb": 3, "Gb": 6, "A": 9}[m[1]])
    guitar = sorted(matching("guitar", r"samples/([A-G]#?\d)\.flac"), key=lambda p: midi(p[1][1]))
    for path, m in [g for g in guitar[::2] if midi(g[1][1]) >= 38]:  # a guitar goes no lower
        add("guitar", "guitar", path, midi(m[1]))
    folder = "Discord GM/Melodic/105-Sitar/"
    name, commit = REPOS["gm"]
    sfz = fetch(f"https://raw.githubusercontent.com/{name}/{commit}/{urllib.parse.quote(folder + 'Sitar.sfz')}").decode()
    for key, sample in re.findall(r"pitch_keycenter=([a-g]#?\d) .*?sample=(Str\d+\.flac)", sfz):
        note = midi(key.upper())
        if not any(e["path"] == folder + sample for e in out):
            add("sitar", "gm", folder + sample, note)

    # ------------------------------------------------------------------- drums
    for path, m in matching("tabla", r"etc/samples/tabla_(\w+)\.flac"):
        add("tabla", "tabla", path, m[1])
    brush = {
        "brush": [f"snare_main/snare_hit_vl{v}_rr{r}_top" for v in (3, 6, 9) for r in (1, 2)],
        "stir": [f"snare_stir/stir_dl2_rr{r}" for r in (1, 2)],
        "ride": [f"ride/ride_vl{v}_rr{r}" for v in (4, 7) for r in (1, 2)],
        "chick": [f"hat_foot/hh_foot_vl5_rr{r}" for r in (1, 2)],
    }
    for hit, names in brush.items():
        for stem in names:
            add("brushes", "brushes", f"Samples/{stem}.wav", hit)

    box = fetch(MUSICBOX_MAP).decode()
    for key, tune, sample in re.findall(r"pitch_keycenter=(\d+) tune=(-?\d+) .*?sample=(\S+)", box):
        out.append({"instrument": "musicbox", "repo": "musicbox", "path": sample, "key": int(key), "layer": 0.5,
                    "tune": int(tune), "size": 320_000, "sha": hashlib.sha1(f"{MUSICBOX_SHA256}/{sample}".encode()).hexdigest()})

    repos = {k: {"name": n, "commit": c} for k, (n, c) in REPOS.items()}
    repos["musicbox"] = {"zip": MUSICBOX_ZIP, "sha256": MUSICBOX_SHA256}
    target = Path(__file__).with_name("manifest.json")
    target.write_text(json.dumps({"repos": repos, "files": out}, indent=1))
    print(len(out), "files,", round(sum(e["size"] for e in out) / 1e6, 1), "MB")


if __name__ == "__main__":
    main()
