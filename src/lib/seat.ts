// What a phone remembers so a reload, a locked screen or a new QR scan returns it to its own seat.
// Storage can be blocked (private tabs), so every access may fail silently.
const read = (store: "localStorage" | "sessionStorage", key: string) => { try { return window[store].getItem(key) ?? ""; } catch { return ""; } };
const write = (store: "localStorage" | "sessionStorage", key: string, value: string | null) => {
  try { if (value) window[store].setItem(key, value); else window[store].removeItem(key); } catch {}
};
// crypto.randomUUID needs https; phones open this page over plain http on the LAN.
const newKey = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, "0")).join("");
const memory: Record<string, string> = {};
function key(store: "localStorage" | "sessionStorage", name: string) {
  const value = read(store, name) || memory[name] || newKey();
  memory[name] = value; write(store, name, value);
  return value;
}

export const seatKeys = () => ({ playerKey: key("localStorage", "nexus-player"), tabKey: key("sessionStorage", "nexus-tab") });
export const savedName = () => read("localStorage", "nexus-name");
export const saveName = (name: string) => write("localStorage", "nexus-name", name);

// The shared screen's room and the secret that proves it is the same screen. The tab copy survives a reload;
// the browser-wide copy lets a closed or crashed window come back, but only to a room no open tab is showing.
// A second tab with its own room (`main` false) leaves the browser-wide copy to the first one.
export interface HostRoom { roomCode: string; hostKey: string; reclaim: boolean; main: boolean }
export const newHostRoom = (main = true): HostRoom => ({ roomCode: String(Math.floor(1000 + Math.random() * 9000)), hostKey: newKey(), reclaim: false, main });
export function hostRoom(): HostRoom {
  const tab = read("sessionStorage", "nexus-host"), browser = read("localStorage", "nexus-host");
  const [, roomCode, hostKey] = (tab || browser).match(/^(\d{4}):([0-9a-f]{32})$/) ?? [];
  return roomCode ? { roomCode, hostKey, reclaim: !tab, main: !tab || tab === browser } : newHostRoom();
}
export function saveHostRoom({ roomCode, hostKey, main }: HostRoom) {
  write("sessionStorage", "nexus-host", `${roomCode}:${hostKey}`);
  if (main) write("localStorage", "nexus-host", `${roomCode}:${hostKey}`);
}

export const savedRoom = () => read("sessionStorage", "nexus-room");
export const saveRoom = (code: string | null) => write("sessionStorage", "nexus-room", code);
