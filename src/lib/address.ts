// Which address the QR code shows, and which one comes next when a phone can't open it.

/** From /api/local-ip. `fixed`: LAN_IP, chosen when the game was started. */
export interface LocalAddresses { fixed: string | null; all: Address[] }
/** "page": the address this page was opened with, when it isn't one of the computer's own; "none": no network at all. */
export interface Address { address: string; kind: "wifi" | "cable" | "virtual" | "fixed" | "page" | "none" }

const THIS_COMPUTER = ["localhost", "127.0.0.1", "[::1]"];

/** The addresses to try, in order. `local` is null when the computer didn't answer. */
export function addresses(pageHost: string, local: LocalAddresses | null): Address[] {
  if (local?.fixed) return [{ address: local.fixed, kind: "fixed" }];
  const all = local?.all ?? [];
  if (THIS_COMPUTER.includes(pageHost)) return all.length ? all : [{ address: pageHost, kind: "none" }];
  // Opened through a real address: phones can probably use that one as well, so it goes first.
  const own: Address = all.find(a => a.address === pageHost) ?? { address: pageHost, kind: "page" };
  return [own, ...all.filter(a => a !== own)];
}
/** The one somebody chose before, as long as the computer still has it; otherwise the likeliest. */
export const chosenAddress = (list: Address[], remembered: string | null) => list.find(a => a.address === remembered) ?? list[0];
/** The one after `address`; the first again after the last. */
export const nextAddress = (list: Address[], address: string) => list[(list.findIndex(a => a.address === address) + 1) % list.length];
