import { DAY, OrderError, query } from "./orders.js";

const unavailable = "That discount code is invalid or has expired.";
const brisbaneOffset = 10 * 60 * 60 * 1000;

function normaliseCode(value) {
  if (typeof value !== "string" || value.length > 32) return "";
  const code = value.trim().toUpperCase();
  return /^[A-Z0-9][A-Z0-9_-]{2,31}$/.test(code) ? code : "";
}

export async function activeDiscount(db, value) {
  const code = normaliseCode(value);
  if (!code) throw new OrderError(unavailable);
  const discount = await query(db, `SELECT code, percent FROM discount_codes
    WHERE code = ? AND active = 1 AND (expires_at IS NULL OR expires_at > ?)`, code, Date.now()).first();
  if (!discount) throw new OrderError(unavailable);
  return discount;
}

export async function discountForCheckout(db, requested, checkoutKey, mode) {
  if (requested === undefined) return undefined;
  const code = normaliseCode(requested?.code);
  if (!code) throw new OrderError(unavailable);
  const pending = await query(db, `SELECT snapshot FROM orders
    WHERE checkout_key = ? AND mode = ? AND state = 'pending'`, checkoutKey, mode).first();
  const saved = pending && JSON.parse(pending.snapshot).discount;
  // A retry of an in-progress payment keeps the rate already saved with that order.
  const inProgress = saved?.code === code;
  const discount = inProgress ? saved : await activeDiscount(db, code);
  if (discount.percent !== requested.percent) {
    throw new OrderError(inProgress
      ? "The discount on your earlier checkout is different. Complete or cancel that checkout before trying again."
      : "The discount has changed. Apply your code again before paying.", 409);
  }
  return { code, percent: discount.percent };
}

export function listDiscountCodes(db) {
  return query(db, "SELECT * FROM discount_codes ORDER BY active DESC, code").all();
}

export function discountExpiryDate(expiresAt) {
  return expiresAt === null ? "" : new Date(expiresAt - DAY + brisbaneOffset).toISOString().slice(0, 10);
}

export async function saveDiscountCode(db, form, actor) {
  const code = normaliseCode(form.get("code"));
  const percent = Number(form.get("percent"));
  const expiry = form.get("expiry") || "";
  // A code is valid through the selected calendar day in Brisbane (UTC+10).
  const expiresAt = expiry ? Date.parse(`${expiry}T00:00:00+10:00`) + DAY : null;
  if (!code) throw new OrderError("Use 3 to 32 letters, numbers, hyphens or underscores for the code. Start with a letter or number.");
  if (!Number.isInteger(percent) || percent < 1 || percent > 99) throw new OrderError("Enter a whole percentage from 1 to 99.");
  if (expiry && (!/^\d{4}-\d{2}-\d{2}$/.test(expiry) || !Number.isFinite(expiresAt) || discountExpiryDate(expiresAt) !== expiry)) {
    throw new OrderError("Enter a valid expiry date.");
  }
  const editing = form.get("edit") === "1";
  const result = editing
    ? await query(db, "UPDATE discount_codes SET percent = ?, expires_at = ?, updated_by = ?, updated_at = ? WHERE code = ?",
      percent, expiresAt, actor, Date.now(), code).run()
    : await query(db, `INSERT INTO discount_codes (code, percent, expires_at, updated_by, updated_at)
      VALUES (?, ?, ?, ?, ?) ON CONFLICT (code) DO NOTHING`, code, percent, expiresAt, actor, Date.now()).run();
  if (!result.meta.changes) throw new OrderError(editing ? "Discount code not found." : "That code already exists. Edit it in the list below.", 409);
}

export async function setDiscountCodeActive(db, form, actor) {
  const code = normaliseCode(form.get("code"));
  const active = form.get("active");
  if (!code || !["0", "1"].includes(active)) throw new OrderError("Choose a valid discount code and status.");
  const result = await query(db, "UPDATE discount_codes SET active = ?, updated_by = ?, updated_at = ? WHERE code = ?",
    Number(active), actor, Date.now(), code).run();
  if (!result.meta.changes) throw new OrderError("Discount code not found.", 404);
}
