// The game server with everything it needs in one file, for the kit (scripts/kit.mjs) and its test.
import { join } from "node:path";
import { build } from "esbuild";

export const bundleServer = outfile => build({
  entryPoints: [join(import.meta.dirname, "kit-server.mjs")], outfile,
  bundle: true, platform: "node", target: "node22.12", format: "esm", minifySyntax: true, legalComments: "inline", logLevel: "warning",
  external: ["bufferutil", "utf-8-validate"], // optional speed-ups of ws, which does without them
  banner: { js: 'import { createRequire } from "node:module";\nconst require = createRequire(import.meta.url);' },
});
