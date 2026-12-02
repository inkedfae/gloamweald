import { createReadStream, existsSync, statSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import { once } from "node:events";
import { chromium, firefox, webkit } from "playwright";

const types = {
  ".css": "text/css", ".gif": "image/gif", ".html": "text/html", ".jpg": "image/jpeg", ".js": "text/javascript",
  ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".webp": "image/webp", ".xml": "application/xml",
};
const defaults = {
  "/api/checkout-config": { configured: true, stripeConfigured: true, previewCheckout: false, currency: "AUD" },
  "/api/confirm-stripe-session": { paid: true, sessionID: "cs_test_fixture", paymentIntent: "pi_test_fixture" },
};

export const viewports = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "tablet", width: 820, height: 1180 },
  { name: "mobile", width: 390, height: 844 },
];

export async function openPreview(directory = "dist", endpoints = {}) {
  const root = path.resolve(directory);
  const server = http.createServer((request, response) => {
    const { pathname } = new URL(request.url, "http://localhost");
    if (pathname.startsWith("/api/")) {
      const result = endpoints[pathname] ?? defaults[pathname];
      response.writeHead(result ? 200 : 404, { "content-type": "application/json" }).end(JSON.stringify(result || {}));
      return;
    }
    let file = path.resolve(root, "." + decodeURIComponent(pathname === "/" ? "/index.html" : pathname));
    if (file.startsWith(root + path.sep)) {
      if (!path.extname(file)) file += ".html";
      if (!existsSync(file) && !existsSync(path.join(root, "404.html"))) {
        if (pathname.startsWith("/products/")) file = path.join(root, "product.html");
        if (pathname.startsWith("/types/")) file = path.join(root, "type.html");
      }
      const stat = statSync(file, { throwIfNoEntry: false });
      if (stat?.isFile()) {
        response.writeHead(200, { "content-type": types[path.extname(file)] || "application/octet-stream",
          "content-length": stat.size, "cache-control": "no-store" });
        createReadStream(file).pipe(response);
        return;
      }
    }
    response.writeHead(404, { "content-type": "text/html" });
    if (existsSync(path.join(root, "404.html"))) createReadStream(path.join(root, "404.html")).pipe(response);
    else response.end();
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const systemChromium = existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined;
  try {
    const name = process.env.GLOAMWEALD_BROWSER || "chromium";
    const engine = { chromium, firefox, webkit }[name];
    if (!engine) throw new Error("Choose chromium, firefox or webkit.");
    const browser = await engine.launch({ executablePath: name === "chromium" ? process.env.CHROMIUM_PATH || systemChromium : undefined });
    return {
      browser,
      origin: "http://127.0.0.1:" + server.address().port,
      async close() {
        await browser.close();
        server.close();
      },
    };
  } catch (error) {
    server.close();
    throw error;
  }
}

export async function browserContext(preview, options = {}) {
  const context = await preview.browser.newContext(options);
  await context.route("**/*", (route) => route.request().url().startsWith(preview.origin + "/") ? route.continue() : route.abort());
  return context;
}
