import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import net from "node:net";
import { setTimeout } from "node:timers/promises";
import { createBrowserFixture } from "./fixture.mjs";

const fixture = await createBrowserFixture();
const reservation = net.createServer();
reservation.listen(0, "127.0.0.1");
await once(reservation, "listening");
const { port } = reservation.address();
await new Promise((resolve) => reservation.close(resolve));
const origin = `http://127.0.0.1:${port}`;
const child = spawn(process.execPath, ["node_modules/wrangler/bin/wrangler.js", "pages", "dev", fixture.directory,
  "--ip", "127.0.0.1", "--port", String(port), "--compatibility-date", "2026-12-01"],
{ env: { ...process.env, WRANGLER_SEND_METRICS: "false" }, stdio: ["ignore", "pipe", "pipe"] });
let log = "";
child.stdout.on("data", (data) => { log += data; });
child.stderr.on("data", (data) => { log += data; });

try {
  let ready = false;
  for (let i = 0; i < 100; i++) {
    if (child.exitCode !== null) break;
    const response = await fetch(origin + "/").catch(() => null);
    if (response?.ok) {
      ready = true;
      await response.body.cancel();
      break;
    }
    await response?.body?.cancel();
    await setTimeout(200);
  }
  assert.ok(ready, log);
  for (const [route, status, canonical] of [
    ["/products/fixture-chain", 200, "/products/fixture-chain"],
    ["/products/fixture-old-url", 200, "/products/fixture-archived"],
    ["/collection-fixture-collection", 200, "/collection-fixture-collection"],
    ["/collection-previous-fixture", 200, "/collection-fixture-collection"],
    ["/stories/fixture-story", 200, "/stories/fixture-story"],
    ["/stories/earlier-fixture-story", 200, "/stories/fixture-story"],
    ["/types/fixture-chains", 200, "/types/fixture-chains"],
    ["/product?product=fixture-chain", 200],
    ["/products/unknown-fixture", 404],
    ["/unknown-fixture", 404],
  ]) {
    const response = await fetch(origin + route);
    assert.equal(response.status, status, route);
    if (canonical) {
      const text = await response.text();
      const link = text.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
      assert.ok(link, route);
      assert.equal(new URL(link).pathname, canonical);
    } else await response.body.cancel();
  }
  const redirect = await fetch(origin + "/collections.html", { redirect: "manual" });
  assert.equal(redirect.status, 301);
  assert.match(redirect.headers.get("location"), /\/weald(?:\.html)?$/);
  await redirect.body.cancel();
  console.log("Wrangler verified 11 routes, including aliases, canonicals, redirects and genuine 404s.");
} finally {
  if (child.exitCode === null && child.signalCode === null) {
    const stopped = once(child, "close");
    child.kill("SIGTERM");
    await stopped;
  }
  await fixture.dispose();
}
