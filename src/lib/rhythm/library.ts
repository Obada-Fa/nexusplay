import { analyse, correct, excerpt, fingerprint, type Analysis } from "./analyse.ts";
import { cut, makeChart } from "./chart.ts";
import { RATE } from "./deck.ts";
import { describe, lengthOf, render, TUNES, type Tune } from "./songs.ts";
import type { Chart, Level } from "./types.ts";

export const OWN = { short: 90000, minLength: 20000, maxLength: 15 * 60000, maxBytes: 200 * 1024 * 1024 };
/** speed: factor on the tempo we heard. bpm: from tapping along. shift: arrows later (+) or earlier (−), ms. */
export interface Fix { speed: number; bpm: number; shift: number }
const NOFIX: Fix = { speed: 1, bpm: 0, shift: 0 };
export interface Song { id: string; title: string; note: string; tune: Tune | null; file: File | null; state: "ready" | "waiting" | "busy" | "bad"; part: number; error: string; print: string; fix: Fix; analysis: Analysis | null }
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

/** All songs on this screen. Own files stay in this page: nothing is uploaded or stored, only the corrections are. */
export class Library {
  saved = readSaved(typeof localStorage === "undefined" ? null : localStorage.getItem(KEY));
  songs: Song[] = TUNES.map(t => ({ id: t.id, title: t.title, note: `${t.mood} · ${t.bpm} beats a minute · ${clock(lengthOf(t))}`, tune: t, file: null, state: "ready", part: 1, error: "", print: t.id, fix: NOFIX, analysis: null }));
  /** Off while a song plays: decoding a file takes the breath away from a slow computer. */
  allowed = true;
  onChange = () => {};
  private working = false;
  private count = 0;
  private kept: { id: string; buffer: AudioBuffer } | null = null;

  save() { try { localStorage.setItem(KEY, JSON.stringify(this.saved)); } catch { /* private window: works without */ } }
  add(files: File[]) {
    let first = "";
    for (const file of files) {
      const known = this.songs.find(s => s.file && s.file.name === file.name && s.file.size === file.size && s.file.lastModified === file.lastModified);
      if (known) { first ||= known.id; continue; }
      const song: Song = { id: `own${++this.count}`, title: readable(file.name), note: "Making the arrows…", tune: null, file, state: "waiting", part: 0, error: "", print: "", fix: NOFIX, analysis: null };
      if (file.size > OWN.maxBytes) { song.state = "bad"; song.note = song.error = "Too large: 200 MB is the most"; }
      this.songs.push(song); first ||= song.id;
    }
    void this.work(); this.onChange();
    return first;
  }
  /** One at a time. `first`: somebody is waiting for this one. */
  async work(first?: Song) {
    if (this.working) return;
    this.working = true;
    try {
      for (;;) {
        const song = first?.state === "waiting" ? first : this.allowed ? this.songs.find(s => s.state === "waiting") : undefined;
        if (!song) break;
        song.state = "busy"; this.onChange();
        try { await this.prepare(song); song.state = "ready"; song.note = this.about(song); }
        catch (e) { song.state = "bad"; song.note = song.error = e instanceof Refused ? e.message : "This browser can't read that file. MP3 and WAV always work"; }
        this.onChange();
      }
    } finally { this.working = false; }
  }
  private about(s: Song) {
    const a = this.fixed(s), g = a.grid;
    return `${Math.round(g.bpm)} beats a minute · ${clock(a.duration)}${a.confidence < 0.12 ? " · weak beat, arrows may be off" : ""}`;
  }
  private async decode(song: Song): Promise<AudioBuffer> {
    if (this.kept?.id === song.id) return this.kept.buffer;
    this.kept = null; // before decoding the next one: a long song takes hundreds of MB
    let buffer: AudioBuffer;
    if (song.tune) buffer = await render(song.tune, RATE);
    else {
      const file = song.file!, length = await duration(file);
      if (length > OWN.maxLength) throw new Refused("Too long: 15 minutes is the most");
      buffer = await new OfflineAudioContext(2, 1, RATE).decodeAudioData(await file.arrayBuffer());
      if (buffer.duration * 1000 > OWN.maxLength) throw new Refused("Too long: 15 minutes is the most");
      if (buffer.duration * 1000 < OWN.minLength) throw new Refused("Too short: a song needs at least 20 seconds");
    }
    this.kept = { id: song.id, buffer };
    return buffer;
  }
  private async prepare(song: Song) {
    const buffer = await this.decode(song), n = buffer.length, mono = new Float32Array(n);
    let peak = 0;
    for (let c = 0; c < buffer.numberOfChannels; c++) { const d = buffer.getChannelData(c); for (let i = 0; i < n; i++) mono[i] += d[i] / buffer.numberOfChannels; }
    for (let i = 0; i < n; i += 5) peak = Math.max(peak, Math.abs(mono[i]));
    if (peak < 0.003) throw new Refused("There is no sound in this file");
    const { print, analysis } = await inWorker(mono, buffer.sampleRate, part => { song.part = part; this.onChange(); });
    song.print = print; song.analysis = analysis; song.fix = this.saved.fixes[print] ?? NOFIX; song.part = 1;
    if (analysis.grid.beats.length < 16) throw new Refused("No beat found in this one");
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
    this.save(); song.note = this.about(song);
    return true;
  }
  /** Everything needed to play. Same song, corrections and length: the same arrows. */
  async ready(song: Song): Promise<{ buffer: AudioBuffer; from: number; length: number; charts: Record<Level, Chart>; beats: number[] }> {
    while (song.state === "waiting" || song.state === "busy") { void this.work(song); await new Promise(r => setTimeout(r, 60)); }
    if (song.state === "bad") throw new Refused(song.error);
    const buffer = await this.decode(song), a = this.fixed(song);
    const { from, to } = song.tune || this.saved.whole ? { from: 0, to: a.duration } : excerpt(a, OWN.short), end = to >= a.duration ? Infinity : to;
    const chart = (l: Level) => cut(makeChart(a, l), from, end);
    return { buffer, from, length: to - from, charts: { 0: chart(0), 1: chart(1), 2: chart(2) }, beats: a.grid.beats.filter(t => t >= from - 1 && t <= to).map(t => t - from) };
  }
  why(e: unknown) { return e instanceof Refused ? e.message : "That song can't be played here"; }
}
/** Length from the file's header, so a ten-hour file is refused before it fills the memory. */
function duration(file: File): Promise<number> {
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
