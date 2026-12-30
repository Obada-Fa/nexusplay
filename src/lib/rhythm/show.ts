import type { RhythmAction, RhythmKey, RhythmScreen, RhythmStatus } from "@/types/socket";
import { GROUNDS } from "../../look/grounds.ts";
import { ClockSync, calibrate } from "./clock.ts";
import { Deck, RATE } from "./deck.ts";
import { RhythmEngine, RULES, Track, type RhythmPlayer } from "./engine.ts";
import { Library, type Mine, type Song } from "./library.ts";
import { Lineup, PLACES } from "./lineup.ts";
import { median, type Chart, type Dir, type Level } from "./types.ts";

/** Set-up: 100 beats a minute, four to listen and eight to swipe. */
export const SETUP = { period: 600, listen: 4, swipe: 8 };
export interface Item { id: string; label: string; hint: string; off?: boolean }
export interface Row { id: string; name: string; color: string; level: Level; score: number; accuracy: number; best: number; place: number; record: boolean; next: "stays" | "line" | "gone" }
export interface Column { id: string; name: string; color: string; level: Level; track: Track; away: boolean; gone: boolean }
export interface Snapshot {
  screen: RhythmScreen; items: Item[]; side: Item[]; col: number; row: number; /** The song the side list is about. */ songRow: number; song: string; part: number; note: string; needSound: boolean; held: boolean;
  setup: { stage: "intro" | "run" | "done"; ok: boolean; tv: number; beat: number; swiped: { name: string; color: string; count: number }[]; picture: number };
  fix: { bpm: number; shift: number; taps: number }; rows: Row[]; seats: RhythmPlayer[]; line: RhythmPlayer[]; people: number; songs: number; mine: Mine; removing: { title: string; count: number; space: string } | null;
}

let library: Library | null = null; // Outlives one visit to the game.
/** Everything the shared screen does in this game, without React: songs, set-up, sound, judging and results. */
export class Show {
  screen: RhythmScreen = "songs";
  deck = new Deck();
  sync = new ClockSync();
  library: Library;
  engine = new RhythmEngine();
  lineup = new Lineup();
  onChange = () => {};
  /** The game asks for the file window; only a real key or click on this screen may open it. */
  onPick = () => {};
  /** A song was played to its end. */
  onFinish = (places: { ids: string[]; place: number }[]) => { void places; };
  col = 0; row = 0; note = ""; needSound = false; held = false; paused = false; hidden = false;
  beats: number[] = [];
  columns: Column[] = [];
  resumeAt = -1e9;
  private people = new Map<string, RhythmPlayer>();
  private levels = new Map<string, Level>();
  private shifts = new Map<string, number>();
  private song: Song;
  private rows: Row[] = [];
  private heldAt = 0;
  private errors: Record<string, number[]> = {};
  private stage: "intro" | "run" | "done" = "intro";
  private setupOk = false;
  private after: Song | null = null; // the song that waits for the set-up
  private taps: number[] = [];
  private suggest = 0;
  private busy = 0; // a newer request makes older ones stop
  private removing: Song[] = [];
  private noteTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    this.library = library ??= new Library(); this.library.onChange = () => this.changed(); this.library.allowed = true;
    this.library.onSay = text => this.say(text); this.library.onGone = i => this.gone(i);
    this.song = this.library.songs[0]; void this.library.work();
  }
  /** Song number `i` left the list: stay on the same song, or on the one that took its place. */
  private gone(i: number) {
    const last = this.library.songs.length - 1, up = (row: number) => Math.min(row > i ? row - 1 : row, last);
    this.last = up(this.last); if (this.screen === "songs" && !this.col) this.row = up(this.row);
    if (!this.library.songs.includes(this.song)) this.song = this.library.songs[Math.min(i, last)];
  }
  private changed() { this.onChange(); }
  say(text: string) { this.note = text; clearTimeout(this.noteTimer); this.noteTimer = setTimeout(() => { this.note = ""; this.changed(); }, 7000); this.changed(); }

  // ── People ──
  addPlayer(p: RhythmPlayer) { this.people.set(p.id, { id: p.id, name: p.name, color: p.color }); this.lineup.add(p.id); this.seat(); }
  removePlayer(id: string) {
    this.people.delete(id); this.lineup.remove(id);
    const c = this.columns.find(x => x.id === id);
    if (c) { c.gone = true; this.engine.setAway(id, true); } // the column stays, so nobody's lanes move during a song
    if (this.screen === "play" && this.columns.every(x => x.gone)) this.toSongs();
    this.seat();
  }
  setAway(id: string, away: boolean) {
    this.lineup.setAway(id, away); this.engine.setAway(id, away);
    const c = this.columns.find(x => x.id === id); if (c) c.away = away;
    this.seat();
  }
  private seat() { if (this.screen !== "play") this.lineup.fill(); this.changed(); }
  private level(id: string): Level { return this.levels.get(id) ?? 0; }

  // ── Input ──
  action(id: string, a: RhythmAction, lead: boolean) {
    if (!this.people.has(id)) return;
    if (a.kind === "hello") { this.levels.set(id, a.level); this.shifts.set(id, a.shift); this.changed(); }
    else if (a.kind === "level") { this.levels.set(id, a.value); this.changed(); }
    else if (lead) this.key(a.key, false);
  }
  /** here: a key on this screen, not on a phone. */
  key(key: RhythmKey, here: boolean) {
    if (this.paused) return;
    if (here) void this.wake();
    if (this.screen === "fix" && key === "ok" && this.current()?.id === "tap") { this.tap(); return; }
    // Start and Skip stand side by side, and so do Cancel and Remove.
    if ((this.screen === "setup" && this.stage === "intro") || this.screen === "remove") key = key === "left" ? "up" : key === "right" ? "down" : key;
    const lists = [this.items(), this.side()], list = lists[this.col];
    if (key === "left" || key === "right") { const c = key === "left" ? 0 : 1; if (lists[c].length && c !== this.col) { if (this.col === 0) this.last = this.row; this.col = c; this.row = c ? 0 : this.last; } }
    else if (key === "ok") { const item = this.current(); if (item && !item.off) this.press(item.id, here); return; }
    else if (list.length) this.row = (Math.min(this.row, list.length - 1) + (key === "up" ? list.length - 1 : 1)) % list.length;
    this.changed();
  }
  private last = 0;
  point(col: number, row: number) { this.col = col; this.row = row; this.last = col ? this.last : row; this.changed(); }
  /** A mouse click on this screen: one click chooses a song and plays it; one that is `off` is only chosen. */
  click(col: number, row: number) { this.point(col, row); this.key("ok", true); }
  current(): Item | undefined { return (this.col ? this.side() : this.items())[this.row]; }
  /** The song the side column is about. */
  private get chosen() { return this.library.songs[this.col ? this.last : this.row] ?? this.library.songs[0]; }
  items(): Item[] {
    const own = !this.song.tune;
    if (this.screen === "songs") return this.library.songs.map(s => ({ id: s.id, label: s.title, hint: s.state === "busy" ? `Making the arrows… ${Math.round(s.part * 100)}%` : s.note, off: s.state === "bad" }));
    if (this.screen === "results") return [
      ...(this.suggest ? [{ id: "suggest", label: "Correct the TV", hint: `Everybody was about ${Math.abs(this.suggest)} ms ${this.suggest > 0 ? "late" : "early"}` }] : []),
      { id: "next", label: "Next song", hint: this.nextSong().title }, { id: "again", label: "Same song again", hint: this.song.title }, { id: "songs", label: "All songs", hint: "Choose from the list" },
      ...(own ? [{ id: "fix", label: "Fix the arrows", hint: "If they don't match the music" }] : [])];
    if (this.screen === "setup") return this.stage === "intro" ? [{ id: "go", label: "Start", hint: "Takes 10 seconds" }, { id: "skip", label: "Skip", hint: "Use the usual setting" }]
      : this.stage === "run" ? [{ id: "skip", label: "Stop", hint: "" }]
      : [{ id: "done", label: this.after ? "Play" : "Done", hint: this.after?.title ?? "Back to the songs" }, { id: "go", label: "Try again", hint: "" }, { id: "earlier", label: "Arrows earlier", hint: "Only if they come late on screen" }, { id: "later", label: "Arrows later", hint: "Only if they come early on screen" }];
    if (this.screen === "fix") return [{ id: "half", label: "Half speed", hint: "Arrows come too fast" }, { id: "double", label: "Double speed", hint: "Arrows come too slowly" }, { id: "tap", label: "Tap along", hint: "Press OK on every beat, eight times or more" },
      { id: "earlier", label: "Arrows earlier", hint: "10 ms at a time" }, { id: "later", label: "Arrows later", hint: "10 ms at a time" }, { id: "reset", label: "Undo all", hint: "As the TV first heard it" }, { id: "fixplay", label: "Play this song", hint: "Your corrections are kept" }, { id: "songs", label: "All songs", hint: "Your corrections are kept" }];
    if (this.screen === "remove") {
      const n = this.removing.length, own = this.library.own.length, cancel = { id: "keepit", label: "Cancel", hint: "Nothing is removed" };
      return n > 1 ? [cancel, { id: "removeit", label: `Remove all ${n}`, hint: "Your own files stay" }] : [cancel, { id: "removeit", label: "Remove", hint: "Only this song" }, ...(own > 1 ? [{ id: "removeall", label: "All my songs…", hint: `${own} songs, ${this.library.mine.space}` }] : [])];
    }
    if (this.screen === "loading") return [{ id: "songs", label: "Back", hint: "Choose another song" }];
    return [];
  }
  side(): Item[] {
    if (this.screen !== "songs") return [];
    const s = this.chosen;
    return [{ id: "pick", label: "Add my music", hint: "Mouse or keyboard here, or any phone" }, { id: "whole", label: this.library.saved.whole ? "My songs: whole song" : "My songs: best 90 seconds", hint: "Press to change" },
      ...(s.tune || s.state !== "ready" ? [] : [{ id: "fix", label: "Fix the arrows", hint: s.title }]), ...(s.tune || s.state === "busy" ? [] : [{ id: "remove", label: "Remove songs", hint: "This one, or all of them" }]), { id: "setup", label: "Set up this TV", hint: this.library.saved.ready ? `Done: ${this.library.saved.tv} ms delay` : "Not done yet" }];
  }
  press(id: string, here: boolean) {
    const song = this.library.songs.find(s => s.id === id), saved = this.library.saved;
    if (song && this.screen === "songs") void this.play(song);
    else if (id === "pick") { if (here) this.onPick(); else this.say("On your phone, press “Add music”. Or click “Add my music” here with the mouse"); }
    else if (id === "whole") { saved.whole = !saved.whole; this.library.save(); this.changed(); }
    else if (id === "setup") { this.after = null; this.openSetup(); }
    else if (id === "songs") this.toSongs();
    else if (id === "remove" || id === "removeall") { const at = this.last; this.removing = id === "remove" ? [this.chosen] : [...this.library.own]; this.go("remove"); this.last = at; }
    else if (id === "keepit") this.toSongs(this.last);
    else if (id === "removeit") { const gone = this.removing, title = gone[0].title; this.toSongs(this.last); void this.library.remove(gone); this.say(gone.length > 1 ? "All your songs are removed" : `“${title}” is removed`); }
    else if (id === "again" || id === "fixplay") void this.play(this.song);
    else if (id === "next") void this.play(this.nextSong());
    else if (id === "fix") void this.openFix(this.screen === "songs" ? this.chosen : this.song);
    else if (id === "suggest") { saved.tv = Math.max(-50, Math.min(350, saved.tv + this.suggest)); this.library.save(); this.suggest = 0; this.row = 0; this.say(`Corrected: this TV is now ${saved.tv} ms`); }
    else if (id === "go") void this.runSetup();
    else if (id === "skip" || id === "done") { saved.ready = true; this.library.save(); this.deck.stop(); const next = this.after; this.after = null; if (next) void this.play(next); else this.toSongs(); }
    else if (this.screen === "setup") { if (!this.deck.playing && this.deck.on) this.beat(); saved.picture = Math.max(-300, Math.min(300, saved.picture + (id === "earlier" ? -10 : 10))); this.library.save(); this.changed(); }
    else if (this.screen === "fix") this.fix(id);
  }
  /** t: server clock. The phone's swipe, checked by the server. */
  swipe(id: string, dir: Dir, t: number) {
    if (this.paused || this.held || !this.sync.ready) return;
    const at = this.deck.at(t - this.sync.offset);
    if (this.screen === "setup" && this.stage === "run") {
      const { period, listen, swipe } = SETUP, beat = Math.round((at - 100) / period), error = at - beat * period; // −200…400: a TV is late, never early
      if (beat >= listen && beat < listen + swipe && this.lineup.has(id)) { (this.errors[id] ??= []).push(error); this.changed(); }
    } else if (this.screen === "play") {
      const last = this.engine.swipe(id, dir, at - this.library.saved.tv);
      if (last && last.error !== null) (this.errors[id] ??= []).push(last.error);
    }
  }

  // ── Screens ──
  private go(screen: RhythmScreen) { this.busy++; this.screen = screen; this.col = 0; this.row = 0; this.held = false; this.library.allowed = screen === "fix" ? "copy" : screen !== "play" && screen !== "setup"; if (this.library.allowed) void this.library.work(); this.changed(); }
  toSongs(row?: number) {
    this.deck.stop(); this.engine.phase = "waiting"; this.columns = []; this.go("songs"); this.after = null;
    this.row = this.last = Math.max(0, row ?? this.library.songs.indexOf(this.song)); this.seat();
  }
  addFiles(files: File[]) {
    const first = this.library.add(files), i = this.library.songs.findIndex(s => s.id === first);
    if (this.screen === "songs" && i >= 0) this.point(0, i);
  }
  /** Songs from phones are taken only between songs. */
  get taking() { return this.screen === "songs" || this.screen === "results" || this.screen === "remove"; }
  /** From a phone: it joins the end of the list, and nobody's selection moves. */
  async receive(file: File, from: string) {
    const got = await this.library.receive(file);
    if (!got.why) this.say(`${from} added “${got.title}”`);
    else if (got.why === "no") this.say(`${from}: “${got.title}” can't be added. ${got.text}`);
    return got;
  }
  private nextSong() { const ok = this.library.songs.filter(s => s.state !== "bad"); return ok[(ok.indexOf(this.song) + 1) % ok.length]; }
  /** Sound needs one key or click on this screen. */
  async wake() { const on = await this.deck.unlock(); if (on && this.needSound) { this.needSound = false; if (this.held) this.release(); this.changed(); } return on; }
  private async sound(turn: number) {
    while (turn === this.busy && !(await this.deck.unlock())) { if (!this.needSound) { this.needSound = true; this.changed(); } await new Promise(r => setTimeout(r, 200)); }
    if (this.needSound) { this.needSound = false; this.changed(); }
    return turn === this.busy;
  }
  async play(song: Song) {
    this.lineup.fill();
    if (!this.lineup.seats.length) { this.say("Join with a phone first: scan the code"); return; }
    this.song = song;
    if (!this.library.saved.ready) { this.after = song; this.openSetup(); return; }
    this.deck.stop(); this.go("loading");
    const turn = this.busy;
    try {
      const { song: found, buffer, from, length, charts, beats } = await this.library.ready(song);
      if (turn !== this.busy || !(await this.sound(turn))) return;
      this.song = found;
      if (!charts[0].notes.length) throw new Error("no arrows");
      this.start(buffer, from, length, charts, beats);
    } catch (e) { if (turn === this.busy) { this.toSongs(); this.say(`${song.title}: ${this.library.why(e)}`); } }
  }
  private start(buffer: AudioBuffer, from: number, length: number, charts: Record<Level, Chart>, beats: number[]) {
    this.lineup.fill();
    if (!this.lineup.seats.length) { this.toSongs(); return; }
    this.go("play"); this.beats = beats; this.errors = {}; this.suggest = 0;
    this.engine = new RhythmEngine();
    for (const id of this.lineup.seats) this.engine.addPlayer(this.people.get(id)!, this.level(id), this.shifts.get(id) ?? 0);
    this.engine.start(charts, length);
    this.columns = this.lineup.seats.map(id => { const p = this.people.get(id)!, away = this.lineup.isAway(id); if (away) this.engine.setAway(id, true); return { ...p, level: this.level(id), track: this.engine.tracks.get(id)!, away, gone: false }; });
    this.deck.load(buffer, from, length); this.deck.run(0, RULES.countdown); this.resumeAt = 0;
    if (this.paused || this.hidden) this.hold();
    this.changed();
  }
  private finish() {
    this.deck.stop();
    const best = this.library.saved.best, all = this.engine.ranking(), out = this.lineup.rotate(all.map(r => r.id));
    this.rows = all.map(r => {
      const key = `${this.song.print}:${r.level}:${this.song.tune || !this.library.saved.whole ? "" : "whole"}`, record = r.score > (best[key] ?? 0);
      if (record) best[key] = r.score;
      return { id: r.id, name: r.name, color: r.color, level: r.level, score: r.score, accuracy: r.accuracy, best: r.best, place: r.place, record, next: !this.people.has(r.id) ? "gone" : out.includes(r.id) ? "line" : "stays" };
    });
    this.library.save();
    // Everybody steadily off by the same amount: that's the TV, not the people.
    const off = Object.values(this.errors).filter(e => e.length >= 20).map(median), mid = Math.round(median(off));
    this.suggest = off.length && Math.abs(mid) >= 25 && off.every(x => Math.sign(x) === Math.sign(mid) && Math.abs(x) >= 15) ? mid : 0;
    this.go("results"); this.onFinish(this.engine.places());
  }

  // ── Set-up of this TV ──
  private openSetup() { this.deck.stop(); this.stage = "intro"; this.go("setup"); }
  private async runSetup() {
    this.deck.stop(); this.stage = "run"; this.errors = {}; this.go("setup");
    if (await this.sound(this.busy)) this.beat();
  }
  /** The set-up beat with an arrow on each beat to swipe. */
  private beat() {
    const { period, listen, swipe } = SETUP, length = (listen + swipe + 1) * period;
    this.beats = Array.from({ length: listen + swipe }, (_, i) => i * period);
    this.columns = [{ id: "", name: "", color: GROUNDS.rhythm, level: 1, away: false, gone: false, track: new Track({ format: 1, level: 1, notes: this.beats.slice(listen).map(t => ({ t, dir: "up" as const })) }) }];
    const buffer = this.deck.context().createBuffer(1, Math.ceil(length / 1000 * RATE), RATE), d = buffer.getChannelData(0);
    for (let b = 0; b < listen + swipe; b++) for (let i = 0, o = Math.round(b * period / 1000 * RATE); i < RATE * 0.12; i++) d[o + i] = 0.7 * Math.sin(2 * Math.PI * (b < listen ? 660 : b % 4 ? 880 : 1175) * i / RATE) * Math.exp(-i / RATE * 40) * Math.min(1, i / 30);
    this.deck.load(buffer, 0, length); this.deck.run(0, 1200);
  }
  private endSetup() {
    this.deck.stop();
    const found = calibrate(this.errors); this.setupOk = Boolean(found);
    if (found) { this.library.saved.tv = found.tv; for (const [id, s] of Object.entries(found.players)) this.shifts.set(id, s); }
    this.library.saved.ready = true; this.library.save(); this.stage = "done"; this.row = 0; this.changed();
  }

  // ── Correcting the arrows of an own song, with the arrows running along ──
  private async openFix(song: Song) {
    if (song.tune) return;
    this.song = song; this.deck.stop(); this.go("loading"); const turn = this.busy;
    try { this.song = (await this.library.ready(song)).song; if (turn === this.busy && await this.sound(turn)) { this.go("fix"); this.taps = []; await this.demo(0); } }
    catch (e) { if (turn === this.busy) { this.toSongs(); this.say(this.library.why(e)); } }
  }
  private async demo(at: number) {
    const turn = this.busy, { buffer, from, length, charts, beats } = await this.library.ready(this.song);
    if (turn !== this.busy || this.screen !== "fix") return;
    this.beats = beats; this.columns = [{ id: "", name: "", color: GROUNDS.rhythm, level: 1, track: new Track(charts[1]), away: false, gone: false }];
    this.deck.load(buffer, from, length); this.deck.run(at < length - 5000 ? at : 0, 400);
  }
  private fix(id: string) {
    const f = this.song.fix, at = Math.max(0, this.deck.at(performance.now()));
    const ok = id === "half" ? this.library.setFix(this.song, { speed: f.speed / 2 }) : id === "double" ? this.library.setFix(this.song, { speed: f.speed * 2 })
      : id === "reset" ? this.library.setFix(this.song, { speed: 1, bpm: 0, shift: 0 }) : this.library.setFix(this.song, { shift: Math.max(-300, Math.min(300, f.shift + (id === "earlier" ? -10 : 10))) });
    if (!ok) this.say(id === "half" ? "It can't go slower" : "It can't go faster");
    this.taps = []; void this.demo(at); this.changed();
  }
  private tap() {
    const now = performance.now(); if (now - (this.taps.at(-1) ?? now) > 2000) this.taps = [];
    this.taps.push(now); this.changed();
  }
  private tapped() {
    const n = this.taps.length, bpm = 60000 * (n - 1) / (this.taps[n - 1] - this.taps[0]); this.taps = [];
    if (n < 8) return;
    if (bpm < 50 || bpm > 210) { this.say("Tap once on every beat, between 50 and 210 a minute"); return; }
    this.library.setFix(this.song, { bpm: Math.round(bpm * 10) / 10, speed: 1 }); this.say(`Tapped: ${Math.round(bpm)} beats a minute`); void this.demo(Math.max(0, this.deck.at(performance.now())));
  }

  // ── Time ──
  /** Pause menu, hidden tab, or a sound card that went away: sound and arrows stop together. */
  setPaused(paused: boolean) { this.paused = paused; if (paused) this.hold(); else this.release(); }
  setHidden(hidden: boolean) { this.hidden = hidden; if (hidden) this.hold(); else this.release(); }
  private hold() {
    if (this.screen === "setup" && this.stage === "run") { this.deck.stop(); this.openSetup(); return; }
    if (this.held || (this.screen !== "play" && this.screen !== "fix")) return;
    this.held = true; this.heldAt = this.deck.at(performance.now()); this.deck.stop(); this.changed();
  }
  private release() {
    if (!this.held || this.paused || this.hidden) return;
    if (!this.deck.on) { this.needSound = true; void this.wake(); this.changed(); return; }
    this.held = false;
    const at = this.heldAt - 2000; // two seconds back, and 3-2-1 over it
    if (at <= 0) { this.deck.run(0, RULES.countdown); this.resumeAt = 0; } else { this.deck.run(at, 1000); this.resumeAt = this.heldAt; }
    this.changed();
  }
  /** Song time for the picture. */
  get time() { return this.held ? this.heldAt : this.deck.at(performance.now()); }
  frame() {
    this.deck.tick(performance.now());
    if (this.deck.playing && !this.held && !this.deck.on) { this.needSound = true; this.hold(); }
    if (this.held && this.needSound && this.deck.on) { this.needSound = false; this.release(); }
    if (this.held || !this.deck.playing) return;
    const t = this.time;
    if (this.screen === "play") { this.engine.advance(t - this.library.saved.tv); if (this.engine.phase === "finished") this.finish(); }
    else if (this.screen === "setup" && t > (SETUP.listen + SETUP.swipe) * SETUP.period + 150) { if (this.stage === "run") this.endSetup(); else { this.deck.stop(); this.changed(); } }
    else if (this.screen === "fix") {
      if (this.taps.length && performance.now() - this.taps.at(-1)! > 1600) { this.tapped(); this.changed(); }
      if (this.beats.length && t > this.beats.at(-1)! + 500) void this.demo(0);
    }
  }
  get countdown() { const left = this.resumeAt - this.time; return this.screen === "play" && !this.held && left > 0 ? Math.min(3, Math.ceil(left / 1000)) : 0; }

  // ── What others see ──
  status(id: string, lead: boolean): RhythmStatus {
    const track = this.screen === "play" ? this.engine.tracks.get(id) : undefined, row = this.screen === "results" ? this.rows.find(r => r.id === id) : undefined, focus = lead ? this.current() : undefined;
    const running = this.screen === "play" && !this.held && this.deck.playing;
    return {
      playerId: id, screen: this.screen, level: track?.level ?? this.level(id), shift: this.shifts.get(id) ?? 0, playing: Boolean(track), queue: this.lineup.place(id), lead,
      focus: focus?.label ?? "", hint: focus?.hint ?? "", song: this.screen === "songs" ? "" : this.song.title, live: running || (this.screen === "setup" && this.stage === "run"), countdown: this.countdown, setUp: this.screen === "setup" && this.stage === "done",
      score: track?.score ?? row?.score ?? 0, combo: track?.combo ?? 0, verdict: track?.last?.verdict ?? null, beats: track ? track.counts.PERFECT + track.counts.GREAT + track.counts.GOOD + track.counts.MISS : this.errors[id]?.length ?? 0,
      place: row?.place ?? 0, players: this.rows.length, accuracy: track?.accuracy ?? row?.accuracy ?? 0, best: row?.best ?? 0, out: row?.next === "line",
    };
  }
  get ids() { return this.people.keys(); }
  view() { return { title: this.song.title, t: this.time - this.library.saved.picture, heard: this.time - this.library.saved.tv, beats: this.beats, length: this.screen === "play" ? this.engine.length : 0, columns: this.deck.playing || this.held ? this.columns : [], countdown: this.countdown }; }
  snapshot(): Snapshot {
    const who = (id: string) => this.people.get(id), list = (ids: string[]) => ids.flatMap(id => who(id) ?? []), s = this.library.saved, chosen = this.screen === "songs" ? this.chosen : this.song;
    return {
      screen: this.screen, items: this.items(), side: this.side(), col: this.col, row: this.row, songRow: this.library.songs.indexOf(chosen), song: chosen.title, part: this.song.part, note: this.note, needSound: this.needSound, held: this.held,
      setup: { stage: this.stage, ok: this.setupOk, tv: s.tv, picture: s.picture, beat: this.stage === "run" && this.deck.playing ? Math.floor(this.deck.at(performance.now()) / SETUP.period) : -1, swiped: list([...this.lineup.seats, ...this.lineup.line]).map(p => ({ name: p.name, color: p.color, count: this.errors[p.id]?.length ?? 0 })) },
      fix: { bpm: this.screen === "fix" ? Math.round(this.library.fixed(this.song).grid.bpm) : 0, shift: this.song.fix.shift, taps: this.taps.length },
      rows: this.rows, seats: list(this.lineup.seats), line: list(this.lineup.line), people: this.people.size, songs: this.library.songs.length,
      mine: this.library.mine, removing: this.screen === "remove" ? { title: this.removing[0].title, count: this.removing.length, space: this.library.mine.space } : null,
    };
  }
  close() { this.busy++; clearTimeout(this.noteTimer); this.deck.close(); this.library.onChange = this.library.onSay = this.library.onGone = () => {}; this.library.rest(); }
}
export const MAX_AT_ONCE = PLACES;
