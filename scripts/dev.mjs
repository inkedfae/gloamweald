import { spawn } from "node:child_process";
import { once } from "node:events";
import chokidar from "chokidar";

const argumentsForWrangler = process.argv.slice(2);
const wrangler = "node_modules/wrangler/bin/wrangler.js";
let server;
let compile;
let timer;
let stopped = false;
let rebuilding = false;
let requested = false;

function run(args) {
  const child = spawn(process.execPath, args, { stdio: "inherit" });
  child.on("error", (error) => console.error(`Could not start ${args[0]}: ${error.message}`));
  return child;
}

async function stopChild(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  const ended = once(child, "close").catch(() => {});
  child.kill("SIGTERM");
  await ended;
}

async function rebuild() {
  if (rebuilding || stopped) return;
  rebuilding = true;
  requested = false;
  try {
    compile = run(["scripts/build.mjs"]);
    const [exit, signal] = await once(compile, "close");
    if (exit === 0 && !signal && !stopped) {
      await stopChild(server);
      if (!stopped) {
        const child = run([wrangler, "pages", "dev", "dist", "--ip", "127.0.0.1", ...argumentsForWrangler]);
        server = child;
        child.once("close", (code) => {
          if (server === child) server = undefined;
          if (code && !stopped) console.error("The local preview exited. Correct the error and save a file to retry.");
        });
      }
    } else if (!stopped) {
      console.error("The latest edits were not applied. Correct the errors to rebuild the preview.");
    }
  } catch (error) {
    if (!stopped) console.error(`Unable to rebuild the preview: ${error.message}`);
  } finally {
    compile = undefined;
    rebuilding = false;
    if (requested && !stopped) schedule();
  }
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
  await Promise.all([stopChild(compile), stopChild(server)]);
}
process.once("SIGINT", stop);
process.once("SIGTERM", stop);
await once(watcher, "ready");
await rebuild();
