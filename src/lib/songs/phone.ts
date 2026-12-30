import { getSocket, getSocketServerUrl } from "../socket.ts";
import type { SongOffer, SongState } from "@/types/socket";

/** The songs this phone is sending, one at a time. Kept outside React: they go on while other screens are shown. */
export interface Upload { key: number; file: File; state: "queued" | "asking" | "crowd" | "sending" | "tv" | "done" | "failed"; part: number; why: string; again: boolean; run: number }
const WHY: Record<string, string> = {
  large: "Too large. 200 MB is the most", empty: "That file is empty", closed: "ArrowJam was closed on the TV", there: "Already on the TV",
  full: "The TV is full. Remove some songs first", no: "The TV can't read that file", many: "This phone has sent enough for now",
  lost: "Connection lost", join: "Connection lost", tv: "The TV lost the connection", slow: "It took too long", disk: "No room for it on the TV's computer",
};
/** The same file sent again would only fail again. */
const HOPELESS = ["large", "empty", "there", "no"];
let list: Upload[] = [], next = 0, room = "", running = false, input: HTMLInputElement | null = null, sending: { key: number; xhr: XMLHttpRequest; id: string } | null = null;
const listeners = new Set<() => void>();
export const uploads = () => list;
export const watch = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
function change(to: Upload[]) { list = to; for (const f of listeners) f(); }
const set = (u: Upload, patch: Partial<Upload>) => { if (current(u)) change(list.map(x => x.key === u.key ? Object.assign(u, patch) : x)); };
/** Still wanted: not cancelled, cleared or begun again. */
const current = (u: Upload) => list.some(x => x === u) && u.run === runs.get(u);
const runs = new WeakMap<Upload, number>();
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));

/** Another room: nothing of the old one goes on. (Not by player: a restarted server gives the same phone a new one.) */
export function claim(roomCode: string) {
  if (roomCode === room) return;
  room = roomCode; sending?.xhr.abort(); sending = null; change([]);
}
/** The phone's own file chooser. The field lives on the page itself, so it survives whatever the screen does meanwhile. */
export function choose(roomCode: string) {
  if (!input) {
    input = document.createElement("input");
    Object.assign(input, { type: "file", multiple: true, hidden: true, accept: "audio/*,video/*,.mp3,.m4a,.ogg,.opus,.flac,.wav,.aac,.mp4,.webm,.mov" });
    document.body.appendChild(input);
  }
  input.onchange = () => {
    const files = [...input!.files ?? []].slice(0, 20);
    input!.value = "";
    // What ended well makes room.
    change([...list.filter(u => u.state !== "done"), ...files.map((file): Upload => ({ key: ++next, file, state: "queued", part: 0, why: "", again: false, run: 0 }))]);
    void pump(roomCode);
  };
  input.click();
}
export function drop(u: Upload) {
  if (sending?.key === u.key) { sending.xhr.abort(); getSocket().emit("song_cancel", { id: sending.id }); }
  change(list.filter(x => x.key !== u.key));
}
export function retry(u: Upload, roomCode: string) {
  change(list.map(x => x === u ? Object.assign(u, { state: "queued", part: 0, why: "", run: u.run + 1 }) : x));
  void pump(roomCode);
}
async function pump(roomCode: string) {
  if (running) return;
  running = true;
  try {
    for (let u; (u = list.find(x => x.state === "queued"));) {
      runs.set(u, u.run);
      const why = await send(u, roomCode);
      set(u, why ? { state: "failed", why: WHY[why] ?? why, again: why in WHY && !HOPELESS.includes(why) } : { state: "done" });
    }
  } finally { running = false; }
}
/** null: no answer, which is what a lost connection looks like. */
function ask<T>(emit: (done: (error: Error | null, answer: T) => void) => void): Promise<T | null> {
  return new Promise(resolve => emit((error, answer) => resolve(error ? null : answer)));
}
const offer = (u: Upload, roomCode: string) => ask<SongOffer>(done => getSocket().timeout(6000).emit("song_offer", { roomCode, name: u.file.name, size: u.file.size, modified: u.file.lastModified }, done));
const state = (id: string) => ask<SongState>(done => getSocket().timeout(6000).emit("song_status", { id }, done));
/** "": it is on the TV. Else why not. */
async function send(u: Upload, roomCode: string): Promise<string> {
  set(u, { state: "asking" });
  let ticket: Extract<SongOffer, { ok: true }>;
  for (let misses = 0; ;) {
    if (!current(u)) return "lost";
    // Right after the file chooser the phone may still be on its way back into its seat.
    const a = getSocket().connected ? await offer(u, roomCode) : null;
    if (a?.ok) { ticket = a; break; }
    if (a && (a.why === "crowd" || a.why === "playing")) set(u, { state: "crowd" });
    else if (a && a.why !== "join") return a.why;
    else if (++misses > 12) return "lost";
    await wait(a?.why === "crowd" || a?.why === "playing" ? 2000 : 1000);
  }
  if (!current(u)) { getSocket().emit("song_cancel", { id: ticket.id }); return "lost"; }
  const arrived = await new Promise<boolean>(resolve => {
    const xhr = new XMLHttpRequest(); // fetch can't say how far an upload is
    sending = { key: u.key, xhr, id: ticket.id };
    xhr.open("POST", `${getSocketServerUrl()}/song/${ticket.id}`);
    xhr.setRequestHeader("Authorization", `Bearer ${ticket.ticket}`);
    xhr.setRequestHeader("Content-Type", "application/octet-stream");
    xhr.upload.onprogress = e => { if (e.lengthComputable) set(u, { part: e.loaded / e.total }); };
    xhr.onload = () => resolve(xhr.status === 204);
    xhr.onerror = xhr.onabort = () => resolve(false);
    set(u, { state: "sending" });
    xhr.send(u.file);
  });
  sending = null;
  if (arrived) set(u, { state: "tv", part: 1 });
  // The server knows how it ended; ask until it says.
  for (let misses = 0; current(u);) {
    const s = getSocket().connected ? await state(ticket.id) : null;
    if (s?.state === "done") return s.why === "no" && s.text ? s.text : s.why ?? "";
    if (s && s.state !== "join") {
      misses = 0;
      if (!arrived && s.state !== "waiting") { getSocket().emit("song_cancel", { id: ticket.id }); return "lost"; }
    } else if (++misses > 20) return "lost";
    await wait(1000);
  }
  return "lost";
}
