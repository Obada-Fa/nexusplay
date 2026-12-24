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
export const savedRoom = () => read("sessionStorage", "nexus-room");
export const saveRoom = (code: string | null) => write("sessionStorage", "nexus-room", code);
