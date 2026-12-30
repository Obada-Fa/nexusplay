import type { Show } from "../rhythm/show.ts";
import type { getSocket } from "../socket.ts";
import type { SongReady } from "@/types/socket";

/** The TV's side of songs sent from phones (relay.js): says when it takes them, fetches one at a time and answers. */
export function takeSongs(socket: ReturnType<typeof getSocket>, show: Show, server: string, onComing: (text: string) => void) {
  const coming = new Map<string, string>(), waiting: SongReady[] = [];
  let told: boolean | null = null, busy = false, over = false;
  const tell = () => {
    const names = [...new Set(coming.values())];
    onComing(!names.length ? "" : names.length === 1 ? `${names[0]} is adding a song` : `${names.slice(0, -1).join(", ")} and ${names.at(-1)} are adding songs`);
  };
  const incoming = ({ id, from }: { id: string; from: string }) => { coming.set(id, from); tell(); };
  const ready = (song: SongReady) => { waiting.push(song); };
  const gone = ({ id }: { id: string }) => {
    coming.delete(id); tell();
    const i = waiting.findIndex(s => s.id === id); if (i >= 0) waiting.splice(i, 1);
  };
  const again = () => { told = null; };
  socket.on("song_incoming", incoming); socket.on("song_ready", ready); socket.on("song_gone", gone); socket.on("room_created", again);

  async function take({ id, key, from, name, size, modified }: SongReady) {
    busy = true;
    try {
      let file: File;
      try {
        const answer = await fetch(`${server}/song/${id}`, { headers: { Authorization: `Bearer ${key}` }, cache: "no-store" });
        if (!answer.ok) throw new Error(String(answer.status));
        const blob = await answer.blob();
        if (blob.size !== size) throw new Error("cut off");
        file = new File([blob], name, { lastModified: modified });
      } catch { socket.emit("song_result", { id, why: "no", text: "The TV couldn't get it. Try again" }); return; }
      socket.emit("song_taken", { id });
      const { why, text } = await show.receive(file, from);
      socket.emit("song_result", { id, why, text });
    } finally { coming.delete(id); busy = false; if (!over) tell(); }
  }
  return {
    /** Every frame. */
    tick() {
      if (show.taking !== told && socket.connected) { told = show.taking; socket.emit("song_taking", { open: told }); }
      if (show.taking && !busy && waiting.length) void take(waiting.shift()!);
    },
    stop() {
      over = true; socket.emit("song_taking", { open: false });
      socket.off("song_incoming", incoming); socket.off("song_ready", ready); socket.off("song_gone", gone); socket.off("room_created", again);
    },
  };
}
