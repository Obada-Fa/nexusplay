// Start of the Nexus TV kit's server.js: the same game server, with the pages next to it, on one port.
import { join } from "node:path";
process.env.NEXUS_WWW = join(import.meta.dirname, "www");
process.env.SOCKET_PORT = process.env.PORT || "8091";
await import("../server.js");
