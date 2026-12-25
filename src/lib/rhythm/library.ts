import { analyse, correct, excerpt, fingerprint, type Analysis } from "./analyse.ts";
import { cut, makeChart } from "./chart.ts";
import { RATE } from "./deck.ts";
import { describe, lengthOf, render, TUNES, type Tune } from "./songs.ts";
import type { Chart, Level } from "./types.ts";
import { askToKeep, BrowserVault, newId, same, space, VaultError, type Card, type Vault } from "./vault.ts";

export const OWN = { short: 90000, minLength: 20000, maxLength: 15 * 60000, maxBytes: 200 * 1024 * 1024, /** all songs together: a whole music folder dropped by accident must not fill the disk */ most: 100, mostBytes: 2e9 };
/** speed: factor on the tempo we heard. bpm: from tapping along. shift: arrows later (+) or earlier (−), ms. */
export interface Fix { speed: number; bpm: number; shift: number }
const NOFIX: Fix = { speed: 1, bpm: 0, shift: 0 };
/** file: only until the browser has its own copy. kept: "new" not written yet, "yes", "no" gone when the page closes. analysis: only while the song is in use. */
export interface Song { id: string; title: string; note: string; tune: Tune | null; file: File | null; name: string; size: number; modified: number; added: number; space: number; tries: number; kept: "new" | "yes" | "no"; state: "ready" | "waiting" | "busy" | "bad"; part: number; error: string; print: string; fix: Fix; analysis: Analysis | null }
interface Saved { tv: number; picture: number; ready: boolean; whole: boolean; fixes: Record<string, Fix>; best: Record<string, number> }

const KEY = "nexus:arrowjam", num = (v: unknown, lo: number, hi: number, or: number) => typeof v === "number" && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : or;
/** Skipped set-up: a guess between a TV in game mode and a soundbar. */
export const GUESS = 60;
/** What this TV remembers, in its own browser. Checked on reading, because anybody can edit it. */
export function readSaved(text: string | null): Saved {
  let s: Partial<Saved> = {}; try { s = JSON.parse(text ?? "") ?? {}; } catch { /* first time */ }
  const fixes: Saved["fixes"] = {}, best: Saved["best"] = {};
  for (const [k, f] of Object.entries(s.fixes ?? {}).slice(-300)) fixes[k] = { speed: num(f?.speed, 0.25, 4, 1), bpm: num(f?.bpm, 0, 210, 0), shift: num(f?.shift, -300, 300, 0) };
  for (const [k, v] of Object.entries(s.best ?? {}).slice(-900)) best[k] = num(v, 0, 100000, 0);
  return { tv: num(s.tv, -50, 350, GUESS), picture: num(s.picture, -300, 300, 0), ready: s.ready === true, whole: s.whole === true, fixes, best };
}
const readable = (name: string) => name.replace(/\.[a-z0-9]{2,5}$/i, "").replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, "").replace(/_/g, " ").trim().slice(0, 80) || "Song";
const clock = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.round(ms / 1000) % 60).padStart(2, "0")}`;
class Refused extends Error {}

const BUILT_IN = { file: null, name: "", size: 0, modified: 0, added: 0, space: 0, tries: 0, kept: "yes" as const, part: 1, error: "", fix: NOFIX, analysis: null };
const quote = (title: string) => `“${title}”`;
/** What the shared screen says about the owner's songs. */
export interface Mine { count: number; space: string; loose: number; why: string; promised: boolean }

/** All songs on this screen. Own files are copied into this browser and go nowhere else. */
export class Library {
  saved = readSaved(typeof localStorage === "undefined" ? null : localStorage.getItem(KEY));
  songs: Song[] = TUNES.map(t => ({ ...BUILT_IN, id: t.id, title: t.title, note: `${t.mood} · ${t.bpm} beats a minute · ${clock(lengthOf(t))}`, tune: t, state: "ready", print: t.id }));
  /** Off while a song plays: decoding a file takes the breath away from a slow computer. "copy": only writing files to the disk, for the menu and the other games. */
  allowed: boolean | "copy" = true;
  onChange = () => {};
  /** Something the people in front of the screen should read. */
  onSay = (text: string) => { void text; };
  /** A song leaves the list; everything below it moves up. */
  onGone = (index: number) => { void index; };
  private working = false;
  private wanted: Song | null = null;
  /** The song on the screen keeps its beats, whatever else is being prepared. */
  private inUse: Song | null = null;
  private decoded: { id: string; buffer: AudioBuffer } | null = null;
  private trouble: VaultError["kind"] | "" = "";
  private promised = false;
  private twice: string[] = [];
  private vault: Vault;
  private open: (file: Blob) => Promise<AudioBuffer>;
  /** The kept songs are in the list. Only their titles were read. */
  loaded: Promise<void>;

  constructor(vault: Vault = new BrowserVault(), open = decodeFile) { this.vault = vault; this.open = open; this.loaded = this.load(); }
  private async load() {
    try {
      const songs = (await this.vault.list()).map((c): Song => {
        const stuck = !c.print && c.tries >= 3, error = stuck ? "This file stopped the page three times. Remove it" : "";
        return { ...c, tune: null, file: null, kept: "yes", state: stuck ? "bad" : c.print ? "ready" : "waiting", part: c.print ? 1 : 0, error, note: stuck ? error : c.print ? c.note : "Making the arrows…", fix: this.saved.fixes[c.print] ?? NOFIX, analysis: null };
      });
      this.songs.splice(TUNES.length, 0, ...songs);
      if (songs.length) this.promised = await askToKeep(false);
    } catch (e) { this.trouble = e instanceof VaultError ? e.kind : "failed"; }
    this.onChange();
  }
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.saved)); } catch { /* private window: works without */ } }

  // ── Own songs come and go ──
  get own() { return this.songs.filter(s => !s.tune); }
  get mine(): Mine {
    const good = this.own.filter(s => s.state !== "bad"), loose = good.filter(s => s.kept === "no").length;
    const why = this.trouble === "off" ? "This browser keeps nothing. Is it a private window?" : this.trouble === "full" ? "The disk is full. Remove some songs" : "This browser couldn't save them";
    return { count: good.length, space: space(this.own.reduce((n, s) => n + (s.kept === "yes" ? s.space : 0), 0)), loose, why, promised: this.promised };
  }
  add(files: File[]) {
    let first = "", over = false;
    for (const file of files) {
      const known = this.own.find(s => s.name === file.name && s.size === file.size && s.modified === file.lastModified && s.state !== "bad");
      if (known) { first ||= known.id; this.twice.push(known.title); continue; }
      const own = this.own;
      if (own.length >= OWN.most || own.reduce((n, s) => n + s.size, 0) + Math.min(file.size, OWN.maxBytes) > OWN.mostBytes) { over = true; continue; }
      const song: Song = { id: newId(), title: readable(file.name), note: "Making the arrows…", tune: null, file, name: file.name, size: file.size, modified: file.lastModified, added: Date.now() + own.length / 1000, space: file.size, tries: 0, kept: "new", state: "waiting", part: 0, error: "", print: "", fix: NOFIX, analysis: null };
      if (file.size > OWN.maxBytes) this.refuse(song, "Too large: 200 MB is the most");
      this.songs.push(song); first ||= song.id;
    }
    if (over) this.onSay(`Not everything fits: at most ${OWN.most} songs or ${space(OWN.mostBytes)} together. Remove some first`);
    else this.tellTwice();
    void askToKeep(true).then(yes => { this.promised = yes; this.onChange(); });
    void this.work(); this.onChange();
    return first;
  }
  /** A song sent from a phone: added like one picked here, and answered when its arrows are made or it was refused.
   *  One that can't be used leaves the list again, since nobody may be at the mouse. */
  async receive(file: File): Promise<{ why: "" | "there" | "full" | "no"; title: string; text: string }> {
    await this.loaded;
    const before = new Set(this.songs), id = this.add([file]), song = this.songs.find(s => s.id === id), title = song?.title ?? readable(file.name);
    if (!song) return { why: "full", title, text: "" };
    if (before.has(song)) return { why: "there", title, text: "" };
    while ((song.state === "waiting" || song.state === "busy") && this.songs.includes(song)) await new Promise(r => setTimeout(r, 200));
    if (!this.songs.includes(song)) return this.twins.has(song) ? { why: "there", title, text: "" } : { why: "no", title, text: "It was removed on the TV" };
    if (song.state !== "bad") return { why: "", title, text: "" };
    const text = song.error.replace("This browser", "The TV");
    await this.remove([song]);
    return { why: "no", title, text };
  }
  private tellTwice() {
    const t = this.twice; this.twice = [];
    if (t.length) this.onSay(t.length > 1 ? `${t.length} songs were already in the list` : `${quote(t[0])} is already in the list`);
  }
  private refuse(song: Song, why: string) { song.state = "bad"; song.note = song.error = why; song.kept = "no"; song.file = null; song.analysis = null; }
  private take(song: Song) {
    const i = this.songs.indexOf(song); if (i < 0) return;
    this.songs.splice(i, 1); if (this.decoded?.id === song.id) this.decoded = null;
    this.onGone(i);
  }
  private drop(song: Song, twin: Song) {
    this.twice.push(twin.title); this.twins.set(song, twin); this.take(song);
    if (song.kept === "yes") void this.vault.remove([song.id]).catch(() => {});
  }
  /** Corrections and best scores stay: they come back with the same song. */
  async remove(songs: Song[]) {
    songs = songs.filter(s => !s.tune);
    for (const s of songs) this.take(s);
    this.onChange();
    try { await this.vault.remove(songs.map(s => s.id)); }
    catch (e) { if (e instanceof VaultError && e.kind !== "off") this.onSay("The browser couldn't delete the file. Try again after a reload"); }
    // There may be room now for what didn't fit.
    for (const s of this.own) if (s.kept === "no" && s.file) s.kept = "new";
    this.trouble = ""; void this.work(); this.onChange();
  }
  private card(s: Song): Card { return { id: s.id, title: s.title, name: s.name.slice(0, 300), size: s.size, modified: s.modified, added: s.added, note: s.print ? s.note : "", print: s.print, space: s.space, tries: s.tries }; }
  /** Copies one file into this browser. Without room the song still plays until the page closes. */
  private async keep(song: Song) {
    const file = song.file!;
    if (this.trouble === "off") { song.kept = "no"; return; }
    try {
      for (const other of this.own) if (other !== song && other.size === song.size && other.state !== "bad") {
        const copy = other.file ?? await this.vault.file(other.id);
        if (copy && await same(file, copy)) { this.drop(song, other); return; }
      }
      await this.vault.add(this.card(song), file);
      if (!this.songs.includes(song)) { await this.vault.remove([song.id]); return; } // removed meanwhile
      song.kept = "yes"; song.file = null;
      if (song.analysis) await this.vault.update(this.card(song), song.analysis);
    } catch (e) {
      if (song.kept === "yes") return;
      const kind = e instanceof VaultError ? e.kind : "failed";
      song.kept = "no"; if (this.trouble !== kind) { this.trouble = kind; this.onSay(`${this.mine.why}. ${quote(song.title)} plays until this page closes`); }
    }
  }
  private async write(song: Song, beats?: Analysis) { if (song.kept === "yes" && this.songs.includes(song)) try { await this.vault.update(this.card(song), beats); } catch { /* the arrows are made again after a reload */ } }
  /** One at a time. `first`: somebody is waiting for this one. */
  async work(first?: Song) {
    if (first) this.wanted = first;
    if (this.working) return;
    this.working = true;
    try {
      await this.loaded;
      for (;;) {
        const want = this.wanted?.state === "waiting" ? this.wanted : null, copy = !want && this.allowed ? this.own.find(s => s.kept === "new" && s.file) : undefined;
        if (copy) { await this.keep(copy); this.onChange(); continue; }
        const song = want ?? (this.allowed === true ? this.songs.find(s => s.state === "waiting") : undefined);
        if (!song) break;
        song.state = "busy"; song.tries++; this.onChange();
        await this.write(song);
        try { await this.prepare(song); song.state = "ready"; }
        catch (e) {
          if (song.kept === "yes") void this.vault.remove([song.id]).catch(() => {});
          this.refuse(song, e instanceof Refused ? e.message : "This browser can't read that file. MP3 and WAV always work");
        }
        this.onChange();
      }
    } finally { this.working = false; }
    this.tellTwice();
  }
  /** Nobody plays ArrowJam now: give the memory back. */
  rest() { this.allowed = "copy"; this.wanted = this.inUse = this.decoded = null; this.release(); void this.work(); }
  private release(except?: Song) { for (const s of this.own) if (s !== except && s !== this.inUse && s.kept === "yes" && s.state !== "busy") s.analysis = null; }
  private about(s: Song) {
    const a = this.fixed(s), g = a.grid;
    return `${Math.round(g.bpm)} beats a minute · ${clock(a.duration)}${a.confidence < 0.12 ? " · weak beat, arrows may be off" : ""}`;
  }
  private async decode(song: Song): Promise<AudioBuffer> {
    if (this.decoded?.id === song.id) return this.decoded.buffer;
    this.release(song); this.decoded = null; // before decoding the next one: a long song takes hundreds of MB
    const file = song.tune ? null : song.file ?? await this.vault.file(song.id).catch(() => null);
    if (!song.tune && !file) throw new Refused("The file is no longer in this browser. Add it again");
    const buffer = song.tune ? await render(song.tune, RATE) : await this.open(file!);
    this.decoded = { id: song.id, buffer };
    return buffer;
  }
  private async prepare(song: Song) {
    const buffer = await this.decode(song), n = buffer.length, mono = new Float32Array(n);
    let peak = 0;
    for (let c = 0; c < buffer.numberOfChannels; c++) { const d = buffer.getChannelData(c); for (let i = 0; i < n; i++) mono[i] += d[i] / buffer.numberOfChannels; }
    for (let i = 0; i < n; i += 5) peak = Math.max(peak, Math.abs(mono[i]));
    if (peak < 0.003) throw new Refused("There is no sound in this file");
    const { print, analysis } = await inWorker(mono, buffer.sampleRate, part => { song.part = part; this.onChange(); });
    if (analysis.grid.beats.length < 16) throw new Refused("No beat found in this one");
    // The same sound in another file: other tags, or saved again.
    const twin = this.own.find(s => s !== song && s.print === print && s.state !== "bad");
    if (twin) { this.drop(song, twin); return; }
    song.print = print; song.analysis = analysis; song.fix = this.saved.fixes[print] ?? NOFIX; song.part = 1; song.tries = 0;
    song.space = song.size + analysis.bands.byteLength * 1.25; song.note = this.about(song);
    await this.write(song, analysis);
  }
  /** Analysis with the corrections made by hand. */
  fixed(song: Song): Analysis {
    if (song.tune) return song.analysis ??= describe(song.tune);
    let a = song.analysis!; const f = song.fix;
    if (f.bpm) a = correct(a, { bpm: f.bpm });
    for (let s = f.speed; s > 1; s /= 2) a = correct(a, { double: true });
    for (let s = f.speed; s < 1; s *= 2) a = correct(a, { half: true });
    return f.shift ? correct(a, { shift: f.shift }) : a;
  }
  setFix(song: Song, fix: Partial<Fix>) {
    const before = song.fix; song.fix = { ...before, ...fix };
    if (song.fix.speed !== 1 && fix.speed && Math.abs(this.fixed(song).grid.bpm - this.fixed({ ...song, fix: before }).grid.bpm) < 1) { song.fix = before; return false; } // already as slow or fast as it goes
    const none = song.fix.speed === 1 && !song.fix.bpm && !song.fix.shift;
    if (none) delete this.saved.fixes[song.print]; else this.saved.fixes[song.print] = song.fix;
    this.save(); song.note = this.about(song); void this.write(song);
    return true;
  }
  /** Everything needed to play. Same song, corrections and length: the same arrows. */
  async ready(song: Song): Promise<{ song: Song; buffer: AudioBuffer; from: number; length: number; charts: Record<Level, Chart>; beats: number[] }> {
    while ((song.state === "waiting" || song.state === "busy") && this.songs.includes(song)) {
      if (this.allowed === "copy") throw new Refused("Stopped");
      void this.work(song); await new Promise(r => setTimeout(r, 60));
    }
    song = this.twins.get(song) ?? song; this.inUse = song;
    if (!this.songs.includes(song)) throw new Refused("It was removed");
    if (song.state === "bad") throw new Refused(song.error);
    const buffer = await this.decode(song);
    if (!song.tune && !(song.analysis ??= await this.vault.beats(song.id).catch(() => null))) await this.prepare(song);
    const a = this.fixed(song);
    const { from, to } = song.tune || this.saved.whole ? { from: 0, to: a.duration } : excerpt(a, OWN.short), end = to >= a.duration ? Infinity : to;
    const chart = (l: Level) => cut(makeChart(a, l), from, end);
    return { song, buffer, from, length: to - from, charts: { 0: chart(0), 1: chart(1), 2: chart(2) }, beats: a.grid.beats.filter(t => t >= from - 1 && t <= to).map(t => t - from) };
  }
  /** A song that turned out to be in the list already → the one that stayed. */
  private twins = new WeakMap<Song, Song>();
  why(e: unknown) { return e instanceof Refused ? e.message : "That song can't be played here"; }
}
async function decodeFile(file: Blob) {
  if (await duration(file) > OWN.maxLength) throw new Refused("Too long: 15 minutes is the most");
  const buffer = await new OfflineAudioContext(2, 1, RATE).decodeAudioData(await file.arrayBuffer());
  if (buffer.duration * 1000 > OWN.maxLength) throw new Refused("Too long: 15 minutes is the most");
  if (buffer.duration * 1000 < OWN.minLength) throw new Refused("Too short: a song needs at least 20 seconds");
  return buffer;
}
/** Length from the file's header, so a ten-hour file is refused before it fills the memory. */
function duration(file: Blob): Promise<number> {
  return new Promise(resolve => {
    const url = URL.createObjectURL(file), a = new Audio(), done = (ms: number) => { clearTimeout(timer); a.removeAttribute("src"); URL.revokeObjectURL(url); resolve(ms); };
    const timer = setTimeout(() => done(0), 4000);
    a.preload = "metadata"; a.onloadedmetadata = () => done(Number.isFinite(a.duration) ? a.duration * 1000 : 0); a.onerror = () => done(0); a.src = url;
  });
}
function inWorker(mono: Float32Array, rate: number, onPart: (part: number) => void): Promise<{ print: string; analysis: Analysis }> {
  let worker: Worker;
  try { worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" }); }
  catch { return Promise.resolve({ print: fingerprint(mono), analysis: analyse(mono, rate) }); }
  return new Promise((resolve, reject) => {
    const end = () => worker.terminate();
    worker.onmessage = ({ data }) => { if (data.part !== undefined) onPart(data.part); else { end(); if (data.done) resolve(data.done); else reject(new Error(data.failed)); } };
    worker.onerror = e => { end(); reject(new Error(e.message)); };
    worker.postMessage({ mono, rate }, [mono.buffer]);
  });
}
