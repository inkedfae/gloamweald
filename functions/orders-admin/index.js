import { recheckOrder } from "../../src/order-providers.js";
import { adminIdentity } from "../../src/order-admin-auth.js";
import { resendNotification } from "../../src/order-notifications.js";
import { assertDatabaseMode, OrderError, orderByReference, query } from "../../src/orders.js";
import { readRequestText } from "../../src/checkout-shared.js";
import { discountExpiryDate, listDiscountCodes, saveDiscountCode, setDiscountCodeActive } from "../../src/order-discounts.js";

const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[char]);
const fulfilment = ["unfulfilled", "preparing", "fulfilled"];
const date = (value) => value ? new Intl.DateTimeFormat("en-AU", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Australia/Brisbane",
}).format(value) : "";
const headers = {
  "content-type": "text/html; charset=utf-8",
  "cache-control": "private, no-store",
  "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
  // Same-origin form submissions need their Origin header for the CSRF check.
  "referrer-policy": "same-origin",
  "x-robots-tag": "noindex, nofollow",
  "x-content-type-options": "nosniff",
};

function page(status, body, preview = false) {
  return new Response(`<!doctype html><html lang="en-AU"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
    <title>Gloamweald orders</title><style>body{font:16px/1.5 system-ui;margin:2em auto;max-width:65em;padding:0 1em}
    table{width:100%;border-collapse:collapse}th,td{text-align:left;border-bottom:1px solid #ccc;padding:.5em}
    td{overflow-wrap:anywhere}pre{white-space:pre-wrap;overflow-wrap:anywhere}button{font:inherit}</style>
    <h1>Gloamweald orders${preview ? " · test" : ""}</h1>${body}</html>`, {status, headers});
}

function detail(row, notifications, activity) {
  const order = JSON.parse(row.snapshot);
  const id = esc(row.reference);
  return `<p><a href="/orders-admin">All orders</a></p>
    <h2>${id}</h2><p>${esc(row.financial_status || row.state)} · ${esc(row.provider)} · ${esc(date(row.paid_at))}</p>
    <p>Provider order ${esc(row.provider_id)} · Payment ${esc(row.payment_id)}</p>
    ${row.refunded_minor == null ? "" : `<p>Verified refund total ${esc((row.refunded_minor / 100).toFixed(2))} ${esc(order.currency)}</p>`}
    <p>${esc(row.issue)}</p>
    <h3>Purchased pieces</h3>
    <table><thead><tr><th>Piece and options</th><th>Quantity</th><th>Unit price</th><th>Total</th></tr></thead><tbody>
    ${order.items.map((item) => `<tr><td>${esc(item.name)}</td><td>${esc(item.quantity)}</td>
      <td>${esc(item.unitAmount.toFixed(2))}</td><td>${esc(item.lineTotal.toFixed(2))}</td></tr>`).join("")}</tbody></table>
    <p>Subtotal ${esc(order.subtotal.toFixed(2))} · Shipping ${esc(order.shipping.amount.toFixed(2))}
      ${order.discount ? `· Discount ${esc(order.discount.code)} (${esc(order.discount.percent)}%) −${esc(order.discount.amount.toFixed(2))}` : ""}
      · Total ${esc(order.total.toFixed(2))} ${esc(order.currency)}</p>
    <h3>Customer and delivery</h3>
    <p>${esc(order.customer.name)} · ${esc(order.customer.email)} · ${esc(order.customer.phone)}</p>
    <p>${esc(order.shipping.label)}<br>${[order.customer.address1, order.customer.address2, order.customer.city, order.customer.state,
      order.customer.postcode, order.customer.country].filter(Boolean).map(esc).join(", ")}</p>
    ${order.notes ? `<p>Notes <br>${esc(order.notes)}</p>` : ""}
    ${order.legacy ? `<p>${esc(order.legacy)}</p>` : ""}
    <details><summary>Full saved record</summary><pre>${esc(JSON.stringify(order, null, 2))}</pre></details>
    <form method="post">
      <input type="hidden" name="id" value="${id}">
      ${row.provider_id ? "" : '<label>Provider order reference <input name="provider-id" maxlength="200" required></label>'}
      <button name="action" value="recheck-payment">Verify with payment provider</button>
    </form>
    <h3>Fulfilment</h3>
    ${row.state === "paid" ? `<form method="post"><input type="hidden" name="id" value="${id}">
      <label>Status <select name="fulfilment">${fulfilment.map((value) => `<option${value === row.fulfilment ? " selected" : ""}>${value}</option>`).join("")}</select></label>
      <label>Tracking <input name="tracking" maxlength="200" value="${esc(row.tracking)}"></label>
      <button name="action" value="fulfilment">Save</button></form>` : `<p>${esc(row.fulfilment)} · ${esc(row.tracking)}</p>`}
    <h3>Notifications</h3>
    ${notifications.map((n) => `<p>${esc(n.recipient)} · ${esc(n.status)} · ${esc(n.attempts)} attempts. ${esc(n.issue)}
      ${n.delivery_status ? ` Delivery: ${esc(n.delivery_status)}.` : ""}</p>
      ${row.state === "paid" && ["failed", "bounced", "suppressed", "review", "retry"].includes(n.status) ? `<form method="post">
        <input type="hidden" name="id" value="${id}"><input type="hidden" name="recipient" value="${esc(n.recipient)}">
        ${n.status === "review" ? '<label><input type="checkbox" name="reviewed" required> I checked Resend for the previous send</label>' : ""}
        <button name="action" value="resend">Resend ${esc(n.recipient)} email</button></form>` : ""}`).join("")}
    <h3>Activity</h3><ul>${activity.map((entry) => `<li>${esc(date(entry.created))} · ${esc(entry.actor)} · ${esc(entry.action)}</li>`).join("")}</ul>`;
}

function discountManager(codes, message = "") {
  return `<p><a href="/orders-admin">Back to orders</a></p>
    <h2>Discount codes</h2>
    ${message ? `<p role="status">${esc(message)}</p>` : ""}
    <p>Codes take a percentage off items. Free shipping is based on the subtotal before the discount.
      Codes with an expiry work through that date in Brisbane. Orders already in progress keep their saved rate.</p>
    <h3>Create a code</h3>
    <form method="post">
      <label>Code <input name="code" required minlength="3" maxlength="32" autocomplete="off" spellcheck="false"></label>
      <label>Percent off <input name="percent" type="number" min="1" max="99" step="1" required></label>
      <label>Expiry (optional) <input name="expiry" type="date"></label>
      <button name="action" value="save-discount">Create code</button>
    </form>
    <h3>Existing codes</h3>
    ${codes.length ? codes.map((row) => `<details>
      <summary>${esc(row.code)} · ${esc(row.percent)}% · ${!row.active ? "Inactive" : row.expires_at !== null && row.expires_at <= Date.now() ? "Expired" : "Active"}</summary>
      <form method="post">
        <input type="hidden" name="code" value="${esc(row.code)}">
        <input type="hidden" name="edit" value="1">
        <label>Percent off <input name="percent" type="number" min="1" max="99" step="1" value="${esc(row.percent)}" required></label>
        <label>Expiry (optional) <input name="expiry" type="date" value="${esc(discountExpiryDate(row.expires_at))}"></label>
        <button name="action" value="save-discount">Save changes</button>
      </form>
      <form method="post">
        <input type="hidden" name="code" value="${esc(row.code)}">
        <input type="hidden" name="active" value="${row.active ? "0" : "1"}">
        <button name="action" value="set-discount-status">${row.active ? "Deactivate" : "Activate"}</button>
      </form>
      <p>Last updated ${esc(date(row.updated_at))} by ${esc(row.updated_by)}</p>
    </details>`).join("") : "<p>No discount codes yet.</p>"}`;
}

export async function onRequest({ request, env }) {
  const actor = await adminIdentity(request, env);
  if (!actor) return page(403, "<p>Access denied.</p>");
  const url = new URL(request.url);
  const db = env.ORDER_DB;
  try {
    if (!db || !["live", "test"].includes(env.ORDER_MODE)) throw new Error("Database unavailable.");
    await assertDatabaseMode(db, env.ORDER_MODE);
    const test = env.ORDER_MODE === "test";
    if (request.method === "POST") {
      if (request.headers.get("Origin") !== url.origin) return page(403, "<p>Access denied.</p>");
      if (!request.headers.get("Content-Type")?.startsWith("application/x-www-form-urlencoded")) {
        return page(400, "<p>Unsupported form.</p>", test);
      }
      let form;
      try {
        form = new URLSearchParams(await readRequestText(request, 16 * 1024));
      } catch {
        return page(400, "<p>Form is too large.</p>", test);
      }
      const action = form.get("action");
      if (action === "save-discount" || action === "set-discount-status") {
        try {
          if (action === "save-discount") await saveDiscountCode(db, form, actor);
          else await setDiscountCodeActive(db, form, actor);
        } catch (error) {
          if (!(error instanceof OrderError)) throw error;
          const { results } = await listDiscountCodes(db);
          return page(error.status, discountManager(results, error.message), test);
        }
        return new Response(null, { status: 303, headers: { ...headers, Location: "/orders-admin?view=discounts&saved=1" } });
      }
      if (action === "review-event") {
        const provider = form.get("provider");
        const eventId = form.get("event-id");
        if (!["paypal", "stripe"].includes(provider) || typeof eventId !== "string") return page(400, "<p>Unknown event.</p>", test);
        const marked = await query(db, `UPDATE provider_events SET reviewed = 1, reviewed_by = ?, reviewed_at = ?
          WHERE provider = ? AND event_id = ? AND reviewed = 0 AND issue IS NOT NULL`, actor, Date.now(), provider, eventId).run();
        if (!marked.meta.changes) return page(409, "<p>This event has already been checked or resolved.</p>", test);
        return new Response(null, {status: 303, headers: {...headers, Location: "/orders-admin"}});
      }
      const id = String(form.get("id") || "");
      const row = await orderByReference(db, id);
      if (row?.mode !== env.ORDER_MODE) return page(409, "<p>Order cannot be updated.</p>", test);
      if (action === "recheck-payment") {
        let outcome = "Provider could not verify the payment. Review the provider dashboard.";
        try {
          const verified = await recheckOrder(db, env, row, form.get("provider-id"));
          outcome = "Provider recheck recorded: " + (verified.financial_status || verified.state);
        } finally {
          await query(db, "INSERT INTO order_activity (reference, actor, action, created) VALUES (?, ?, ?, ?)", id, actor, outcome, Date.now()).run();
        }
        return new Response(null, {status: 303, headers: {...headers, Location: `/orders-admin?id=${encodeURIComponent(id)}`}});
      }
      if (row.state !== "paid") return page(409, "<p>Order cannot be updated.</p>", test);
      const status = form.get("fulfilment");
      const recipient = form.get("recipient");
      if (action === "fulfilment" && fulfilment.includes(status)) {
        const [updated] = await db.batch([
          query(db, "UPDATE orders SET fulfilment = ?, tracking = ? WHERE reference = ? AND state = 'paid'",
            status, String(form.get("tracking") || "").trim().slice(0, 200), id),
          query(db, "INSERT INTO order_activity (reference, actor, action, created) SELECT ?, ?, ?, ? WHERE changes() = 1",
            id, actor, `Fulfilment: ${status}`, Date.now()),
        ]);
        if (!updated.meta.changes) return page(409, "<p>The order has a financial hold. Fulfilment was not updated.</p>", test);
      } else if (action === "resend" && ["merchant", "customer"].includes(recipient)) {
        const job = await query(db, "SELECT status FROM notifications WHERE reference = ? AND recipient = ?", id, recipient).first();
        if (job?.status === "review" && form.get("reviewed") !== "on") return page(409, "<p>Check Resend before retrying this message.</p>", test);
        if (!await resendNotification(db, id, recipient, actor, form.get("reviewed") === "on")) return page(409, "<p>No resend was queued.</p>", test);
      } else {
        return page(400, "<p>Unknown operation.</p>", test);
      }
      return new Response(null, {status: 303, headers: { ...headers, Location: `/orders-admin?id=${encodeURIComponent(id)}` }});
    }
    if (request.method !== "GET") return page(405, "<p>Method not allowed.</p>", test);
    if (url.searchParams.get("view") === "discounts") {
      const { results } = await listDiscountCodes(db);
      return page(200, discountManager(results, url.searchParams.has("saved") ? "Discount code saved." : ""), test);
    }
    const id = url.searchParams.get("id");
    if (id) {
      const row = await orderByReference(db, id);
      if (row?.mode !== env.ORDER_MODE) return page(404, "<p>Order not found.</p>", test);
      const { results: notifications } = await query(db, `SELECT notifications.*,
        (SELECT status FROM email_events WHERE message_id = notifications.message_id
          ORDER BY CASE WHEN status = 'delayed' THEN 0 ELSE 1 END DESC, occurred DESC, event_id DESC LIMIT 1) AS delivery_status
        FROM notifications WHERE reference = ?`, id).all();
      const { results: activity } = await query(db, "SELECT * FROM order_activity WHERE reference = ? ORDER BY created DESC LIMIT 50", id).all();
      return page(200, detail(row, notifications, activity), test);
    }
    const show = url.searchParams.get("show");
    const filter = show === "all" ? "state IN ('paid', 'review', 'refunded')" : "(state = 'paid' AND fulfilment != 'fulfilled') OR issue IS NOT NULL";
    const offset = Math.max(0, Math.min(100_000, Math.floor(Number(url.searchParams.get("offset"))) || 0));
    const { results: orders } = await query(db, `SELECT reference, state, financial_status, provider, fulfilment, paid_at, issue FROM orders
       WHERE mode = ? AND ((${filter}) OR reference IN (SELECT reference FROM notifications WHERE status IN ('retry','review','bounced','failed','suppressed')))
       ORDER BY paid_at DESC, created DESC LIMIT 51 OFFSET ?`, env.ORDER_MODE, offset).all();
    const { results: issues } = await query(db, "SELECT * FROM provider_events WHERE issue IS NOT NULL ORDER BY received DESC LIMIT 50").all();
    return page(200, `<p><a href="/orders-admin">Awaiting fulfilment and issues</a> · <a href="?show=all">All paid orders</a>
      · <a href="?view=discounts">Discount codes</a></p>
      <table><thead><tr><th>Order</th><th>Payment</th><th>Fulfilment</th><th>Issue</th></tr></thead><tbody>
      ${orders.slice(0, 50).map((row) => `<tr><td><a href="?id=${encodeURIComponent(row.reference)}">${esc(row.reference)}</a></td><td>${esc(row.financial_status || row.state)} · ${esc(row.provider)}<br>${esc(date(row.paid_at))}</td>
      <td>${esc(row.fulfilment)}</td><td>${esc(row.issue)}</td></tr>`).join("")}
      </tbody></table>${orders.length > 50 ? `<p><a href="?show=${show === "all" ? "all" : ""}&amp;offset=${offset + 50}">Next page</a></p>` : ""}
      <h2>Payment events needing review</h2><ul>${issues.map((event) => `<li>${esc(date(event.received))} · ${esc(event.provider)} · ${esc(event.provider_id)} · ${esc(event.event_id)} · ${esc(event.issue)}
        ${event.reviewed ? `<p>Checked by ${esc(event.reviewed_by)} · ${esc(date(event.reviewed_at))}. Still unresolved.</p>` : `<form method="post"><input type="hidden" name="provider" value="${esc(event.provider)}">
        <input type="hidden" name="event-id" value="${esc(event.event_id)}">
        <button name="action" value="review-event">Mark checked</button></form>`}</li>`).join("")}</ul>`, test);
  } catch {
    return page(503, "<p>Orders are temporarily unavailable. Check the payment provider dashboard and try again shortly.</p>");
  }
}
