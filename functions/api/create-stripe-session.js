import { createCheckout } from "../../src/order-http.js";

export const onRequestPost = createCheckout("stripe");
