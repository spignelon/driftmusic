# Contributing

Issues and pull requests are welcome. Please run `npm test`, `npm run check` and
`npm run test:browser` before sending one.

## Add or change a style

1. Add its entry to `src/engine/styles.js`.
2. Write how it makes bars in `src/engine/styles/` (`song.js` for most).
3. Give it a colour and a one-line description in `src/lib/catalog.ts`.
4. Run `npm run melody`, then listen. The score catches wrong notes and dull
   patterns; only listening tells whether it is good.
5. Add its id to `tests/browser/styles.ts`.

## Add an instrument

Only openly licensed recordings (CC0 or CC BY), pinned to a commit.

1. Add the source in `tools/make_manifest.py` and run `python3 tools/make_manifest.py`.
2. Set its length in `tools/samples.py`, then check tuning with
   `uv run tools/check_pitch.py <name>`.
3. `uv run tools/export_web_samples.py`
4. Add its voice in `src/engine/player.js`, its name in `src/lib/catalog.ts`,
   and credit it in `public/CREDITS.md`.

The sample tools need [uv](https://docs.astral.sh/uv/).
