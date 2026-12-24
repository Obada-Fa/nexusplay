// Plain JavaScript: server.js uses this too, and must run on a Node that can't read TypeScript.

// Addresses only this computer or its own tunnels can reach: Docker, virtual machines, VPNs.
const VIRTUAL = /^(lo|docker|br-|veth|virbr|vmnet|vbox|virtualbox|vmware|vethernet|tailscale|zt|zerotier|wg|tun|tap|utun|awdl|llw|bridge)/i;
const WIFI = /^(wl|wi-?fi)/i;

/**
 * The address phones should open. A computer can have several: guests are on Wi-Fi, so that one goes first,
 * then a cable. LAN_IP overrides the choice.
 * @param {NodeJS.Dict<{ family: string | number; internal: boolean; address: string }[]>} nets from os.networkInterfaces()
 * @param {string} [chosen]
 */
export function lanIp(nets, chosen) {
  if (chosen) return chosen;
  const found = Object.entries(nets).flatMap(([name, list]) => (list ?? [])
    .filter(i => i.family === "IPv4" && !i.internal && !i.address.startsWith("169.254.")).map(i => ({ name, address: i.address })));
  /** @param {{ name: string }} i */
  const rank = i => VIRTUAL.test(i.name) ? 2 : WIFI.test(i.name) ? 0 : 1;
  return found.sort((a, b) => rank(a) - rank(b))[0]?.address ?? "localhost";
}
