// The styles as data.
const fx = (reverb, mix, lowpass, gain, extra = {}) => ({ reverb, mix, lowpass, gain, wobble: 0, crackle: 0, drive: 0, rain: 0, ...extra });
// bar: length of a bar in 16th-note steps. strong: spacing of the strong beats.
const base = { chordSize: 4, melody: "piano", range: [64, 86], density: 0.4, grid: 2, bar: 16, strong: 8,
  instruments: ["piano"] };
const style = options => ({ ...base, kind: "song", ...options });
const MIXED = ["major", "aeolian", "dorian"];

export const GROUPS = ["Calm", "Piano", "Beats", "Strings and winds", "World"];

export const STYLES = {
  // ------------------------------------------------------------------- calm
  ambient: style({ title: "Ambient", group: "Calm", kind: "loops", tempo: [60, 60], modes: ["lydian", "major", "mixolydian", "dorian"],
    instruments: ["strings", "cellos", "harp", "glock", "piano"], fx: fx(4.5, 0.5, 7000, 3.0) }),
  sleep: style({ title: "Sleep", group: "Calm", tempo: [44, 52], modes: ["major", "lydian"], range: [60, 77], density: 0.2,
    grid: 4, instruments: ["piano", "strings", "organ"], fx: fx(4.0, 0.42, 3800, 2.1, { strings: 0.02 }) }),
  focus: style({ title: "Deep focus", group: "Calm", tempo: [70, 82], modes: ["dorian", "major", "mixolydian", "lydian"],
    melody: "epiano", range: [65, 84], density: 0.22, instruments: ["epiano", "marimba", "strings"],
    fx: fx(2.4, 0.28, 8000, 2.9) }),
  musicbox: style({ title: "Music box", group: "Calm", tempo: [62, 76], modes: ["major", "lydian"], melody: "musicbox",
    range: [72, 92], density: 0.4, instruments: ["musicbox", "harp"], fx: fx(2.6, 0.3, 11000, 3.4) }),
  meditation: style({ title: "Meditation (raga)", group: "Calm", kind: "raga", tempo: [50, 60], modes: ["bhupali"],
    ragas: ["bhupali", "durga", "malkauns", "yaman"], instruments: ["flute", "tanpura"], fx: fx(4.5, 0.45, 8000, 4.0) }),
  // ------------------------------------------------------------------ piano
  piano: style({ title: "Solo piano", group: "Piano", tempo: [62, 80], modes: ["major", "aeolian", "lydian", "dorian"],
    range: [64, 88], density: 0.45, fx: fx(2.2, 0.22, 12000, 1.85, { strings: 0.02 }) }),
  nocturne: style({ title: "Nocturne (Chopin-inspired)", group: "Piano", tempo: [56, 72], modes: MIXED,
    range: [67, 91], density: 0.34, fx: fx(2.6, 0.26, 11000, 2.0, { strings: 0.02 }) }),
  sonata: style({ title: "Sonata (Beethoven-inspired)", group: "Piano", tempo: [78, 100], modes: ["aeolian", "major"], chordSize: 3,
    range: [62, 86], density: 0.5, fx: fx(1.8, 0.18, 13000, 1.45, { strings: 0.02 }) }),
  journey: style({ title: "Piano journey (all three)", group: "Piano", tempo: [66, 80], modes: ["major", "aeolian", "dorian", "lydian"],
    range: [64, 89], fx: fx(2.2, 0.22, 12000, 1.7, { strings: 0.02 }) }),
  waltz: style({ title: "Waltz", group: "Piano", tempo: [96, 132], modes: ["major", "aeolian"], melody: "upright",
    range: [65, 86], density: 0.5, bar: 12, strong: 12, instruments: ["upright", "strings"], fx: fx(2.0, 0.22, 11000, 3.8, { strings: 0.02 }) }),
  elpiano: style({ title: "Electric piano", group: "Piano", tempo: [60, 74], modes: ["major", "dorian"], chordSize: 5,
    melody: "epiano", range: [67, 86], density: 0.35, instruments: ["epiano", "bass"], fx: fx(2.2, 0.26, 7000, 2.0, { wobble: 0.2 }) }),
  // ------------------------------------------------------------------ beats
  lofi: style({ title: "Lofi beats", group: "Beats", kind: "tracks", tempo: [68, 86], modes: ["major", "dorian", "aeolian"], chordSize: 5,
    melody: "epiano", range: [67, 86], density: 0.35, instruments: ["epiano", "piano", "guitar", "sub", "drums", "glock"],
    fx: fx(1.6, 0.24, 3600, 1.45, { wobble: 0.55, crackle: 0.3, drive: 2, rain: 1, soft: 1, duck: 0.22 }) }),
  jazz: style({ title: "Jazz trio", group: "Beats", kind: "jazz", tempo: [88, 132], modes: ["major", "dorian"], chordSize: 5,
    range: [64, 84], density: 0.45, instruments: ["piano", "bass", "brushes"], fx: fx(1.3, 0.16, 11000, 1.7) }),
  synthwave: style({ title: "Synthwave", group: "Beats", kind: "synth", tempo: [84, 104], modes: ["aeolian", "dorian"], chordSize: 4,
    melody: "synlead", range: [64, 84], density: 0.32, instruments: ["pad", "arp", "sbass", "synlead", "edrums"],
    fx: fx(2.4, 0.24, 9000, 1.8) }),
  chiptune: style({ title: "Chiptune", group: "Beats", kind: "chip", tempo: [104, 134], modes: ["major", "mixolydian", "dorian"],
    chordSize: 3, melody: "square", range: [67, 88], density: 0.5,
    instruments: ["square", "pulse", "triangle", "chipdrums"], fx: fx(0.6, 0.08, 12000, 1.4) }),
  // ------------------------------------------------------- strings and winds
  strings: style({ title: "Strings and violin", group: "Strings and winds", tempo: [52, 66], modes: ["aeolian", "dorian", "major"],
    melody: "violin", range: [62, 84], density: 0.2, grid: 4,
    instruments: ["violin", "strings", "cellos", "bass", "harp"], fx: fx(2.8, 0.3, 9000, 2.0) }),
  guitar: style({ title: "Acoustic guitar", group: "Strings and winds", tempo: [66, 86], modes: ["major", "dorian", "aeolian"],
    melody: "guitar", range: [62, 81], density: 0.34, instruments: ["guitar"], fx: fx(1.8, 0.2, 11000, 2.4) }),
  cello: style({ title: "Cello", group: "Strings and winds", tempo: [52, 68], modes: MIXED, melody: "solocello",
    range: [48, 69], density: 0.22, grid: 4, instruments: ["solocello", "piano", "harp"], fx: fx(2.8, 0.28, 9000, 3.5, { strings: 0.02 }) }),
  chamber: style({ title: "Chamber orchestra", group: "Strings and winds", tempo: [60, 84], modes: ["major", "aeolian", "lydian"],
    melody: "flute", range: [65, 86], density: 0.28,
    instruments: ["flute", "oboe", "clarinet", "bassoon", "horn", "strings", "cellos", "bass", "timpani"],
    fx: fx(2.8, 0.28, 10000, 2.7) }),
  // ------------------------------------------------------------------ world
  indian: style({ title: "Indian classical", group: "World", kind: "raga", tempo: [66, 96], modes: ["yaman"],
    ragas: ["yaman", "bhupali", "durga", "desh", "malkauns", "bhairavi"],
    instruments: ["sitar", "flute", "tanpura", "tabla"], fx: fx(2.6, 0.24, 11000, 2.9) }),
};
