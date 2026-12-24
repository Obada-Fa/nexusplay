import type { Analysis } from "./analyse.ts";

/** The small part of a kept song: enough for the list. The sound and the beats are read only when the song is needed. */
export interface Card { id: string; title: string; name: string; size: number; modified: number; added: number; note: string; print: string; space: number; /** how often its arrows were begun without an end */ tries: number }
/** "off": this browser keeps nothing. "full": no room. "failed": anything else. */
export class VaultError extends Error { kind: "off" | "full" | "failed"; constructor(kind: "off" | "full" | "failed", message = kind as string) { super(message); this.kind = kind; } }
export interface Vault {
  list(): Promise<Card[]>;
  add(card: Card, file: Blob): Promise<void>;
  update(card: Card, beats?: Analysis): Promise<void>;
  file(id: string): Promise<Blob | null>;
  beats(id: string): Promise<Analysis | null>;
  remove(ids: string[]): Promise<void>;
}
const text = (v: unknown, most: number) => typeof v === "string" ? v.slice(0, most) : "", count = (v: unknown) => typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : 0;
/** Anybody at this computer can edit what is stored, so it is checked on reading. */
export function readCard(v: unknown): Card | null {
  const c = v as Partial<Card> | null;
  if (!c || typeof c.id !== "string" || !/^own-[0-9a-f]{16}$/.test(c.id)) return null;
  return { id: c.id, title: text(c.title, 80) || "Song", name: text(c.name, 300), size: count(c.size), modified: count(c.modified), added: count(c.added), note: text(c.note, 120), print: text(c.print, 60), space: count(c.space), tries: count(c.tries) };
}
export function readBeats(v: unknown): Analysis | null {
  const a = v as Partial<Analysis> | null, floats = (x: unknown, n: number) => x instanceof Float32Array && x.length === n;
  const n = a?.onset instanceof Float32Array ? a.onset.length : 0, g = a?.grid;
  return a && a.version === 1 && n && floats(a.loud, n) && floats(a.bands, n * 8) && Number.isFinite(a.duration) && Number.isFinite(a.hop) && Number.isFinite(a.confidence)
    && g && Number.isFinite(g.bpm) && Array.isArray(g.beats) && g.beats.every(Number.isFinite) ? a as Analysis : null;
}
export const newId = () => `own-${Array.from(crypto.getRandomValues(new Uint8Array(8)), b => b.toString(16).padStart(2, "0")).join("")}`;

const STORES = ["songs", "files", "beats"] as const;
const problem = (e: unknown) => e instanceof VaultError ? e : new VaultError((e as DOMException | null)?.name === "QuotaExceededError" ? "full" : "failed", String(e));
/** Songs in this browser's own database. They never leave this computer. */
export class BrowserVault implements Vault {
  private db: Promise<IDBDatabase> | null = null;
  private open() {
    return this.db ??= new Promise<IDBDatabase>((resolve, reject) => {
      const off = (e?: unknown) => { this.db = null; reject(new VaultError("off", String(e ?? "blocked"))); };
      // Some private windows never answer.
      const timer = setTimeout(off, 5000);
      try {
        const r = indexedDB.open("nexus-arrowjam", 1);
        r.onupgradeneeded = () => { for (const s of STORES) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s); };
        r.onsuccess = () => {
          clearTimeout(timer); const db = r.result;
          db.onversionchange = () => { db.close(); this.db = null; }; db.onclose = () => { this.db = null; };
          resolve(db);
        };
        r.onerror = () => { clearTimeout(timer); off(r.error); };
      } catch (e) { clearTimeout(timer); off(e); }
    });
  }
  /** Everything in one step: done when it is on the disk, or not at all. */
  private async change(work: (store: (name: (typeof STORES)[number]) => IDBObjectStore) => void) {
    const db = await this.open();
    await new Promise<void>((resolve, reject) => {
      try {
        const t = db.transaction(STORES, "readwrite");
        t.oncomplete = () => resolve(); t.onabort = t.onerror = () => reject(problem(t.error));
        work(name => t.objectStore(name));
      } catch (e) { reject(problem(e)); }
    });
  }
  private async read(name: (typeof STORES)[number], id?: string): Promise<unknown> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      try { const s = db.transaction(name).objectStore(name), r = id === undefined ? s.getAll() : s.get(id); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(problem(r.error)); }
      catch (e) { reject(problem(e)); }
    });
  }
  async list() { return (await this.read("songs") as unknown[]).flatMap(c => readCard(c) ?? []).sort((a, b) => a.added - b.added); }
  add(card: Card, file: Blob) { return this.change(s => { s("songs").put(card, card.id); s("files").put(file, card.id); }); }
  update(card: Card, beats?: Analysis) { return this.change(s => { s("songs").put(card, card.id); if (beats) s("beats").put(beats, card.id); }); }
  async file(id: string) { const f = await this.read("files", id); return f instanceof Blob ? f : null; }
  async beats(id: string) { return readBeats(await this.read("beats", id)); }
  remove(ids: string[]) { return this.change(s => { for (const id of ids) for (const name of STORES) s(name).delete(id); }); }
}
/** Asks the browser not to clear the songs by itself. true: promised. Only exists on localhost and https. */
export async function askToKeep(ask: boolean): Promise<boolean> {
  try { const s = navigator.storage; return await s.persisted() || (ask && await s.persist()); } catch { return false; }
}
export const space = (bytes: number) => bytes >= 1e9 ? `${(bytes / 1e9).toFixed(1)} GB` : bytes >= 1e7 ? `${Math.round(bytes / 1e6)} MB` : `${(bytes / 1e6).toFixed(1)} MB`;
/** Same bytes? Read in pieces, so two long songs don't fill the memory. */
export async function same(a: Blob, b: Blob, piece = 1 << 20) {
  if (a.size !== b.size) return false;
  for (let at = 0; at < a.size; at += piece) {
    const [x, y] = await Promise.all([a, b].map(async f => new Uint8Array(await f.slice(at, at + piece).arrayBuffer())));
    if (x.length !== y.length || x.some((v, i) => v !== y[i])) return false;
  }
  return true;
}
