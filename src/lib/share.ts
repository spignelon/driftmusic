// A tune is fully described by its style, seed and intensity, so a link can carry it.
export interface Shared { style: string; seed: number; energy: number }

export const toHash = ({ style, seed, energy }: Shared) => `#style=${style}&seed=${seed}&energy=${energy}`;

export function fromHash(hash: string, known: (style: string) => boolean): Shared | null {
  const q = new URLSearchParams(hash.replace(/^#/, ""));
  const style = q.get("style") ?? "", seed = Number(q.get("seed")), energy = Number(q.get("energy") ?? 0);
  if (!known(style) || !Number.isSafeInteger(seed) || seed < 0 || !q.get("seed")) return null;
  return { style, seed, energy: Number.isFinite(energy) ? Math.max(-0.4, Math.min(0.4, energy)) : 0 };
}
