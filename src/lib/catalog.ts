// What the interface needs to know about each style, on top of the engine's table.
import { STYLES, GROUPS } from "../engine/styles.js";

const LOOKS: Record<string, [hue: number, line: string]> = {
  ambient: [205, "Slow drifting pads with no beat"],
  sleep: [240, "Very soft, very slow, low and warm"],
  focus: [165, "Steady patterns that stay out of the way"],
  musicbox: [320, "High, simple lullaby tunes"],
  meditation: [28, "Flute over a tanpura drone"],
  piano: [220, "Grand piano, flowing and calm"],
  nocturne: [262, "Singing right hand, Chopin-inspired"],
  sonata: [350, "Bolder and driving, Beethoven-inspired"],
  journey: [285, "Moves between flowing, nocturne and sonata"],
  waltz: [335, "Three in a bar, upright piano"],
  elpiano: [42, "Slow electric piano ballads"],
  lofi: [272, "Dusty drums, soft keys, sub bass"],
  jazz: [36, "Piano, bass and brushes"],
  synthwave: [308, "Night-drive synths and arpeggios"],
  chiptune: [135, "Bright 8-bit hooks"],
  strings: [12, "Violin over a string section"],
  guitar: [30, "Fingerpicked classical guitar"],
  cello: [18, "Long singing cello lines"],
  chamber: [190, "Winds and strings share the tune"],
  indian: [20, "Raga with sitar, flute and tabla"],
};

export interface Style {
  id: string;
  title: string;
  group: string;
  line: string;
  hue: number;
  instruments: string[];
}

export const CATALOG: Style[] = Object.entries(STYLES as Record<string, any>).map(([id, s]) => ({
  id, title: s.title, group: s.group, instruments: s.instruments,
  hue: LOOKS[id]?.[0] ?? 230, line: LOOKS[id]?.[1] ?? "",
}));
export const BY_ID = Object.fromEntries(CATALOG.map(s => [s.id, s]));
export const shortTitle = (id: string) => BY_ID[id].title.replace(/ \(.*/, "");
export const GROUPED = (GROUPS as string[]).map(group => ({ group, styles: CATALOG.filter(s => s.group === group) }));

const INSTRUMENTS: Record<string, string> = {
  piano: "Grand piano", epiano: "Electric piano", violin: "Violin", strings: "String section", cellos: "Cellos",
  bass: "Double bass", harp: "Harp", glock: "Glockenspiel", drums: "Drums", sub: "Sub bass",
  upright: "Upright piano", marimba: "Marimba", organ: "Organ", flute: "Flute", oboe: "Oboe", clarinet: "Clarinet",
  bassoon: "Bassoon", horn: "French horn", timpani: "Timpani", solocello: "Solo cello", guitar: "Guitar",
  sitar: "Sitar", tanpura: "Tanpura", musicbox: "Music box", pad: "Synth pad", arp: "Arpeggio", sbass: "Synth bass",
  synlead: "Synth lead", square: "Square lead", pulse: "Pulse wave", triangle: "Triangle bass",
  tabla: "Tabla", brushes: "Brushes", edrums: "Electronic drums", chipdrums: "8-bit drums",
};
export const instrumentName = (id: string) => INSTRUMENTS[id] ?? id;

export const AMBIENCE_NAMES: Record<string, string> = {
  rain: "Rain", vinyl: "Vinyl crackle", waves: "Ocean waves", wind: "Wind", fire: "Fireplace", birds: "Birds",
};

export const CHANGE_MINUTES = [0, 1, 2, 3, 4, 5, 7, 10, 15, 20, 30, 45, 60]; // 0 is Auto
export const SHUFFLE_MINUTES = 5; // for shuffle in the Auto position, where nothing else would end a tune
export const INTENSITIES = [{ value: -0.4, label: "Smooth" }, { value: 0, label: "Balanced" }, { value: 0.4, label: "Intense" }];
