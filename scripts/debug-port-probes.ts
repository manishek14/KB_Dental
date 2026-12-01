/**
 * Diagnostic probe listeners: log any inbound HTTP hit per port to
 * /tmp/probe-hits.log. Used to discover which container port the platform
 * edge dials for a given path prefix. Start detached:
 *   bash -c '(setsid bun scripts/debug-port-probes.ts < /dev/null > /tmp/probe-ports.log 2>&1 &); exit'
 */
import { appendFileSync } from "node:fs";

const PORTS = [
  3001, 3002, 3003, 3004, 3006, 3007, 5000, 5001, 5010, 8000, 8080, 8888, 9000,
  19000, 30001,
];

for (const port of PORTS) {
  try {
    Bun.serve({
      port,
      hostname: "0.0.0.0",
      fetch(req) {
        const url = new URL(req.url);
        appendFileSync(
          "/tmp/probe-hits.log",
          `${new Date().toISOString()} port=${port} path=${url.pathname}${url.search}\n`,
        );
        return new Response(`probe:${port}\n`, { status: 200 });
      },
    });
    console.log(`probe listening :${port}`);
  } catch (e) {
    console.log(`probe FAILED :${port} ${e}`);
  }
}
