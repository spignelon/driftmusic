// Shuffle: which styles take part, and which of them comes next.
import { STYLES, GROUPS } from "../engine/styles.js";

const groupOf = (id: string): string => (STYLES as Record<string, { group: string }>)[id].group;
const IDS = Object.keys(STYLES);

// Whole groups are kept by name, so a style that joins such a group later takes part by itself.
export interface Choice { groups: string[]; styles: string[] }
export interface Shuffle extends Choice {
  on: boolean;
  played: string[]; // in this round, the newest last
}

export const everything = (): Choice => ({ groups: [...GROUPS], styles: [] });
export const chosen = ({ groups, styles }: Choice) => IDS.filter(id => groups.includes(groupOf(id)) || styles.includes(id));

export function choose(choice: Choice, ids: string[], on: boolean): Choice {
  const before = chosen(choice), picked = IDS.filter(id => (ids.includes(id) ? on : before.includes(id)));
  const groups = (GROUPS as string[]).filter(group => IDS.every(id => groupOf(id) !== group || picked.includes(id)));
  return { groups, styles: picked.filter(id => !groups.includes(groupOf(id))) };
}

// One that has not had its turn in this round; never the current one again, unless it is the only one.
export function draw(from: string[], played: string[], current: string, random = Math.random): string | null {
  const others = from.filter(id => id !== current), fresh = others.filter(id => !played.includes(id));
  const pool = fresh.length ? fresh : others.length ? others : from;
  return pool[Math.floor(random() * pool.length)] ?? null;
}

// Notes that a style has its turn. When all have had one, a new round begins.
export const turn = (from: string[], played: string[], id: string) =>
  [...(from.every(other => played.includes(other)) ? [] : played.filter(other => other !== id)), id];
