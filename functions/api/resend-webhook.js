import { readRequestText, json, checkoutRequestMode } from "../../src/checkout-shared.js";
import { assertDatabaseMode, query } from "../../src/orders.js";
import { applyDeliveryEvents } from "../../src/order-notifications.js";

const statuses = {
  "email.delivered": "delivered",
  "email.delivery_delayed": "delayed",
  "email.bounced": "bounced",
  "email.failed": "failed",
  "email.suppressed": "suppressed",
};

async function validSignature(request, body, secret) {
  if (!secret?.startsWith("whsec_")) return false;
  const id = request.headers.get("svix-id");
  const timestamp = request.headers.get("svix-timestamp");
  const signatures = request.headers.get("svix-signature")?.split(" ") || [];
  if (!id || !timestamp || !/^\d+$/.test(timestamp) || Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) return false;
  const key = await crypto.subtle.importKey(
    "raw", Uint8Array.from(atob(secret.slice(6)), (value) => value.charCodeAt(0)), { name: "HMAC", hash: "SHA-256" }, false, ["verify"],
  );
  const signed = new TextEncoder().encode(`${id}.${timestamp}.${body}`);
  for (const signature of signatures) {
    if (!signature.startsWith("v1,")) continue;
    try {
      const bytes = Uint8Array.from(atob(signature.slice(3)), (value) => value.charCodeAt(0));
      if (await crypto.subtle.verify("HMAC", key, bytes, signed)) return true;
    } catch {}
  }
  return false;
}

export async function onRequestPost({ env, request }) {
  if (!env.ORDER_DB || env.ORDER_MODE !== "live" || !env.RESEND_WEBHOOK_SECRET) return json(404, { error: "Endpoint unavailable." });
  try {
    if (checkoutRequestMode({env, request})) return json(404, { error: "Endpoint unavailable." });
    await assertDatabaseMode(env.ORDER_DB, env.ORDER_MODE);
    const body = await readRequestText(request, 512 * 1024);
    if (!await validSignature(request, body, env.RESEND_WEBHOOK_SECRET)) return json(400, { error: "Invalid email event signature." });
    const event = JSON.parse(body);
    const status = Object.hasOwn(statuses, event.type) && statuses[event.type];
    const messageId = event.data?.email_id;
    if (status && typeof messageId === "string") {
      await query(env.ORDER_DB, `INSERT INTO email_events (event_id, message_id, status, occurred)
        VALUES (?, ?, ?, ?) ON CONFLICT(event_id) DO NOTHING`,
      request.headers.get("svix-id"), messageId, status, Date.parse(event.created_at) || Date.now()).run();
      await applyDeliveryEvents(env.ORDER_DB, messageId);
    }
    return json(200, { received: true });
  } catch {
    return json(503, { error: "Email event could not be saved. Please retry." });
  }
}
