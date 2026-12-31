// Lets an agent work the real app: `PODIUM_DRIVE=1 just dev`, then run.sh.
// Files, not a port: a web page cannot reach them.
import { mkdirSync, renameSync, statSync, watch, writeFileSync } from "node:fs";

/* global process */
const DIR = ".podium/drive";

export default function drive() {
  if (!process.env.PODIUM_DRIVE) return null;
  return {
    name: "podium-drive",
    apply: "serve",
    transformIndexHtml: () => [
      {
        tag: "script",
        attrs: { type: "module", src: "/scripts/drive/client.js" },
        injectTo: "body",
      },
    ],
    configureServer(server) {
      mkdirSync(DIR, { recursive: true });
      let last = 0;
      watch(DIR, (_, file) => {
        if (file !== "step.js") return;
        const at = statSync(`${DIR}/step.js`, { throwIfNoEntry: false })?.mtimeMs;
        // One write gives several events.
        if (!at || at === last) return;
        last = at;
        server.ws.send("drive:run", { at });
      });
      server.ws.on("drive:done", (result) => {
        // Whole or not there: run.sh waits for it.
        writeFileSync(`${DIR}/result.tmp`, JSON.stringify(result, null, 2));
        renameSync(`${DIR}/result.tmp`, `${DIR}/result.json`);
      });
    },
  };
}
