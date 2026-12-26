// The listening session: audio graph, tune changes, timers and what is remembered.
import { Player, loadBanks, keepBanks, FADE, PAUSE } from "../engine/player.js";
import { Ambience } from "../engine/ambience.js";
import { newSeed } from "../engine/random.js";
import { BY_ID, CHANGE_MINUTES, SHUFFLE_MINUTES } from "./catalog";
import { load, save, type Tune } from "./storage";
import { fromHash, toHash } from "./share";
import { choose, chosen, draw, turn } from "./shuffle";
import { playable } from "./offline.svelte";
import { Keeper } from "./keeper";
import { shell } from "./shell";

const SLEEP_FADE = 60;
const PREPARE = 60; // seconds before a timed change to begin loading the next style
const NOT_SAVED = "You are offline and this style is not saved yet. Online, use Settings, Download for offline.";

export interface NoteSeen { time: number; pitch: number | string; instrument: string; velocity: number }
// For the live view: also how long it lasts and how the recording was bent to make it.
export interface NoteRolled extends NoteSeen { duration: number; from?: number; ratio: number; level: number; owner: number }

interface Loaded { style: string; banks: any }
interface Audio_ {
  ctx: AudioContext;
  keeper: Keeper;
  music: GainNode;
  sleep: GainNode;
  rest: GainNode;
  volume: GainNode;
  ambience: any;
  loaded?: Loaded;
  ready?: Loaded; // the style that shuffle plays next
  preparing?: boolean;
}

export class Session {
  settings = $state(load());
  playing = $state(false); // also while paused
  paused = $state(false);
  loading = $state("");
  notice = $state("");
  info = $state<any>({});
  now = $state<{ style: string; seed: number } | null>(null); // the tune being heard
  nextIn = $state<number | null>(null);
  upNext = $state<string | null>(null); // the style that shuffle has drawn
  changing = $state(false);
  sleepLeft = $state<number | null>(null);
  pomodoro = $state<{ phase: "work" | "rest"; left: number } | null>(null);
  queued = $state<{ style: string; seed: number } | null>(null); // the tune for the next Play (shared link, saved tune)

  notes: NoteSeen[] = []; // for the visual; read and drained by the stage
  roll: NoteRolled[] = []; // the last few seconds and what is queued
  #heardPlayer: any = null;

  #audio: Audio_ | null = null;
  #players: any[] = [];
  #changeAt = Infinity;
  #timer: ReturnType<typeof setInterval> | undefined;
  #generation = 0;
  #lastTick = 0;
  #sinceSave = 0;
  #sleepEnd = 0;
  #sleepFading = false;
  #phaseEnd = 0;
  #pausedAt = 0;

  get style() { return BY_ID[this.settings.style] ?? BY_ID.piano; }
  get heard() { return BY_ID[this.now?.style ?? this.settings.style] ?? this.style; }
  get changeMinutes() { return CHANGE_MINUTES[this.settings.changeIndex] || (this.shuffling ? SHUFFLE_MINUTES : 0); }
  chosen = $derived(chosen(this.settings.shuffle));
  get shuffling() { return this.settings.shuffle.on && this.chosen.length > 0; }
  get sounding() { return this.playing && !this.paused; }
  get time() { return this.#audio?.ctx.currentTime ?? 0; }

  constructor() {
    if (!Object.hasOwn(BY_ID, this.settings.style)) this.settings.style = "piano";
    this.#draw();
    this.openLink(location.hash);
    addEventListener("online", () => this.#reconsider());
  }

  save() { save($state.snapshot(this.settings)); }

  openLink(hash: string) {
    const shared = fromHash(hash, id => Object.hasOwn(BY_ID, id));
    if (!shared) return;
    this.settings.style = shared.style;
    this.settings.energy = shared.energy;
    this.queued = { style: shared.style, seed: shared.seed };
    this.notice = "A shared tune is ready. Press Play to hear it.";
    history.replaceState(null, "", location.pathname);
  }

  // ------------------------------------------------------------------ playback
  toggle() { if (this.playing) this.stop(); else this.start(); }

  // Unlike Stop, this keeps the tune, to carry on where it was.
  togglePause() {
    if (!this.playing) return;
    if (!this.paused) return this.pause();
    if (this.queued === null) return this.resume();
    this.stop(); // a shared tune was opened meanwhile
    this.start();
  }

  // Pausing comes from the pause button, the lock screen, the headphones or a phone call. The clock of the
  // audio stands still meanwhile, so the same tune carries on where it was.
  pause() {
    const audio = this.#audio;
    if (!audio || this.paused) return;
    this.paused = true;
    this.#pausedAt = Date.now();
    audio.keeper.pause();
    audio.volume.gain.setTargetAtTime(0, audio.ctx.currentTime, 0.03);
    setTimeout(() => { if (this.paused && this.#audio === audio) audio.ctx.suspend(); }, 150);
    this.save();
    this.#media();
  }

  resume() {
    const audio = this.#audio;
    if (!audio || !this.paused) return;
    this.paused = false;
    const away = Date.now() - this.#pausedAt; // the timers waited too
    this.#sleepEnd += away;
    this.#phaseEnd += away;
    this.#lastTick = Date.now();
    audio.keeper.play();
    audio.ctx.resume();
    audio.volume.gain.setTargetAtTime(this.settings.volume, audio.ctx.currentTime, 0.05);
    this.tick();
    this.#media();
  }

  // Shuffle draws the style, unless one was `picked` or a certain tune is waiting.
  async start(picked = false) {
    if (this.playing) return this.resume();
    const mine = ++this.#generation;
    const shuffled = this.shuffling && !picked && this.queued === null;
    const seed = this.queued?.seed ?? newSeed();
    if (this.queued) this.settings.style = this.queued.style; // shuffle may have moved on meanwhile
    this.queued = null;
    this.notice = "";
    this.playing = true;
    this.#media();
    try {
      const audio = (this.#audio = this.#open());
      await audio.ctx.resume();
      const loaded = shuffled ? await this.#loadNext(audio, mine)
        : { style: this.settings.style, banks: await this.#load(audio, this.settings.style, mine) };
      if (mine !== this.#generation) return;
      this.#take(audio, loaded);
      const style = loaded.style;
      for (const [name, value] of Object.entries(this.settings.ambience)) audio.ambience.set(name, value);
      this.#players = [this.#player(style, seed, { fadeIn: 1 })];
      this.#plan(this.#players[0]);
      this.#lastTick = Date.now();
      this.#timer = setInterval(() => this.tick(), 500);
      this.tick();
    } catch (error) {
      if (mine !== this.#generation) return;
      this.stop();
      this.notice = navigator.onLine ? `Could not play: ${(error as Error).message}. Check your connection and press Play again.` : NOT_SAVED;
    }
  }

  stop() {
    this.#generation++;
    clearInterval(this.#timer);
    const audio = this.#audio;
    if (audio) {
      audio.volume.gain.setTargetAtTime(0, audio.ctx.currentTime, 0.05);
      setTimeout(() => {
        audio.keeper.close();
        audio.ctx.close();
      }, 250);
    }
    this.#audio = null;
    this.#players = [];
    this.#changeAt = Infinity;
    this.notes.length = 0;
    this.roll = [];
    this.#heardPlayer = null;
    this.playing = false;
    this.paused = false;
    this.loading = "";
    this.info = {};
    this.now = null;
    this.nextIn = null;
    this.changing = false;
    this.sleepLeft = null;
    this.pomodoro = null;
    if (!this.chosen.includes(this.upNext!)) this.#draw(); // it was to stay with a style that is not ticked
    this.save();
    this.#media();
  }

  #open(): Audio_ {
    const ctx = new AudioContext({ latencyHint: "playback" });
    const keeper = new Keeper(() => this.pause(), () => this.resume());
    keeper.play();
    const gain = (value: number) => {
      const node = ctx.createGain();
      node.gain.value = value;
      return node;
    };
    const music = gain(0.8), sleep = gain(1), rest = gain(1), volume = gain(this.settings.volume);
    const limiter = ctx.createDynamicsCompressor();
    Object.entries({ threshold: -5, knee: 4, ratio: 12, attack: 0.003, release: 0.25 })
      .forEach(([key, value]) => ((limiter as any)[key].value = value));
    music.connect(sleep).connect(rest).connect(limiter).connect(volume).connect(ctx.destination);
    return { ctx, keeper, music, sleep, rest, volume, ambience: new Ambience(ctx, music) };
  }

  async #load(audio: Audio_, style: string, mine: number) {
    this.loading = "Loading instruments…";
    try {
      return await loadBanks(audio.ctx, style, (done: number, total: number) => {
        if (mine === this.#generation) this.loading = `Loading instruments… ${Math.round((100 * done) / total)}%`;
      });
    } finally {
      if (mine === this.#generation) this.loading = "";
    }
  }

  // Load the style that shuffle has drawn. If that fails, draw others; at worst, stay with the present one.
  async #loadNext(audio: Audio_, mine: number, quietly = false): Promise<Loaded> {
    const failed: string[] = [];
    let error: unknown;
    while (failed.length < 4) {
      // Without a connection, only what is on this device can play. After a failure, that is the safer choice too.
      if (failed.length || !navigator.onLine) {
        const left = this.chosen.filter(id => !failed.includes(id)), here = await playable(left).catch(() => [] as string[]);
        if (mine !== this.#generation) break;
        if (failed.length || !here.includes(this.upNext!)) this.#draw(here.length || !navigator.onLine ? here : left);
      }
      const style = this.upNext;
      if (!style) break;
      if (style === audio.loaded?.style) return audio.loaded;
      try {
        if (!audio.loaded) this.settings.style = style; // nothing plays yet: show what is loading
        return { style, banks: quietly ? await loadBanks(audio.ctx, style) : await this.#load(audio, style, mine) };
      } catch (reason) {
        error = reason;
        failed.push(style);
        if (mine !== this.#generation) break;
      }
    }
    if (!audio.loaded) {
      this.#draw(); // from all of them again, for the next try
      throw error ?? new Error("nothing is saved on this device");
    }
    if (mine === this.#generation) this.upNext = audio.loaded.style;
    return audio.loaded;
  }

  // Have the next style ready before the present tune ends, so that there is no gap.
  async #prepare(audio: Audio_) {
    if (audio.preparing || audio.ready || this.loading) return;
    const mine = this.#generation;
    audio.preparing = true;
    const ready = await this.#loadNext(audio, mine, true).catch(() => undefined);
    audio.preparing = false;
    if (mine !== this.#generation) return;
    audio.ready = ready;
    // Meanwhile the listener may have chosen something else.
    if (!this.shuffling || this.upNext !== ready?.style) this.#unprepare();
  }

  // Without a connection the present style may have been all there was. Now there is a choice again.
  #reconsider() {
    if (!this.playing || this.upNext !== this.#audio?.loaded?.style || this.chosen.length < 2) return;
    this.#draw();
    this.#unprepare();
  }

  #unprepare() {
    const audio = this.#audio;
    if (!audio?.ready) return;
    audio.ready = undefined;
    if (audio.loaded) keepBanks(audio.loaded.banks);
  }

  // From here on, this style is the current one.
  #take(audio: Audio_, loaded: Loaded) {
    audio.loaded = loaded;
    audio.ready = undefined;
    keepBanks(loaded.banks);
    this.settings.style = loaded.style;
    if (this.settings.shuffle.on) this.settings.shuffle.played = turn(this.chosen, this.settings.shuffle.played, loaded.style);
    this.#draw();
    this.save();
  }

  #draw(from = this.chosen) {
    const { on, played } = this.settings.shuffle;
    this.upNext = on ? draw(from, played, this.settings.style) : null;
  }

  #player(style: string, seed: number, options: { startAt?: number; fadeIn: number }) {
    const audio = this.#audio!;
    const player: any = new Player(audio.ctx, audio.loaded!.banks, style, seed, {
      ...options,
      energy: this.settings.energy,
      hold: this.changeMinutes > 0,
      levels: this.settings.mix[style],
      destination: audio.music,
      onNote: (time: number, note: any, sound: { from?: number; ratio: number; level: number }) => {
        this.notes.push({ time, pitch: note.pitch, instrument: note.instrument, velocity: note.velocity });
        if (this.notes.length > 1500) this.notes.splice(0, 500);
        this.roll.push({ time, pitch: note.pitch, instrument: note.instrument, velocity: note.velocity,
          duration: note.duration, owner: seed, ...sound });
        if (this.roll.length > 3000) this.roll.splice(0, 1000);
      },
    } as any);
    player.style = style;
    return player;
  }

  // When the newest tune should start fading, if tunes change on a timer, but not within `least` seconds.
  #plan(player: any, least = 1) {
    const minutes = this.changeMinutes;
    this.#changeAt = minutes ? Math.max(player.started + minutes * 60 - FADE, this.time + least) : Infinity;
  }

  // Fade whatever is playing down from `at`, then bring a new tune up.
  #switch(seed: number, at = this.time) {
    const now = this.time;
    at = Math.max(at, now);
    // A tune that is still waiting to start is simply replaced.
    this.#players = this.#players.filter(p => {
      if (p.started <= now) return true;
      p.dispose();
      this.#forget(p.seed, now);
      return false;
    });
    // Includes one whose fade is only planned for later: it is brought forward.
    const audible = this.#players.filter(p => p.stopAt === Infinity || p.ramp.start > at);
    for (const player of audible) {
      player.fadeOut(at, FADE);
      this.#forget(player.seed, at + FADE);
    }
    const silentBy = audible.length ? at + FADE : Math.max(at, ...this.#players.map(p => p.stopAt));
    const next = this.#player(this.#audio!.loaded!.style, seed, { startAt: silentBy + PAUSE, fadeIn: FADE });
    this.#players.push(next);
    this.#plan(next);
    this.tick();
  }

  changeTune() {
    if (!this.playing) return void this.start();
    this.resume();
    if (!this.#players.length) return; // still loading
    if (this.shuffling) return void this.#shuffle();
    this.#switch(newSeed());
  }

  async #shuffle() {
    const audio = this.#audio!, mine = ++this.#generation;
    this.loading = ""; // whatever was loading is not wanted any more
    const loaded = audio.ready ?? await this.#loadNext(audio, mine);
    if (mine !== this.#generation) return;
    this.#take(audio, loaded);
    this.#switch(newSeed());
  }

  async selectStyle(id: string) {
    if (!BY_ID[id]) return;
    const same = id === this.settings.style;
    this.settings.style = id;
    this.queued = null;
    this.notice = "";
    this.save();
    if (!this.playing) return this.start(true);
    this.resume();
    if (same && this.#audio?.loaded?.style === id) return;
    await this.#moveTo(id, newSeed());
  }

  async #moveTo(style: string, seed: number) {
    const audio = this.#audio;
    if (!audio) return;
    if (!this.#players.length) { // the first tune is still loading: begin again
      this.stop();
      this.queued = { style, seed };
      return this.start();
    }
    const mine = ++this.#generation;
    try {
      const banks = await this.#load(audio, style, mine);
      if (mine !== this.#generation) return;
      this.#take(audio, { style, banks });
      this.#switch(seed);
    } catch (error) {
      if (mine !== this.#generation) return;
      this.settings.style = audio.loaded!.style; // the one still playing
      this.notice = navigator.onLine ? `Could not load that style: ${(error as Error).message}` : NOT_SAVED;
    }
  }

  async playTune(tune: { style: string; seed: number; energy: number }) {
    if (!BY_ID[tune.style]) return;
    this.settings.style = tune.style;
    this.setEnergy(tune.energy);
    if (!this.playing) {
      this.queued = { style: tune.style, seed: tune.seed };
      return this.start();
    }
    this.resume();
    await this.#moveTo(tune.style, tune.seed);
  }

  // ------------------------------------------------------------------ settings
  setEnergy(value: number) {
    this.settings.energy = value;
    for (const player of this.#players) player.setEnergy(value);
    this.save();
  }

  setVolume(value: number) {
    this.settings.volume = Math.max(0, Math.min(1, value));
    const audio = this.#audio;
    if (audio && !this.paused) audio.volume.gain.setTargetAtTime(this.settings.volume, audio.ctx.currentTime, 0.03);
    this.save();
  }

  setLevel(instrument: string, value: number) {
    const style = this.heard.id;
    (this.settings.mix[style] ??= {})[instrument] = value;
    for (const player of this.#players) if (player.style === style) player.setLevel(instrument, value);
    this.save();
  }

  resetMix() {
    const style = this.heard.id;
    for (const instrument of this.heard.instruments) this.setLevel(instrument, 1);
    delete this.settings.mix[style];
    this.save();
  }

  setAmbience(name: string, value: number) {
    this.settings.ambience[name] = value;
    this.#audio?.ambience.set(name, value);
    this.save();
  }

  setTheme(theme: "dark" | "light") {
    this.settings.theme = theme;
    document.documentElement.dataset.theme = theme;
    shell?.theme(theme);
    this.save();
  }

  setChangeIndex(index: number) {
    this.settings.changeIndex = index;
    this.save();
    this.#replan();
  }

  setShuffle(on: boolean) {
    this.settings.shuffle.on = on;
    this.settings.shuffle.played = on && this.now ? [this.now.style] : []; // what is only on screen has not had its turn
    this.#draw();
    this.save();
    this.#unprepare();
    this.#replan(on ? PREPARE : 1); // time to choose the styles first
  }

  // Tick or untick styles for shuffle.
  choose(ids: string[], on: boolean) {
    const { shuffle } = this.settings;
    Object.assign(shuffle, choose(shuffle, ids, on));
    this.save();
    if (this.upNext && this.chosen.includes(this.upNext) && (this.upNext !== this.settings.style || this.chosen.length === 1)) return;
    const idle = !this.upNext;
    this.#draw();
    this.#unprepare();
    if (idle || !this.upNext) this.#replan(PREPARE); // from nothing chosen to something, or back
  }

  // The timer has changed.
  #replan(least = 1) {
    const now = this.time, hold = this.changeMinutes > 0;
    for (const player of this.#players) player.setHold(hold);
    let newest = this.#players.at(-1);
    if (!newest) return;
    // A change that was queued but has not begun to sound can still be called off.
    const before = this.#players.at(-2);
    if (before && newest.started > now && before.ramp.start > now) {
      newest.dispose();
      this.#forget(newest.seed, now);
      this.#players.pop();
      before.resume();
      if (newest.style !== before.style) { // shuffle had moved on already
        const { shuffle } = this.settings;
        shuffle.played = shuffle.played.filter(id => id !== newest.style);
        this.#take(this.#audio!, { style: before.style, banks: before.banks });
      }
      newest = before;
    }
    this.#plan(newest, least);
    this.tick();
  }

  // ------------------------------------------------------------------- the beat
  tick() {
    const audio = this.#audio;
    if (!audio || !this.#players.length || this.paused) return;
    // Hidden pages get slow timers, so queue much further ahead then.
    const ahead = document.hidden ? 30 : 4, now = audio.ctx.currentTime;
    if (this.shuffling && now + ahead + PREPARE >= this.#changeAt) this.#prepare(audio);
    // If the next style is still loading, the present tune simply plays on.
    if (now + ahead >= this.#changeAt && (audio.ready || !this.shuffling)) {
      const at = this.#changeAt;
      this.#changeAt = Infinity;
      if (audio.ready) this.#take(audio, audio.ready);
      this.#switch(newSeed(), at);
      return;
    }
    for (const player of this.#players) player.fill(ahead);
    this.#players = this.#players.filter((p, i) => {
      if (i === this.#players.length - 1 || now <= p.stopAt) return true;
      p.dispose();
      return false;
    });
    const heard = [...this.#players].reverse().find(p => p.started <= now) ?? this.#players[0];
    const newest = this.#players.at(-1);
    this.info = heard.info();
    this.#heardPlayer = heard;
    this.roll = this.roll.filter(n => n.time + n.duration > now - 12);
    if (this.now?.seed !== heard.seed || this.now?.style !== heard.style) this.#heard(heard);
    this.changing = heard !== newest || heard.stopAt !== Infinity || now < heard.started;
    this.nextIn = this.changeMinutes && !this.changing ? Math.max(0, this.#changeAt + FADE - now) : null;
    this.#timers(audio);
  }

  // Drop queued notes of a tune that will no longer sound after `after`.
  #forget(owner: number, after: number) {
    this.roll = this.roll.filter(n => n.owner !== owner || n.time <= after);
  }

  // The bar being heard now, with the composer's own account of it.
  heardBar(): { bar: any; start: number; seed: number; style: string } | null {
    const player = this.#heardPlayer, bar = player?.history[0];
    if (!bar) return null;
    return { bar, start: player.started + bar.start, seed: player.seed, style: player.style };
  }

  #heard(player: any) {
    this.now = { style: player.style, seed: player.seed };
    const tune: Tune = { style: player.style, seed: player.seed, energy: this.settings.energy, name: "", at: Date.now() };
    this.settings.recent = [tune, ...this.settings.recent.filter(t => t.seed !== tune.seed)].slice(0, 30);
    this.save();
    this.#media(BY_ID[player.style].title);
  }

  // What the phone's own media controls show.
  #media(title?: string) {
    shell?.playback(!this.playing ? "none" : this.paused ? "paused" : "playing", BY_ID[this.now?.style ?? this.settings.style].title);
    if (!("mediaSession" in navigator)) return;
    navigator.mediaSession.playbackState = !this.playing ? "none" : this.paused ? "paused" : "playing";
    if (!title) return;
    navigator.mediaSession.metadata = new MediaMetadata({ title, artist: "Drift Music",
      artwork: [{ src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" }] });
    // Endless, so no progress bar.
    try { navigator.mediaSession.setPositionState({ duration: Infinity }); } catch { /* not offered here */ }
  }

  // -------------------------------------------------------------- focus tools
  #timers(audio: Audio_) {
    const wall = Date.now();
    const passed = Math.min(5, (wall - this.#lastTick) / 1000);
    this.#lastTick = wall;
    if (audio.ctx.state === "running") {
      const day = new Date().toDateString();
      if (this.settings.listened.day !== day) this.settings.listened = { day, seconds: 0 };
      this.settings.listened.seconds += passed;
      if ((this.#sinceSave += passed) > 10) {
        this.#sinceSave = 0;
        this.save();
      }
    }
    const now = audio.ctx.currentTime;
    if (this.sleepLeft !== null) {
      this.sleepLeft = (this.#sleepEnd - wall) / 1000;
      if (this.sleepLeft <= 0) return this.stop();
      if (this.sleepLeft <= SLEEP_FADE && !this.#sleepFading) {
        this.#sleepFading = true;
        audio.sleep.gain.setValueAtTime(1, now);
        audio.sleep.gain.linearRampToValueAtTime(0, now + this.sleepLeft);
      }
    }
    if (this.pomodoro) {
      if (wall >= this.#phaseEnd) this.#phase(this.pomodoro.phase === "work" ? "rest" : "work");
      this.pomodoro.left = (this.#phaseEnd - wall) / 1000;
    }
  }

  async setSleep(minutes: number) {
    if (minutes) await this.start();
    const audio = this.#audio;
    if (!audio) return;
    audio.sleep.gain.cancelScheduledValues(audio.ctx.currentTime);
    audio.sleep.gain.setTargetAtTime(1, audio.ctx.currentTime, 0.2);
    this.#sleepFading = false;
    this.#sleepEnd = Date.now() + minutes * 60_000;
    this.sleepLeft = minutes ? minutes * 60 : null;
  }

  async startPomodoro() {
    await this.start();
    if (!this.#audio) return;
    this.#phase("work", false);
  }

  stopPomodoro() {
    this.pomodoro = null;
    const audio = this.#audio;
    if (audio) audio.rest.gain.setTargetAtTime(1, audio.ctx.currentTime, 0.5);
  }

  #phase(phase: "work" | "rest", chime = true) {
    const audio = this.#audio!;
    const minutes = phase === "work" ? this.settings.workMinutes : this.settings.restMinutes;
    this.#phaseEnd = Date.now() + minutes * 60_000;
    this.pomodoro = { phase, left: minutes * 60 };
    const now = audio.ctx.currentTime, gain = audio.rest.gain;
    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(phase === "work" ? 1 : 0, now + (phase === "work" ? 1.2 : 0), 1.5);
    if (chime) this.#chime(audio, phase === "work" ? [660, 990] : [880, 587]);
  }

  #chime({ ctx, volume }: Audio_, notes: number[]) {
    notes.forEach((hz, i) => {
      const tone = ctx.createOscillator(), envelope = ctx.createGain(), at = ctx.currentTime + 0.1 + i * 0.35;
      tone.frequency.value = hz;
      envelope.gain.setValueAtTime(0, at);
      envelope.gain.linearRampToValueAtTime(0.25, at + 0.01);
      envelope.gain.exponentialRampToValueAtTime(0.001, at + 1.8);
      tone.connect(envelope).connect(volume);
      tone.start(at);
      tone.stop(at + 1.9);
    });
  }

  // ------------------------------------------------------------ saved and shared
  get current(): { style: string; seed: number; energy: number } | null {
    const tune = this.now ?? (this.queued ?? this.settings.recent[0]);
    return tune ? { style: tune.style, seed: tune.seed, energy: this.settings.energy } : null;
  }

  get isSaved() {
    const seed = this.current?.seed, style = this.current?.style;
    return this.settings.favourites.some(f => f.seed === seed && f.style === style);
  }

  toggleSaved() {
    const tune = this.current;
    if (!tune) return;
    if (this.isSaved) return this.remove(tune);
    const number = this.settings.favourites.filter(f => f.style === tune.style).length + 1;
    this.settings.favourites = [{ ...tune, name: `${BY_ID[tune.style].title} ${number}`, at: Date.now() }, ...this.settings.favourites];
    this.save();
    this.notice = "Saved. You will find it under Saved.";
  }

  remove(tune: { style: string; seed: number }) {
    this.settings.favourites = this.settings.favourites.filter(f => !(f.seed === tune.seed && f.style === tune.style));
    this.save();
  }

  rename(tune: Tune, name: string) {
    tune.name = name.trim().slice(0, 60) || tune.name;
    this.save();
  }

  async share(tune = this.current) {
    if (!tune) return;
    if (shell) return shell.share(toHash(tune));
    const url = `${location.origin}${location.pathname}${toHash(tune)}`;
    try {
      if (navigator.share && matchMedia("(pointer: coarse)").matches) await navigator.share({ title: "Drift Music", url });
      else {
        await navigator.clipboard.writeText(url);
        this.notice = "Link copied.";
      }
    } catch (error) {
      if ((error as Error).name !== "AbortError") this.notice = `Copy this link: ${url}`;
    }
  }
}
