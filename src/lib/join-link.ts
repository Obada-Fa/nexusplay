import QRCode from "qrcode";

export interface JoinLink { url: string; address: string; qr: string }

/** What a guest needs: the link, the short address to type by hand (phones are sent on to /join), and the QR code. */
export async function joinLink(roomCode: string): Promise<JoinLink> {
  const target = new URL("/join", window.location.origin);
  // Only swap in the LAN address when the page was opened on this machine;
  // opened through a LAN or Tailscale address, phones can use that same one.
  if (["localhost", "127.0.0.1"].includes(target.hostname)) {
    try {
      const { ip } = await (await fetch("/api/local-ip")).json();
      if (ip) target.hostname = ip;
    } catch {} // No answer: the link only works on this computer.
  }
  target.searchParams.set("code", roomCode);
  // Dark on white: many phone cameras don't read an inverted code.
  const qr = await QRCode.toDataURL(target.toString(), { width: 480, margin: 2, color: { dark: "#0a0a18", light: "#ffffff" } });
  return { url: target.toString(), address: target.host, qr };
}
