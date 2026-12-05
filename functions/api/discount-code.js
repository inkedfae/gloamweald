import { json, parseJsonBody } from "../../src/checkout-shared.js";
import { activeDiscount } from "../../src/order-discounts.js";
import { ordersContext, orderErrorResponse } from "../../src/order-http.js";

export async function onRequestPost(context) {
  const input = await parseJsonBody(context.request, 512).catch(() => null);
  if (typeof input?.code !== "string" || input.code.length > 32) return json(400, { error: "Enter a valid discount code." });
  try {
    const { db } = await ordersContext(context);
    return json(200, await activeDiscount(db, input.code));
  } catch (error) {
    return orderErrorResponse(error, "Discount codes are temporarily unavailable. Try again shortly.");
  }
}
