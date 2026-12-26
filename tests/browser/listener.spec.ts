// A simulated listener. The real session runs on a clock that the test moves, with stand-in recordings,
// so hours of listening take seconds. The rules are checked after everything the listener does.
import { test, expect, type Page } from "@playwright/test";

test.skip(({ browserName, isMobile }) => browserName !== "chromium" || isMobile, "logic only, one engine is enough");
test.setTimeout(120_000);

// Runs in the page, before the site does.
function world(seed: number) {
  const w = window as any;
  let state = seed;
  w.random = Math.random = () => { // repeatable
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  w.requestAnimationFrame = () => 0; // the visuals would use up random numbers at their own pace
  const net = (w.net = { online: true, broken: new Set<string>(), saved: new Set<string>() });
  let clock = 0;
  w.AudioContext = class extends OfflineAudioContext {
    constructor() {
      super(2, 1, 8000);
      let state = "running";
      clock = 0;
      Object.defineProperties(this, { currentTime: { get: () => clock }, state: { get: () => state } });
      Object.assign(this, { resume: async () => { state = "running"; }, suspend: async () => { state = "suspended"; }, close: async () => { state = "closed"; } });
    }
    async decodeAudioData() {
      const buffer = this.createBuffer(1, 800, 8000);
      buffer.getChannelData(0).fill(0.1);
      return buffer;
    }
  };
  Object.defineProperty(navigator, "onLine", { get: () => net.online });
  Object.defineProperty(window, "caches", { value: { open: async () => ({ keys: async () => [...net.saved].map(file => new Request(file)) }) } });
  const real = window.fetch;
  let manifest: Promise<string>;
  window.fetch = async (input: any, init?: any) => {
    const path = new URL(input.url ?? input, location.href).pathname;
    if (path === "/samples/manifest.json") return new Response(await (manifest ??= real(path).then(r => r.text())));
    if (!path.endsWith(".mp3")) return real(input, init);
    if ((!net.online && !net.saved.has(path)) || net.broken.has(path)) throw new TypeError("no connection");
    return new Response(new ArrayBuffer(8), { headers: { "content-type": "audio/mpeg" } });
  };

  w.enter = async () => {
    const load = (path: string) => import(/* @vite-ignore */ path);
    const { session } = await load("/src/lib/app.ts"), { STYLES } = await load("/src/engine/styles.js");
    const manifest = await (await fetch("/samples/manifest.json")).json();
    const channel = new MessageChannel(), waiting: (() => void)[] = [];
    channel.port1.onmessage = () => waiting.shift()!();
    const turn = () => new Promise<void>(done => { waiting.push(done); channel.port2.postMessage(0); });
    const settle = async () => {
      for (let calm = 0, i = 0; calm < 40 && i < 5000; i++) { await turn(); calm = session.loading ? 0 : calm + 1; }
    };
    const heard: { style: string; seed: number; at: number }[] = [];
    const note = () => {
      const now = session.now;
      if (now && now.seed !== heard.at(-1)?.seed) heard.push({ ...now, at: clock });
    };
    const run = async (seconds: number) => {
      for (let i = 0; i < seconds * 2; i++) { if (!session.paused) clock += 0.5; session.tick(); note(); await turn(); }
    };
    const files = (id: string): string[] => STYLES[id].instruments.flatMap((name: string) => (manifest[name] ?? []).map((e: any) => `/samples/${e.file}`));
    const pick = <T,>(list: T[]) => list[Math.floor(w.random() * list.length)];
    return { session, ids: Object.keys(STYLES), STYLES, settle, run, heard, files, pick, net, time: () => clock };
  };
}

async function visit(page: Page, seed: number) {
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.addInitScript(world, seed);
  await page.goto("/");
  return errors;
}

test("a round starts with whatever is playing, and has every ticked style once", async ({ page }) => {
  const errors = await visit(page, 1);
  const problems = await page.evaluate(async () => {
    const { session, ids, settle, run, heard, pick } = await (window as any).enter(), problems: string[] = [];
    for (const start of ["silence", "a ticked style", "another style", "after a stop"]) for (const size of [2, 3, 6]) {
      session.stop();
      session.setShuffle(false);
      const chosen: string[] = [];
      while (chosen.length < size) { const id = pick(ids); if (!chosen.includes(id)) chosen.push(id); }
      const shown = start === "another style" ? ids.find((id: string) => !chosen.includes(id)) : chosen[0];
      session.settings.style = shown;
      if (start !== "silence") { await session.selectStyle(shown); await settle(); await run(2); }
      if (start === "after a stop") session.stop();
      session.choose(ids, false);
      session.choose(chosen, true);
      session.setShuffle(true);
      heard.length = 0;
      if (session.playing) await run(1); else { await session.start(); await settle(); await run(2); }
      const counted = start === "another style" ? 1 : 0; // it is not one of the round
      while (heard.length < size + counted) { session.changeTune(); await settle(); await run(10); }
      const round = heard.slice(counted).map((h: any) => h.style);
      if (round.slice().sort().join() !== chosen.slice().sort().join()) problems.push(`${start}, ${size}: ticked ${chosen}, heard ${round}`);
    }
    return problems;
  });
  expect(problems).toEqual([]);
  expect(errors).toEqual([]);
});

test("every way of failing to load is got over as soon as loading works again", async ({ page }) => {
  const errors = await visit(page, 2);
  const problems = await page.evaluate(async () => {
    const { session, ids, settle, run, files, net } = await (window as any).enter(), problems: string[] = [];
    const chosen = ["waltz", "elpiano", "guitar"];
    for (const shuffle of [true, false]) for (const trouble of ["offline", "offline but unnoticed", "missing files"]) for (const when of ["play", "change", "timer", "pick"]) {
      const name = `${shuffle ? "shuffle" : "one style"}, ${trouble}, ${when}`, expect = (ok: boolean, what: string) => ok || problems.push(`${name}: ${what}`);
      session.stop();
      session.setShuffle(false);
      await session.selectStyle("synthwave"); await settle(); // needs no recordings, so none stay in memory
      session.stop();
      session.settings.style = "waltz";
      session.setChangeIndex(1);
      session.choose(ids, false);
      session.choose(chosen, true);
      session.setShuffle(shuffle);
      if (when !== "play") { await session.start(); await settle(); await run(5); }
      // Trouble begins.
      if (trouble === "offline") net.online = false;
      net.broken = new Set(ids.flatMap(files));
      if (when === "play") {
        await session.start(); await settle();
        expect(!session.playing && !!session.notice, "says that it cannot play");
      } else {
        const before = session.now.seed;
        if (when === "change") session.changeTune();
        if (when === "pick") await session.selectStyle("jazz");
        await settle(); await run(when === "timer" ? 90 : 10);
        expect(session.playing && !!session.now, "the music goes on");
        if (when !== "pick") expect(session.now.seed !== before, "a new tune comes all the same");
        expect(session.settings.style === session.now.style, "the style shown is the one heard");
      }
      expect(session.loading === "", "nothing says that it is loading");
      // And ends.
      net.online = true;
      net.broken = new Set();
      if (session.playing) session.changeTune(); else await session.start();
      await settle(); await run(10);
      expect(session.playing && !!session.now, "plays again");
      if (shuffle) for (let i = 0; i < 2; i++) {
        const last = session.now.style, next = session.upNext;
        session.changeTune(); await settle(); await run(10);
        expect(session.now.style !== last && session.now.style === next, `goes on shuffling (${last}, promised ${next}, heard ${session.now.style})`);
      }
    }
    return problems;
  });
  expect(problems).toEqual([]);
  expect(errors).toEqual([]);
});

const FIRST = Number(process.env.SEED ?? 1); // another number searches elsewhere
for (let seed = FIRST; seed < FIRST + 6; seed++) test(`whatever the listener does, the rules hold (${seed})`, async ({ page }) => {
  const errors = await visit(page, 1000 + seed);
  const { problems, log } = await page.evaluate(async () => {
    const { session, ids, STYLES, settle, run, heard, files, pick, net } = await (window as any).enter();
    const random = (window as any).random, problems: string[] = [], log: string[] = [];
    const groups = [...new Set(ids.map((id: string) => STYLES[id].group))];
    const loads = (id: string) => files(id).every((f: string) => (net.online || net.saved.has(f)) && !net.broken.has(f));
    const actions: Record<string, () => unknown> = {
      play: () => session.start(),
      stop: () => session.stop(),
      pause: () => session.togglePause(),
      change: () => session.changeTune(),
      "change twice": () => { session.changeTune(); return session.changeTune(); },
      shuffle: () => session.setShuffle(!session.settings.shuffle.on),
      "tick a style": () => session.choose([pick(ids)], random() < 0.5),
      "tick a group": () => { const group = pick(groups); session.choose(ids.filter((id: string) => STYLES[id].group === group), random() < 0.6); },
      "tick none": () => session.choose(ids, false),
      "pick a style": () => session.selectStyle(pick(ids)),
      "pick two styles": () => { void session.selectStyle(pick(ids)); return session.selectStyle(pick(ids)); },
      link: () => session.openLink(`#style=${pick(ids)}&seed=${1 + Math.floor(random() * 1e6)}&energy=0`),
      timer: () => session.setChangeIndex(pick([0, 0, 1, 2, 5])),
      offline: () => { net.online = false; },
      online: () => { net.online = true; net.broken = new Set(); dispatchEvent(new Event("online")); },
      "a style breaks": () => files(pick(ids)).slice(0, 1).forEach((f: string) => net.broken.add(f)),
      "a style is saved": () => files(pick(ids)).forEach((f: string) => net.saved.add(f)),
      wait: () => run(pick([5, 30, 70, 200])),
    };
    for (let step = 0; step < 100 && !problems.length; step++) {
      const name = pick(Object.keys(actions)), wasPlaying = session.playing, wasPaused = session.paused, queued = session.queued;
      const before = session.now && { ...session.now }, next = session.upNext, shuffling = session.shuffling, chosen = [...session.chosen], tunes = heard.length;
      // Shuffle tries four styles at most, so it is sure to play only if no more than three cannot.
      const tried = chosen.filter(id => net.online || files(id).every((f: string) => net.saved.has(f)));
      const could = shuffling && !queued ? tried.some(loads) && tried.filter(id => !loads(id)).length < 4 : loads(queued?.style ?? session.settings.style);
      log.push(name);
      const check = (ok: boolean, what: string) => ok || problems.push(`step ${step}, ${name}: ${what}`);
      void actions[name]();
      await settle(); await run(10);

      check(session.loading === "", "still says that it is loading");
      if (["play", "change", "change twice"].includes(name) && !wasPlaying && could) check(session.playing && !!session.now, "does not play");
      if (name !== "stop" && wasPlaying && before && queued === null) check(session.playing, "the music stopped");
      if (session.playing) {
        check(!!session.now, "plays, but no tune is heard");
        if (session.now && !session.changing && session.queued === null) check(session.settings.style === session.now.style, `shows ${session.settings.style}, plays ${session.now.style}`);
      } else check(session.now === null, "stopped, but a tune is still shown");
      if (session.shuffling) {
        check(session.chosen.includes(session.upNext) || session.upNext === session.now?.style, `announces ${session.upNext}, which is not ticked`);
        if (name === "online") check(session.queued !== null || session.upNext !== session.settings.style || session.chosen.length === 1 || !session.chosen.some((id: string) => id !== session.upNext && loads(id)) , `announces ${session.upNext} again`);
      } else if (session.settings.shuffle.on === false) check(session.upNext === null, "announces a style without shuffle");
      if (name === "change" && before && !wasPaused && queued === null) {
        check(session.now.seed !== before.seed, "the tune did not change");
        if (!shuffling) check(session.now.style === before.style, "the style changed without shuffle");
        else if (loads(next)) check(session.now.style === next, `announced ${next}, played ${session.now.style}`);
        else check(chosen.includes(session.now.style) || session.now.style === before.style, `${session.now.style} is not ticked`);
      }
      if (name === "wait" && wasPlaying && !wasPaused && !shuffling)
        check(heard.slice(tunes).every((h: any) => h.style === before?.style), "the style changed without shuffle");
    }
    if (problems.length) log.push(JSON.stringify({ online: net.online, on: session.settings.shuffle.on, ticked: session.chosen, cannot: session.chosen.filter((id: string) => !loads(id)), shown: session.settings.style, next: session.upNext, says: session.notice }));
    return { problems, log: log.slice(-12) };
  });
  expect(problems, `after ${log.join(", ")}`).toEqual([]);
  expect(errors).toEqual([]);
});

test("a shared link plays exactly its tune, whatever happens before Play", async ({ page }) => {
  const errors = await visit(page, 4);
  const problems = await page.evaluate(async () => {
    const { session, ids, settle, run } = await (window as any).enter(), problems: string[] = [];
    for (const shuffle of [false, true]) for (const meanwhile of ["nothing", "change", "timer", "shuffle"]) {
      session.stop();
      session.setShuffle(false);
      session.choose(ids, true);
      session.setChangeIndex(1);
      session.setShuffle(shuffle);
      await session.selectStyle("waltz"); await settle(); await run(5);
      session.openLink("#style=jazz&seed=4321&energy=0");
      if (meanwhile === "change") { session.changeTune(); await settle(); await run(10); }
      if (meanwhile === "timer") await run(150);
      if (meanwhile === "shuffle") session.setShuffle(!shuffle);
      session.stop();
      await session.start(); await settle(); await run(2);
      const { style, seed } = session.now ?? {};
      if (style !== "jazz" || seed !== 4321) problems.push(`shuffle ${shuffle}, ${meanwhile}: ${style} ${seed}`);
    }
    return problems;
  });
  expect(problems).toEqual([]);
  expect(errors).toEqual([]);
});

test("the timer keeps its time for hours, and a round is never broken", async ({ page }) => {
  const errors = await visit(page, 3);
  const { gaps, styles, count } = await page.evaluate(async () => {
    const { session, ids, settle, run, heard } = await (window as any).enter(), gaps: Record<string, number[]> = {}, styles: string[][] = [];
    for (const [index, minutes] of [[0, 5], [1, 1]]) {
      session.stop();
      session.setShuffle(false);
      session.choose(ids, true);
      session.setChangeIndex(index);
      session.setShuffle(true);
      heard.length = 0;
      await session.start(); await settle();
      await run(minutes * 60 * 21);
      gaps[minutes] = heard.slice(1, 20).map((h: any, i: number) => h.at - heard[i].at);
      styles.push(heard.slice(0, 20).map((h: any) => h.style));
    }
    return { gaps, styles, count: ids.length };
  });
  for (const [minutes, list] of Object.entries(gaps)) for (const gap of list) expect(Math.abs(gap - Number(minutes) * 60)).toBeLessThan(6);
  for (const round of styles) expect(new Set(round).size).toBe(count);
  expect(errors).toEqual([]);
});
