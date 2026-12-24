// Plain JavaScript: server.js uses this too, and must run on a Node that can't read TypeScript.

// Networks that exist only inside this computer (Docker, virtual machines). No phone can ever reach these.
const INSIDE = /^(lo\d*$|docker|br-|veth\w*$|virbr|vmnet|vbox|virtualbox|vmware|awdl|llw)/i;
// Tunnels and bridges: a guest's phone rarely can, but sometimes it's the only way.
const VIRTUAL = /^(vethernet|tailscale|zt|zerotier|wg|tun|tap|utun|bridge)/i;
const WIFI = /^(wl|wi-?fi)/i;

/**
 * The addresses of this computer that a phone could open, the likeliest first: guests are on Wi-Fi, so that
 * one leads, then a cable (or anything unknown), then VPNs. Only trying shows which one really works.
 * @param {NodeJS.Dict<{ family: string | number; internal: boolean; address: string }[]>} nets from os.networkInterfaces()
 * @returns {{ address: string, kind: "wifi" | "cable" | "virtual" }[]}
 */
export function lanAddresses(nets) {
  /** @type {{ address: string, kind: "wifi" | "cable" | "virtual" }[]} */
  const found = [];
  for (const [name, list] of Object.entries(nets)) {
    if (INSIDE.test(name)) continue;
    const kind = VIRTUAL.test(name) ? "virtual" : WIFI.test(name) ? "wifi" : "cable";
    for (const i of list ?? []) {
      if (i.family !== "IPv4" || i.internal || i.address.startsWith("169.254.") || found.some(f => f.address === i.address)) continue;
      found.push({ address: i.address, kind });
    }
  }
  const order = ["wifi", "cable", "virtual"];
  return found.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
}

/**
 * The address phones should open. LAN_IP overrides the choice.
 * @param {Parameters<typeof lanAddresses>[0]} nets
 * @param {string} [chosen]
 */
export function lanIp(nets, chosen) {
  return chosen?.trim() || lanAddresses(nets)[0]?.address || "localhost";
}
