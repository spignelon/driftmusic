// The listening session: audio graph, tune changes, timers and what is remembered.
import { Player, loadBanks, FADE, PAUSE } from "../engine/player.js";
import { Ambience } from "../engine/ambience.js";
import { newSeed } from "../engine/random.js";
import { BY_ID, CHANGE_MINUTES } from "./catalog";
import { load, save, type Tune } from "./storage";
import { fromHash, toHash } from "./share";
import { Keeper } from "./keeper";
import { shell } from "./shell";

const SLEEP_FADE = 60;
const NOT_SAVED = "You are offline and this style is not saved yet. Online, use Settings, Download for offline.";

// Seconds of music to have queued while on screen, and how much that may grow at one tick.
const SOON = 4, STEP = 2;

export interface NoteSeen { time: number; pitch: number | string; instrument: string; velocity: number }
// For the live view: also how long it lasts and how the recording was bent to make it.
export interface NoteRolled extends NoteSeen { duration: number; from?: number; ratio: number; level: number; owner: number }

interface Audio_ {
  ctx: AudioContext;
  keeper: Keeper;
  music: GainNode;
  sleep: GainNode;
  rest: GainNode;
  volume: GainNode;
  ambience: any;
  loaded?: { style: string; banks: any };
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
  changing = $state(false);
  sleepLeft = $state<number | null>(null);
  pomodoro = $state<{ phase: "work" | "rest"; left: number } | null>(null);
  queued = $state<number | null>(null); // a seed to use at the next Play (shared link, saved tune)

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
  get changeMinutes() { return CHANGE_MINUTES[this.settings.changeIndex] ?? 0; }
  get sounding() { return this.playing && !this.paused; }
  get time() { return this.#audio?.ctx.currentTime ?? 0; }

  constructor() {
    if (!Object.hasOwn(BY_ID, this.settings.style)) this.settings.style = "piano";
    this.openLink(location.hash);
  }

  save() { save($state.snapshot(this.settings)); }

  openLink(hash: string) {
    const shared = fromHash(hash, id => Object.hasOwn(BY_ID, id));
    if (!shared) return;
    this.settings.style = shared.style;
    this.settings.energy = shared.energy;
    this.queued = shared.seed;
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

  async start() {
    if (this.playing) return this.resume();
    const mine = ++this.#generation;
    const seed = this.queued ?? newSeed();
    this.queued = null;
    this.notice = "";
    this.playing = true;
    this.#media();
    try {
      const audio = (this.#audio = this.#open());
      await audio.ctx.resume();
      const style = this.settings.style;
      const banks = await this.#load(audio, style, mine);
      if (mine !== this.#generation) return;
      audio.loaded = { style, banks };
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

  // When the newest tune should start fading, if tunes change on a timer.
  #plan(player: any) {
    const minutes = this.changeMinutes;
    this.#changeAt = minutes ? Math.max(player.started + minutes * 60 - FADE, this.time + 1) : Infinity;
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
    this.#switch(newSeed());
  }

  async selectStyle(id: string) {
    if (!BY_ID[id]) return;
    const same = id === this.settings.style;
    const previous = this.settings.style;
    this.settings.style = id;
    this.queued = null;
    this.notice = "";
    this.save();
    if (!this.playing) return this.start();
    this.resume();
    if (same && this.#audio?.loaded?.style === id) return;
    await this.#moveTo(id, newSeed(), previous);
  }

  async #moveTo(style: string, seed: number, previous = style) {
    const audio = this.#audio;
    if (!audio) return;
    if (!this.#players.length) { // the first tune is still loading: begin again
      this.stop();
      this.queued = seed;
      return this.start();
    }
    const mine = ++this.#generation;
    try {
      const banks = await this.#load(audio, style, mine);
      if (mine !== this.#generation) return;
      audio.loaded = { style, banks };
      this.#switch(seed);
    } catch (error) {
      if (mine !== this.#generation) return;
      this.settings.style = previous;
      this.notice = navigator.onLine ? `Could not load that style: ${(error as Error).message}` : NOT_SAVED;
    }
  }

  async playTune(tune: { style: string; seed: number; energy: number }) {
    if (!BY_ID[tune.style]) return;
    const previous = this.settings.style;
    this.settings.style = tune.style;
    this.setEnergy(tune.energy);
    if (!this.playing) {
      this.queued = tune.seed;
      return this.start();
    }
    this.resume();
    await this.#moveTo(tune.style, tune.seed, previous);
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
    const style = this.settings.style;
    (this.settings.mix[style] ??= {})[instrument] = value;
    for (const player of this.#players) if (player.style === style) player.setLevel(instrument, value);
    this.save();
  }

  resetMix() {
    const style = this.settings.style;
    for (const instrument of this.style.instruments) this.setLevel(instrument, 1);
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
      newest = before;
    }
    this.#plan(newest);
    this.tick();
  }

  // ------------------------------------------------------------------- the beat
  tick() {
    const audio = this.#audio;
    if (!audio || !this.#players.length || this.paused) return;
    // Hidden pages get slow timers, so queue much further ahead then.
    const ahead = document.hidden ? 30 : SOON, now = audio.ctx.currentTime;
    if (now + ahead >= this.#changeAt) {
      const at = this.#changeAt;
      this.#changeAt = Infinity;
      this.#switch(newSeed(), at);
      return;
    }
    // Build that up a little at each tick. All at once is a burst of work just as a phone slows
    // an app down on minimising it, and the sound crackles.
    for (const player of this.#players) {
      player.ahead = Math.min(ahead, (player.ahead ?? SOON) + STEP);
      player.fill(player.ahead);
    }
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
    this.nextIn = this.changeMinutes && !this.changing ? this.#changeAt + FADE - now : null;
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
    const tune = this.now ?? (this.queued !== null ? { style: this.settings.style, seed: this.queued } : this.settings.recent[0]);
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
