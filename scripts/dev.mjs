import { spawn } from "node:child_process";
import { once } from "node:events";
import chokidar from "chokidar";

const argumentsForWrangler = process.argv.slice(2);
const wrangler = process.platform === "win32" ? "node_modules/.bin/wrangler.cmd" : "node_modules/.bin/wrangler";
let server;
let compile;
let timer;
let stopped = false;
let rebuilding = false;
let requested = false;

function run(command, args) {
  return spawn(command, args, { stdio: "inherit", shell: process.platform === "win32" && command === wrangler });
}

async function rebuild() {
  if (rebuilding || stopped) return;
  rebuilding = true;
  requested = false;
  compile = run(process.execPath, ["scripts/build.mjs"]);
  const [exit] = await once(compile, "exit");
  compile = undefined;
  if (!exit && !stopped) {
    if (server && server.exitCode === null) {
      const ended = once(server, "exit");
      server.kill("SIGTERM");
      await ended;
    }
    if (!stopped) server = run(wrangler, ["pages", "dev", "dist", "--ip", "127.0.0.1", ...argumentsForWrangler]);
  } else if (!stopped) {
    console.error("The latest edits were not applied. Correct the errors to rebuild the preview.");
  }
  rebuilding = false;
  if (requested && !stopped) schedule();
}

function schedule() {
  requested = true;
  clearTimeout(timer);
  timer = setTimeout(rebuild, 180);
}

const watcher = chokidar.watch(["content", "assets", "schemas", "templates", "src", "functions",
  "index.html", "shop.html", "product.html", "type.html", "cart.html", "success.html", "weald.html",
  "about.html", "care.html", "contact.html", "script.js", "site-shell.js", "checkout.js", "weald.js",
  "preview-config.js", "style.css", "layout.css", "lore.css", "home.css", "weald.css", "checkout.css",
  "_headers", "_routes.json", "_redirects", "scripts/build", "scripts/build.mjs"], { ignoreInitial: true });
watcher.on("all", schedule);
async function stop() {
  stopped = true;
  clearTimeout(timer);
  await watcher.close();
  compile?.kill("SIGTERM");
  server?.kill("SIGTERM");
}
process.once("SIGINT", stop);
process.once("SIGTERM", stop);
await once(watcher, "ready");
await rebuild();
