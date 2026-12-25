import { useCallback, useEffect, useState } from "react";
import QRCode from "qrcode";
import { addresses, chosenAddress, nextAddress, type Address, type LocalAddresses } from "@/lib/address";

/** What a guest needs: the link, the short address to type by hand (phones are sent on to /join), and the QR code. */
export interface JoinLink { url: string; address: string; qr: string; kind: Address["kind"]; at: number; of: number }

const REMEMBER = "nexus-address";
const remembered = () => { try { return localStorage.getItem(REMEMBER); } catch { return null; } };

async function make(roomCode: string, list: Address[], now: Address): Promise<JoinLink> {
  const target = new URL("/join", window.location.origin);
  target.hostname = now.address;
  target.searchParams.set("code", roomCode);
  // Dark on light: many phone cameras don't read an inverted code. The edge of 4 modules belongs to it, and whoever shows it puts
  // something light behind it. Drawn as lines, so it is sharp in every size. The colour is --np-ink of look.css.
  const drawn = await QRCode.toString(target.toString(), { type: "svg", margin: 4, color: { dark: "#12291b", light: "#0000" } });
  const qr = `data:image/svg+xml,${encodeURIComponent(drawn)}`;
  return { url: target.toString(), address: target.host, qr, kind: now.kind, at: list.indexOf(now) + 1, of: list.length };
}

/** The invitation, and a way to try the computer's other addresses. `shown`: the computer is asked again each time the QR code appears. */
export function useJoinLink(roomCode: string, shown: boolean) {
  const [known, setKnown] = useState<{ list: Address[]; choice: string | null } | null>(null);
  const [link, setLink] = useState<JoinLink | null>(null);
  const refresh = useCallback(() => {
    const host = window.location.hostname;
    fetch("/api/local-ip", { cache: "no-store" }).then(r => r.json() as Promise<LocalAddresses>)
      .then(local => setKnown(old => ({ list: addresses(host, local), choice: old ? old.choice : remembered() })))
      .catch(() => setKnown(old => old ?? { list: addresses(host, null), choice: null })); // No answer: keep what worked.
  }, []);
  useEffect(() => {
    if (!shown) return;
    refresh();
    window.addEventListener("online", refresh);
    return () => window.removeEventListener("online", refresh);
  }, [shown, refresh]);
  useEffect(() => {
    if (!roomCode || !known) return;
    let stale = false;
    void make(roomCode, known.list, chosenAddress(known.list, known.choice)).then(made => { if (!stale) setLink(made); });
    return () => { stale = true; };
  }, [roomCode, known]);
  const next = () => {
    if (!known) return;
    const choice = nextAddress(known.list, chosenAddress(known.list, known.choice).address).address;
    try { localStorage.setItem(REMEMBER, choice); } catch { /* private window: until the page closes */ }
    setKnown({ ...known, choice });
  };
  return { link, next, refresh };
}
