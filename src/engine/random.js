// Seeded random streams and streaming 1/f ("pink") noise.

export const newSeed = () => {
  const [a, b] = crypto.getRandomValues(new Uint32Array(2));
  return (a % 65536) * 2 ** 32 + b; // 48 bits
};

function hash(text) {
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193);
    h2 = Math.imul(h2 ^ c, 0x85ebca6b) ^ (h2 >>> 13);
  }
  return [h1 >>> 0, h2 >>> 0, (h1 ^ 0x9e3779b9) >>> 0, (h2 ^ 0x243f6a88) >>> 0];
}

export class Random {
  constructor(key) {
    this.s = hash(String(key));
    for (let i = 0; i < 15; i++) this.random();
  }
  random() { // sfc32
    const s = this.s;
    const t = (((s[0] + s[1]) | 0) + s[3]) | 0;
    s[3] = (s[3] + 1) | 0;
    s[0] = s[1] ^ (s[1] >>> 9);
    s[1] = (s[2] + (s[2] << 3)) | 0;
    s[2] = (((s[2] << 21) | (s[2] >>> 11)) + t) | 0;
    return (t >>> 0) / 4294967296;
  }
  uniform(a, b) { return a + (b - a) * this.random(); }
  below(n) { return Math.floor(this.random() * n); }
  int(a, b) { return a + this.below(b - a + 1); }
  choice(list) { return list[this.below(list.length)]; }
  weighted(list, weights) {
    let r = this.random() * weights.reduce((a, b) => a + b, 0);
    for (let i = 0; i < list.length; i++) if ((r -= weights[i]) < 0) return list[i];
    return list[list.length - 1];
  }
  gauss(mean, deviation) {
    const u = 1 - this.random(), v = this.random();
    return mean + deviation * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }
}

export const stream = (seed, name) => new Random(`${seed}:${name}`);

// Voss-McCartney: row k is redrawn every 2^(k+1) steps.
export class Pink {
  constructor(rng, octaves = 6) {
    this.rng = rng;
    this.rows = Array.from({ length: octaves }, () => rng.uniform(-1, 1));
    this.count = 0;
  }
  next() {
    this.count++;
    this.changed = -1; // which row was redrawn, for the live view
    const bit = 31 - Math.clz32(this.count & -this.count);
    if (bit < this.rows.length) this.rows[(this.changed = bit)] = this.rng.uniform(-1, 1);
    const total = this.rows.reduce((a, b) => a + b, 0) + this.rng.uniform(-1, 1);
    return (this.value = Math.max(-1, Math.min(1, total / (2 * Math.sqrt((this.rows.length + 1) / 3)))));
  }
}
