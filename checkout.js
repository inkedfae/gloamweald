import { CURRENCY, percentageDiscountCents, toCents } from "./src/money.js";
import "./site-shell.js";
import { selectedLengthLabel } from "./src/product-catalog.js";
import {
  CHECKOUT_SHIPPING_METHODS,
  checkoutShippingAmount,
  checkoutShippingDescription,
  shippingOptionsForCountry,
} from "./src/shipping.js";

import { cartLineItems, cartSubtotal, clearPurchasedCart, rememberPurchasedCart, cartNotices, cartPriceChanges,
  dismissCartNotices, dismissCartPriceChanges, CART_STORAGE_WARNING, usableCartStorage, updateCartItem, removeCartItem } from "./src/storefront-cart.js";
import { CONTACT_EMAIL, addOnPriceLabel, allowPlaceholderPrice, escapeHtml, money, priceDeltaLabel, productUrl } from "./src/storefront-links.js";

(() => {
  "use strict";

  const PAYPAL_CONFIG_ENDPOINT = "/api/checkout-config";
  const PAYPAL_CURRENCY = CURRENCY;
  const PAYPAL_CREATE_ORDER_ENDPOINT = "/api/create-paypal-order";
  const PAYPAL_CAPTURE_ORDER_ENDPOINT = "/api/capture-paypal-order";
  const STRIPE_CREATE_SESSION_ENDPOINT = "/api/create-stripe-session";
  const STRIPE_CONFIRM_SESSION_ENDPOINT = "/api/confirm-stripe-session";
  const CHECKOUT_SUCCESS_URL = "success.html";
  const PAYPAL_CONFIRMATION_KEY = "gloamweald-paypal-confirmation";

  let checkoutConfig = {
    configured: false,
    loaded: false,
    paypalConfigured: false,
    paypalClientId: "",
    currency: PAYPAL_CURRENCY,
    paypalEnv: "sandbox",
    previewCheckout: false,
    stripeConfigured: false,
    stripeError: "",
    error: "",
  };
  let checkoutConfigPromise = null;
  const discountStorageKey = `gloamweald-${allowPlaceholderPrice ? "test-" : ""}discount`;
  const discountForm = document.querySelector("[data-discount-form]");
  const discountStatus = document.querySelector("[data-discount-status]");
  let appliedDiscount = readCartDiscount();
  let discountPending = false;

  function validDiscount(discount) {
    return typeof discount?.code === "string" && /^[A-Z0-9][A-Z0-9_-]{2,31}$/.test(discount.code)
      && Number.isInteger(discount.percent) && discount.percent >= 1 && discount.percent <= 99;
  }

  function readCartDiscount() {
    try {
      const saved = JSON.parse(sessionStorage.getItem(discountStorageKey));
      return validDiscount(saved) ? saved : null;
    } catch {
      return null;
    }
  }

  function saveCartDiscount(discount) {
    appliedDiscount = discount;
    try {
      if (discount) sessionStorage.setItem(discountStorageKey, JSON.stringify(discount));
      else sessionStorage.removeItem(discountStorageKey);
    } catch {
      // The current page still holds the applied code.
    }
    renderCartPage();
  }

  function cartAmounts(subtotal, shippingAmount) {
    const subtotalCents = toCents(subtotal);
    const discountCents = percentageDiscountCents(subtotalCents, appliedDiscount?.percent ?? 0);
    return { discountCents, total: (subtotalCents - discountCents + toCents(shippingAmount ?? 0)) / 100 };
  }

  async function applyCartDiscount(event) {
    event.preventDefault();
    if (discountPending) return;
    const input = discountForm.elements.namedItem("code");
    const buttons = discountForm.querySelectorAll("button");
    discountPending = true;
    buttons.forEach((button) => { button.disabled = true; });
    discountStatus.textContent = "Checking discount code…";
    try {
      const discount = await postCheckoutJson("/api/discount-code", { code: input.value.trim() });
      if (!validDiscount(discount)) throw new Error("Discount codes are temporarily unavailable.");
      input.value = discount.code;
      saveCartDiscount(discount);
      discountStatus.textContent = `${discount.code} applied · ${discount.percent}% off items.`;
    } catch (error) {
      discountStatus.textContent = error.message;
    } finally {
      discountPending = false;
      buttons.forEach((button) => { button.disabled = false; });
    }
  }

  function paypalReady() {
    return Boolean(checkoutConfig.loaded && checkoutConfig.paypalConfigured && checkoutConfig.paypalClientId);
  }

  function stripeReady() {
    return Boolean(checkoutConfig.loaded && checkoutConfig.stripeConfigured);
  }

  function currentShippingId() {
    const select = document.querySelector("[data-shipping-method]");
    const country = document.querySelector("[data-checkout-country]")?.value || "AU";
    const options = shippingOptionsForCountry(country);
    return options.includes(select?.value) ? select.value : options[0];
  }

  function currentShippingAmount(subtotal = cartSubtotal()) {
    return checkoutShippingAmount(currentShippingId(), subtotal);
  }

  function updateAddressRequirements() {
    const country = document.querySelector("[data-checkout-country]")?.value || "AU";
    const requiresAddress = country === "AU";
    const addressFields = ["address1", "city", "state", "postcode"];

    addressFields.forEach((name) => {
      const field = document.querySelector(`[name="${name}"]`);
      field?.toggleAttribute("required", requiresAddress);
    });

    document.querySelectorAll("[data-address-field]").forEach((label) => {
      label.classList.toggle("is-optional", !requiresAddress);
      const note = label.querySelector("[data-required-note]");
      if (note) note.textContent = requiresAddress ? "" : "optional for quote";
    });
  }

  function renderShippingOptions({ refreshCart = true } = {}) {
    const country = document.querySelector("[data-checkout-country]");
    const shipping = document.querySelector("[data-shipping-method]");
    if (!country || !shipping) return;

    const previous = shipping.value;
    const subtotal = cartSubtotal();
    const options = shippingOptionsForCountry(country.value);
    shipping.innerHTML = options
      .map((key) => {
        const rate = CHECKOUT_SHIPPING_METHODS[key];
        const amount = checkoutShippingAmount(key, subtotal);
        const price = amount === null ? "quote required" : money.format(amount);
        return `<option value="${key}">${rate.label} - ${price}</option>`;
      })
      .join("");

    shipping.value = options.includes(previous) ? previous : options[0];
    updateAddressRequirements();
    if (refreshCart) renderCartPage();
  }

  function cartProductUrl(item) {
    if (!item.product) return "/shop.html";
    const url = new URL(productUrl(item.product), window.location.origin);
    const params = url.searchParams;
    params.set("editCart", item.key || item.id || "");
    params.set("quantity", String(item.quantity || 1));

    const selections = item.selections || {};
    if (selections.length?.value) params.set("length", String(selections.length.value));
    if (selections.clasp?.id) params.set("clasp", selections.clasp.id);
    if (selections.pendant?.id) params.set("pendant", selections.pendant.id);
    return `${url.pathname}${url.search}`;
  }

  function cartModifierCostRows(item) {
    const selections = item.selections || {};
    const rows = [];

    if (selections.length?.label && selections.length.retailPrice === undefined) {
      rows.push({
        label: `Length: ${selectedLengthLabel(selections.length)}`,
        price: priceDeltaLabel(selections.length.priceDelta),
      });
    }

    if (selections.clasp?.label) {
      rows.push({
        label: `Clasp: ${selections.clasp.label}`,
        price: priceDeltaLabel(selections.clasp.priceDelta),
      });
    }

    if (selections.pendant?.label) {
      rows.push({
        label: `Pendant: ${selections.pendant.label}`,
        price: addOnPriceLabel(selections.pendant.priceDelta),
      });
    }

    if (!rows.length) return "";

    const basePrice = Number.isFinite(item.basePrice) ? money.format(item.basePrice) : money.format(item.price);
    const unitPrice = Number.isFinite(item.finalUnitPrice) ? money.format(item.finalUnitPrice) : money.format(item.price);

    return `
      <dl class="cart-line-costs" aria-label="Price details for ${escapeHtml(item.productName || item.product.name)}">
        <div><dt>${selections.length?.retailPrice !== undefined
          ? escapeHtml(`Piece at ${selectedLengthLabel(selections.length)}`)
          : "Base piece"}</dt><dd>${basePrice}</dd></div>
        ${rows
          .map(
            (row) => `
              <div><dt>${escapeHtml(row.label)}</dt><dd>${escapeHtml(row.price)}</dd></div>
            `,
          )
          .join("")}
        <div class="cart-line-costs__total"><dt>Item price</dt><dd>${unitPrice}</dd></div>
      </dl>
    `;
  }

  function renderCartPage() {
    const cartItems = document.querySelector("[data-cart-items]");
    const cartEmpty = document.querySelector("[data-cart-empty]");
    const subtotalNode = document.querySelector("[data-cart-subtotal]");
    const shippingNode = document.querySelector("[data-cart-shipping]");
    const totalNode = document.querySelector("[data-cart-total]");
    const shippingNote = document.querySelector("[data-shipping-note]");

    if (!cartItems || !cartEmpty || !subtotalNode || !shippingNode || !totalNode) return;

    const items = cartLineItems();
    const storageNotice = document.querySelector("[data-cart-storage]");
    if (storageNotice) {
      storageNotice.hidden = Boolean(usableCartStorage());
      storageNotice.textContent = CART_STORAGE_WARNING;
    }
    const notice = document.querySelector("[data-cart-unavailable]");
    if (notice) {
      const names = cartNotices();
      notice.hidden = !names.length;
      const text = notice.querySelector("p");
      text.textContent = names.length === 1
        ? `${names[0]} is no longer available in that configuration and was removed from your cart.`
        : `These items are no longer available in their saved configurations and were removed: ${names.join(", ")}.`;
    }
    const priceNotice = document.querySelector("[data-cart-price-changes]");
    if (priceNotice) {
      const itemKeys = new Set(items.map((item) => item.key));
      const changes = cartPriceChanges().filter((change) => itemKeys.has(change?.key));
      priceNotice.hidden = !changes.length;
      priceNotice.querySelector("ul").innerHTML = changes.map(({ name, previous, current }) =>
        `<li>${escapeHtml(name)} changed from ${money.format(previous)} to ${money.format(current)} per item.</li>`).join("");
    }
    const subtotal = cartSubtotal();
    renderShippingOptions({ refreshCart: false });
    const shippingAmount = currentShippingAmount(subtotal);
    const needsQuote = shippingAmount === null;

    cartEmpty.hidden = items.length !== 0;
    cartItems.hidden = items.length === 0;

    cartItems.innerHTML = items
      .map(
        (item) => `
          <article class="cart-line">
            <div>
              <h3>${escapeHtml(item.productName || item.product.name)}</h3>
              ${item.lineSummary ? `<p class="cart-line-options">${escapeHtml(item.lineSummary)}</p>` : ""}
              ${cartModifierCostRows(item)}
              <p>${money.format(item.price)} each</p>
            </div>
            <div class="quantity-control" aria-label="Quantity for ${escapeHtml(item.productName || item.product.name)}">
              <button type="button" data-cart-change="${escapeHtml(item.key || item.id)}" data-cart-delta="-1" aria-label="Remove one ${escapeHtml(item.productName || item.product.name)}">-</button>
              <span>${item.quantity}</span>
              <button type="button" data-cart-change="${escapeHtml(item.key || item.id)}" data-cart-delta="1" aria-label="Add one ${escapeHtml(item.productName || item.product.name)}">+</button>
            </div>
            <strong>${money.format(item.lineTotal)}</strong>
            <div class="cart-line-actions">
              <a class="quiet-button" href="${escapeHtml(cartProductUrl(item))}" data-product-link>Adjust</a>
              <button class="quiet-button" type="button" data-cart-remove="${escapeHtml(item.key || item.id)}">Remove</button>
            </div>
          </article>
        `,
      )
      .join("");

    const { discountCents, total } = cartAmounts(subtotal, shippingAmount);
    const discountRow = document.querySelector("[data-cart-discount]");
    const discountPanel = document.querySelector("[data-discount-panel]");
    if (discountRow && discountPanel) {
      discountPanel.hidden = items.length === 0;
      discountRow.hidden = !appliedDiscount || items.length === 0;
      discountRow.querySelector("dt").textContent = appliedDiscount ? `Discount (${appliedDiscount.percent}%)` : "Discount";
      discountRow.querySelector("dd").textContent = money.format(discountCents ? -discountCents / 100 : 0);
      discountPanel.querySelector("[data-remove-discount]").hidden = !appliedDiscount;
    }
    subtotalNode.textContent = money.format(subtotal);
    shippingNode.textContent = needsQuote ? "Quote required" : money.format(shippingAmount);
    totalNode.textContent = needsQuote ? "Quote required" : money.format(total);

    if (shippingNote) {
      const detail = checkoutShippingDescription(currentShippingId());
      shippingNote.textContent = needsQuote
        ? detail
        : `${detail} Your shipping charge is confirmed again at secure checkout.`;
    }

    updatePayPalStatus();
    updateStripeStatus();
  }

  window.addEventListener("gloamweald-cart-changed", renderCartPage);

  function checkoutLineSummary(items) {
    return items
      .map((item) => {
        const summary = item.lineSummary ? ` (${item.lineSummary})` : "";
        return `${item.quantity} x ${item.productName || item.product.name}${summary} - ${money.format(item.lineTotal)}`;
      })
      .join("\n");
  }

  function checkoutAddressSummary(formData) {
    const parts = [
      formData.get("address1"),
      formData.get("address2"),
      formData.get("city"),
      formData.get("state"),
      formData.get("postcode"),
      formData.get("country"),
    ]
      .map((part) => String(part || "").trim())
      .filter(Boolean);

    return parts.length ? parts.join(", ") : "No postal address supplied.";
  }

  function checkoutMailto(details) {
    const lines = [
      "Gloamweald checkout enquiry",
      "",
      `Name: ${details.customer.name}`,
      `Email: ${details.customer.email}`,
      `Phone: ${details.customer.phone || "Not supplied"}`,
      "",
      "Items:",
      checkoutLineSummary(details.displayItems),
      "",
      `Subtotal: ${money.format(details.subtotal)}`,
      ...(details.discount ? [`Discount (${details.discount.code}): ${money.format(-details.discountCents / 100)}`] : []),
      `Shipping: ${details.shippingAmount === null ? "Quote required" : money.format(details.shippingAmount)} (${details.shippingLabel})`,
      `Total: ${details.shippingAmount === null ? "Quote required" : money.format(details.total)}`,
      "",
      `Address: ${details.addressSummary}`,
      "",
      `Notes: ${details.notes || "No notes provided."}`,
    ];

    const subject = encodeURIComponent("Gloamweald checkout enquiry");
    const body = encodeURIComponent(lines.join("\n"));
    return `mailto:${CONTACT_EMAIL}?subject=${subject}&body=${body}`;
  }

  function currentCheckoutDetails(form = document.querySelector("[data-checkout-form]")) {
    const formData = new FormData(form);
    const displayItems = cartLineItems();
    const subtotal = cartSubtotal();
    const shippingId = currentShippingId();
    const shippingAmount = currentShippingAmount(subtotal);
    const { discountCents, total } = cartAmounts(subtotal, shippingAmount);

    const customer = {
      name: String(formData.get("name") || "").trim(),
      email: String(formData.get("email") || "").trim(),
      phone: String(formData.get("phone") || "").trim(),
      address1: String(formData.get("address1") || "").trim(),
      address2: String(formData.get("address2") || "").trim(),
      city: String(formData.get("city") || "").trim(),
      state: String(formData.get("state") || "").trim(),
      postcode: String(formData.get("postcode") || "").trim(),
      country: String(formData.get("country") || "AU").trim() || "AU",
    };

    return {
      items: displayItems.map((item) => ({
        id: item.productId || item.product?.id || item.id,
        productId: item.productId || item.product?.id || item.id,
        quantity: item.quantity,
        selections: item.selections || {},
      })),
      displayItems,
      customer,
      shippingId,
      shippingLabel: CHECKOUT_SHIPPING_METHODS[shippingId].label,
      shippingAmount,
      subtotal,
      discount: appliedDiscount,
      discountCents,
      total,
      addressSummary: checkoutAddressSummary(formData),
      notes: String(formData.get("notes") || "").trim(),
      needsQuote: shippingAmount === null || customer.country !== "AU",
    };
  }

  async function postCheckoutJson(url, payload) {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(payload),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(data.error || "Checkout request failed.");
      error.restart = data.restart === true;
      throw error;
    }
    return data;
  }

  const checkoutKeyStorage = () => `gloamweald-${allowPlaceholderPrice ? "test-" : ""}checkout-key`;
  let temporaryCheckoutKey;
  function savedCheckoutKey() {
    if (temporaryCheckoutKey !== undefined) return temporaryCheckoutKey || undefined;
    try {
      const session = sessionStorage.getItem(checkoutKeyStorage());
      if (session !== null) return session || undefined;
    } catch {}
    try { return localStorage.getItem(checkoutKeyStorage()) || undefined; } catch { return undefined; }
  }

  function withCheckoutLock(change) {
    return navigator.locks ? navigator.locks.request(checkoutKeyStorage(), change) : Promise.resolve(change());
  }

  function forgetCheckoutKey(expected) {
    return withCheckoutLock(() => {
      if (savedCheckoutKey() !== expected) return;
      temporaryCheckoutKey = undefined;
      try {
        localStorage.removeItem(checkoutKeyStorage());
        try { sessionStorage.removeItem(checkoutKeyStorage()); } catch { temporaryCheckoutKey = null; }
      } catch {
        try { sessionStorage.setItem(checkoutKeyStorage(), ""); } catch { temporaryCheckoutKey = null; }
      }
    });
  }

  async function forgetPaidCheckout(reference, checkoutKey) {
    const key = savedCheckoutKey();
    if (!key) return;
    if (key !== checkoutKey) {
      try {
        const status = await postCheckoutJson("/api/checkout-status", { checkoutKey: key });
        if (status.state !== "paid" || status.orderID !== reference) return;
      } catch {
        return;
      }
    }
    await forgetCheckoutKey(key);
  }

  function checkoutKey() {
    const saved = savedCheckoutKey();
    if (saved) return saved;
    const key = crypto.randomUUID();
    temporaryCheckoutKey = undefined;
    try {
      localStorage.setItem(checkoutKeyStorage(), key);
      try { sessionStorage.removeItem(checkoutKeyStorage()); } catch { temporaryCheckoutKey = key; }
    } catch {
      try { sessionStorage.setItem(checkoutKeyStorage(), key); } catch { temporaryCheckoutKey = key; }
    }
    return key;
  }

  async function cancelCheckout() {
    const key = savedCheckoutKey();
    if (!key) return;
    await postCheckoutJson("/api/cancel-checkout", { checkoutKey: key });
    await forgetCheckoutKey(key);
    await showActiveCheckout();
  }

  async function showActiveCheckout() {
    const panel = document.querySelector("[data-active-checkout]");
    const key = savedCheckoutKey();
    if (!panel) return;
    if (!key) { panel.hidden = true; return; }
    const info = await postCheckoutJson("/api/checkout-status", { checkoutKey: key });
    if (savedCheckoutKey() !== key) return;
    if (["missing", "expired"].includes(info.state)) {
      // Another tab may have generated a key while the create request is still in flight.
      if (info.state === "expired") await forgetCheckoutKey(key);
      panel.hidden = true;
      return;
    }
    const message = panel.querySelector("[data-active-checkout-message]");
    const resume = panel.querySelector("[data-resume-checkout]");
    panel.querySelector("[data-cancel-checkout]").hidden = !info.canCancel;
    resume.hidden = !info.resumeUrl && info.state !== "paid";
    resume.textContent = info.state === "paid" ? "View confirmation" : "Resume card payment";
    resume.onclick = null;
    if (info.resumeUrl) resume.href = info.resumeUrl;
    if (info.state === "paid" && info.provider === "stripe") {
      resume.href = `success.html?${new URLSearchParams({ provider: "stripe", session_id: info.orderID })}`;
    } else if (info.state === "paid") {
      resume.href = "#";
      resume.onclick = (event) => { event.preventDefault(); redirectToSuccess({ orderID: info.orderID, captureID: info.paymentId, test: allowPlaceholderPrice }); };
    }
    message.textContent = info.state === "paid" ? "Your earlier payment was confirmed."
      : info.state === "pending" && info.canCancel ? "You have a checkout in progress."
        : "Your earlier payment needs checking before you try again.";
    panel.hidden = false;
  }

  async function startCheckout(url, details) {
    if (!usableCartStorage()) throw new Error(CART_STORAGE_WARNING);
    if (discountPending) throw new Error("Wait for the discount code to finish applying before paying.");
    const payload = {
      items: details.items,
      customer: details.customer,
      shippingId: details.shippingId,
      notes: details.notes,
      ...(details.discount && { discount: { code: details.discount.code, percent: details.discount.percent } }),
    };
    const getKey = () => withCheckoutLock(checkoutKey);
    let key = await getKey();
    let started;
    try {
      started = await postCheckoutJson(url, { ...payload, checkoutKey: key });
    } catch (error) {
      if (!error.restart) throw error;
      await forgetCheckoutKey(key);
      key = await getKey();
      started = await postCheckoutJson(url, { ...payload, checkoutKey: key });
    }
    await rememberPurchasedCart(started.id, details.displayItems, key);
    return started;
  }

  async function createBackendPayPalOrder(form) {
    const details = currentCheckoutDetails(form);
    try {
      const data = await startCheckout(PAYPAL_CREATE_ORDER_ENDPOINT, details);
      form.dataset.paypalOrderToken = data.orderToken || "";
      return data.id;
    } catch (error) {
      if (details.discount) renderCheckoutResult(details, error.message);
      throw error;
    }
  }

  function createBackendStripeSession(form) {
    return startCheckout(STRIPE_CREATE_SESSION_ENDPOINT, currentCheckoutDetails(form));
  }

  async function redirectToSuccess(result) {
    const params = new URLSearchParams({
      provider: "paypal",
      orderID: result.orderID || "",
      captureID: result.captureID || "",
    });
    const cleared = await clearPurchasedCart(result.orderID);
    result.cartCleared = cleared.empty;
    await forgetPaidCheckout(result.orderID, cleared.checkoutKey);
    try {
      sessionStorage.setItem(PAYPAL_CONFIRMATION_KEY, JSON.stringify(result));
    } catch {
      const notice = document.querySelector("[data-checkout-result]");
      if (notice) {
        notice.hidden = false;
        const confirmation = result.test ? "PayPal test payment confirmed." : "PayPal payment confirmed.";
        const reference = `PayPal order ${result.orderID}. Capture ${result.captureID}.`;
        notice.textContent = [confirmation, reference, result.warning].filter(Boolean).join(" ");
        notice.scrollIntoView({ block: "nearest" });
      }
      return;
    }
    window.location.assign(`${CHECKOUT_SUCCESS_URL}?${params.toString()}`);
  }

  function paypalConfirmation(orderID, captureID) {
    try {
      const result = JSON.parse(sessionStorage.getItem(PAYPAL_CONFIRMATION_KEY));
      if (result?.orderID === orderID && result?.captureID === captureID) return result;
    } catch {
      return null;
    }
    return null;
  }

  async function confirmStripeStatus(sessionId) {
    const response = await fetch(
      `${STRIPE_CONFIRM_SESSION_ENDPOINT}?${new URLSearchParams({ session_id: sessionId })}`,
      {
        headers: { Accept: "application/json" },
        cache: "no-store",
      },
    );
    const data = await response.json().catch(() => ({}));
    return { ok: response.ok, ...data };
  }

  async function handleStripeCheckout() {
    const form = document.querySelector("[data-checkout-form]");
    const status = document.querySelector("[data-stripe-status]");
    if (!form) return;

    const details = currentCheckoutDetails(form);
    if (!form.reportValidity() || !details.items.length || details.needsQuote) {
      updateStripeStatus();
      renderCheckoutResult(details, "This order needs attention before Stripe checkout can start.");
      return;
    }

    if (!stripeReady()) {
      updateStripeStatus();
      return;
    }

    try {
      if (status) status.textContent = "Creating secure Stripe checkout...";
      const session = await createBackendStripeSession(form);
      if (!session.url) throw new Error("Stripe did not return a checkout URL.");
      window.location.assign(session.url);
    } catch (error) {
      if (status) status.textContent = error.message;
      renderCheckoutResult(details, error.message);
      showActiveCheckout().catch(() => {});
    }
  }

  function renderSuccessDetails({ orderLabel, captureLabel, order, capture }) {
    const details = document.querySelector("[data-success-details]");
    const orderNode = document.querySelector("[data-success-order]");
    const captureNode = document.querySelector("[data-success-capture]");
    const orderLabelNode = document.querySelector("[data-success-order-label]");
    const captureLabelNode = document.querySelector("[data-success-capture-label]");

    if (orderLabelNode) orderLabelNode.textContent = orderLabel;
    if (captureLabelNode) captureLabelNode.textContent = captureLabel;
    if (orderNode) orderNode.textContent = order;
    if (captureNode) captureNode.textContent = capture;
    if (details) details.hidden = false;
  }

  function setSuccessState({ eyebrow, title, message, warning = "", showWarning = false }) {
    const panelEyebrow = document.querySelector("[data-success-eyebrow]");
    const panelTitle = document.querySelector("[data-success-title]");
    const panelMessage = document.querySelector("[data-success-message]");
    const warningNode = document.querySelector("[data-success-warning]");

    if (panelEyebrow) panelEyebrow.textContent = eyebrow;
    if (panelTitle) panelTitle.textContent = title;
    if (panelMessage) panelMessage.textContent = message;
    if (warningNode) {
      warningNode.hidden = !showWarning;
      warningNode.textContent = warning;
    }
  }

  async function renderSuccessPage() {
    if (!document.querySelector("[data-payment-success]")) return;

    const params = new URLSearchParams(window.location.search);
    const provider = params.get("provider");
    const stripeSessionId = params.get("session_id") || params.get("sessionID") || "";
    const paypalOrder = params.get("orderID") || "";
    const paypalCapture = params.get("captureID") || "";
    const paypal = paypalOrder && paypalCapture ? paypalConfirmation(paypalOrder, paypalCapture) : null;

    if (provider === "stripe" && stripeSessionId) {
      setSuccessState({
        eyebrow: "Checking payment",
        title: "Checking Stripe payment confirmation.",
        message: "Please wait while Gloamweald checks Stripe's payment status. Your cart has not been cleared yet.",
      });

      try {
        const stripe = await confirmStripeStatus(stripeSessionId);
        if (!stripe.ok || !stripe.paid) {
          const details = document.querySelector("[data-success-details]");
          if (details) details.hidden = true;
          setSuccessState({
            eyebrow: "Awaiting confirmation",
            title: "Awaiting payment confirmation.",
            message:
              "Your cart has not been cleared. Keep your Stripe receipt and contact Gloamweald if this does not update or if you need help matching the payment to your order.",
            warning: `Stripe session ${stripe.sessionID || stripeSessionId} is not confirmed as paid yet.`,
            showWarning: true,
          });
          return;
        }

        const reference = stripe.sessionID || stripeSessionId;
        const cleared = await clearPurchasedCart(reference);
        await forgetPaidCheckout(reference, cleared.checkoutKey);
        setSuccessState({
          eyebrow: stripe.test ? "Test checkout" : "Payment confirmed",
          title: stripe.test ? "Stripe test payment confirmed." : "Stripe payment confirmed.",
          message: !cleared.empty ? "Review any remaining items in your cart. Keep your Stripe receipt and check your email for order confirmation." : stripe.test
            ? "Your test cart has been cleared. No real payment was taken."
            : "Your cart has been cleared. Keep your Stripe receipt for your records and check your email for your order confirmation.",
        });
        renderSuccessDetails({
          orderLabel: "Stripe session",
          captureLabel: "Payment intent",
          order: stripe.sessionID || stripeSessionId,
          capture: stripe.paymentIntent || "Confirmed by Stripe",
        });
      } catch (error) {
        const details = document.querySelector("[data-success-details]");
        if (details) details.hidden = true;
        setSuccessState({
          eyebrow: "Confirmation warning",
          title: "Stripe payment could not be confirmed.",
          message:
            "Your cart has not been cleared. Please keep your Stripe receipt and contact Gloamweald before trying payment again.",
          warning: error.message,
          showWarning: true,
        });
      }
      return;
    }

    if (provider === "paypal" && paypal) {
      setSuccessState({
        eyebrow: paypal.test ? "Test checkout" : "Order received",
        title: paypal.test ? "PayPal test payment confirmed." : "Thank you - your chainmail is in the making queue.",
        message: paypal.cartCleared === false ? "Review any remaining items in your cart. Keep your PayPal receipt and check your email for order confirmation." : paypal.test
          ? "Your test cart has been cleared. No real payment was taken."
          : "Your cart has been cleared. Keep your PayPal receipt for your records and check your email for your order confirmation.",
        warning:
          paypal.warning ||
          "Payment was captured, but the order email could not be sent. Please contact Gloamweald with your PayPal order ID.",
        showWarning: Boolean(!paypal.test && (paypal.emailSent === false || paypal.warning)),
      });
      renderSuccessDetails({
        orderLabel: "PayPal order",
        captureLabel: "Capture",
        order: paypalOrder,
        capture: paypalCapture,
      });
      return;
    }

    const details = document.querySelector("[data-success-details]");
    if (details) details.hidden = true;
    setSuccessState({
      eyebrow: "No confirmed payment",
      title: "No confirmed payment is shown yet.",
      message:
        "If you have just paid and this page looks wrong, contact Gloamweald before trying again.",
      warning:
        "No confirmed payment was supplied. If you have a payment receipt, keep it for your records.",
      showWarning: true,
    });
  }

  function renderCheckoutResult(details, errorMessage = "") {
    const result = document.querySelector("[data-checkout-result]");
    if (!result) return;

    result.hidden = false;
    result.innerHTML = `
      <h3>${errorMessage ? "Checkout needs attention" : "Enquiry email ready"}</h3>
      <p>${errorMessage ? escapeHtml(errorMessage) : "This email is only for pre-payment enquiries or quoted shipping. Paid PayPal and Stripe orders receive order confirmation by email after payment."}</p>
      <div class="checkout-result-actions">
        <a class="button button--solid" href="${checkoutMailto(details)}">Email enquiry details</a>
      </div>
    `;
    result.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function handleCheckoutSubmit(event) {
    event.preventDefault();
    const details = currentCheckoutDetails(event.currentTarget);
    if (!details.items.length) return;
    renderCheckoutResult(details);
  }

  async function loadCheckoutConfig() {
    if (checkoutConfigPromise) return checkoutConfigPromise;

    checkoutConfigPromise = fetch(PAYPAL_CONFIG_ENDPOINT, {
      headers: { Accept: "application/json" },
      cache: "no-store",
    })
      .then(async (response) => {
        const data = await response.json().catch(() => ({}));
        checkoutConfig = {
          configured: Boolean(response.ok && data.configured !== false && data.paypalClientId),
          loaded: true,
          paypalConfigured: Boolean(response.ok && (data.paypalConfigured ?? data.configured) && data.paypalClientId),
          paypalClientId: String(data.paypalClientId || "").trim(),
          currency: String(data.currency || PAYPAL_CURRENCY).trim() || PAYPAL_CURRENCY,
          paypalEnv: String(data.paypalEnv || "sandbox").trim() || "sandbox",
          previewCheckout: response.ok && data.previewCheckout === true,
          stripeConfigured: Boolean(data.stripeConfigured),
          stripeError: String(data.stripeError || "").trim(),
          error: data.error || "PayPal checkout is temporarily unavailable. Please try again later or contact Gloamweald.",
        };
        return checkoutConfig;
      })
      .catch(() => {
        checkoutConfig = {
          ...checkoutConfig,
          loaded: true,
          paypalConfigured: false,
          stripeConfigured: false,
          stripeError: "Card checkout is temporarily unavailable. Please try again later or contact Gloamweald.",
          error: "PayPal checkout is temporarily unavailable. Please try again later or contact Gloamweald.",
        };
        return checkoutConfig;
      });

    return checkoutConfigPromise;
  }

  function updatePayPalStatus() {
    const status = document.querySelector("[data-paypal-status]");
    const buttonContainer = document.querySelector("[data-paypal-buttons]");
    const checkoutForm = document.querySelector("[data-checkout-form]");
    if (!status || !buttonContainer || !checkoutForm) return;

    const details = currentCheckoutDetails(checkoutForm);
    buttonContainer.hidden = !paypalReady() || details.needsQuote || details.items.length === 0;

    if (!details.items.length) {
      status.textContent = "Add something to the cart to activate PayPal checkout.";
      return;
    }

    if (details.needsQuote) {
      status.textContent =
        "International shipping needs a custom quote before PayPal payment can be taken. Use the enquiry email button for this order.";
      return;
    }

    if (!checkoutConfig.loaded) {
      status.textContent = "Checking PayPal checkout...";
      return;
    }

    if (!paypalReady()) {
      status.textContent =
        checkoutConfig.error ||
        "PayPal checkout is temporarily unavailable. Please try again later or contact Gloamweald.";
      return;
    }

    status.textContent =
      "Use the PayPal button below. Your order confirmation will be emailed after payment is complete.";
  }

  function updateStripeStatus() {
    const status = document.querySelector("[data-stripe-status]");
    const button = document.querySelector("[data-stripe-checkout-button]");
    const checkoutForm = document.querySelector("[data-checkout-form]");
    if (!status || !button || !checkoutForm) return;

    const details = currentCheckoutDetails(checkoutForm);
    button.hidden = !stripeReady() || details.needsQuote || details.items.length === 0;
    button.disabled = !stripeReady() || details.needsQuote || details.items.length === 0;

    if (!details.items.length) {
      status.textContent = "Add something to the cart to activate Stripe checkout.";
      return;
    }

    if (details.needsQuote) {
      status.textContent =
        "International shipping needs a custom quote before Stripe payment can be taken. Use the enquiry email button for this order.";
      return;
    }

    if (!checkoutConfig.loaded) {
      status.textContent = "Checking card checkout...";
      return;
    }

    if (!stripeReady()) {
      status.textContent =
        checkoutConfig.stripeError ||
        "Card checkout is temporarily unavailable. Please try again later or contact Gloamweald.";
      return;
    }

    status.textContent =
      "Use Stripe for secure card payment. Your cart will clear after payment is confirmed.";
  }

  function loadPayPalSdk() {
    if (!paypalReady()) {
      return Promise.reject(new Error("PayPal checkout is not configured."));
    }

    if (window.paypal?.Buttons) return Promise.resolve();

    return new Promise((resolve, reject) => {
      const existing = document.querySelector("[data-paypal-sdk]");
      if (existing) {
        existing.addEventListener("load", resolve, { once: true });
        existing.addEventListener("error", reject, { once: true });
        return;
      }

      const script = document.createElement("script");
      const params = new URLSearchParams({
        "client-id": checkoutConfig.paypalClientId,
        currency: checkoutConfig.currency || PAYPAL_CURRENCY,
        intent: "capture",
        components: "buttons",
        "disable-funding": "card,credit,paylater,venmo",
      });

      script.src = `https://www.paypal.com/sdk/js?${params.toString()}`;
      script.dataset.paypalSdk = "";
      script.async = true;
      script.addEventListener("load", resolve, { once: true });
      script.addEventListener("error", reject, { once: true });
      document.head.append(script);
    });
  }

  async function renderPayPalButtons() {
    const buttonContainer = document.querySelector("[data-paypal-buttons]");
    const status = document.querySelector("[data-paypal-status]");
    const checkoutForm = document.querySelector("[data-checkout-form]");
    if (!buttonContainer || !status || !checkoutForm || !paypalReady() || buttonContainer.dataset.rendered) return;

    try {
      await loadPayPalSdk();
      window.paypal
        .Buttons({
          style: {
            layout: "vertical",
            color: "silver",
            shape: "rect",
            label: "paypal",
          },
          onClick(_data, actions) {
            const details = currentCheckoutDetails(checkoutForm);

            if (!checkoutForm.reportValidity() || !details.items.length || details.needsQuote) {
              updatePayPalStatus();
              return actions.reject();
            }

            return actions.resolve();
          },
          createOrder() {
            return createBackendPayPalOrder(checkoutForm);
          },
          async onApprove(data, actions) {
            try {
              const capture = await postCheckoutJson(PAYPAL_CAPTURE_ORDER_ENDPOINT, {
                orderID: data.orderID,
                orderToken: checkoutForm.dataset.paypalOrderToken || "",
              });
              await redirectToSuccess(capture);
            } catch (error) {
              if (error.message.includes("INSTRUMENT_DECLINED") && actions?.restart) {
                return actions.restart();
              }
              renderCheckoutResult(currentCheckoutDetails(checkoutForm), error.message);
            }
          },
          async onCancel() {
            try {
              await cancelCheckout();
              status.textContent = "PayPal checkout was cancelled. Your cart is still here.";
            } catch (error) {
              status.textContent = error.message;
            }
          },
          onError(error) {
            console.error("PayPal checkout error", error);
            status.textContent =
              "PayPal could not complete checkout. Please try again or use the backup email button.";
          },
        })
        .render(buttonContainer);

      buttonContainer.dataset.rendered = "true";
    } catch (error) {
      console.error("PayPal SDK failed to load", error);
      status.textContent =
        "PayPal checkout could not load. Please try again later or contact Gloamweald.";
    }
  }

  async function initialiseCheckout() {
    renderCartPage();
    renderSuccessPage();
    updatePayPalStatus();
    updateStripeStatus();
    await loadCheckoutConfig();
    const previewNotice = document.querySelector("[data-checkout-preview]");
    if (previewNotice) previewNotice.hidden = !checkoutConfig.previewCheckout;
    updatePayPalStatus();
    updateStripeStatus();
    renderPayPalButtons();
    if (new URLSearchParams(location.search).get("checkout") === "stripe-cancelled") {
      cancelCheckout().catch((error) => {
        const status = document.querySelector("[data-stripe-status]");
        if (status) status.textContent = error.message;
      });
    }
  }

  document.addEventListener("click", (event) => {
    const changeButton = event.target.closest("[data-cart-change]");
    if (changeButton) {
      const cartKey = changeButton.dataset.cartChange;
      const delta = Number(changeButton.dataset.cartDelta);
      updateCartItem(cartKey, delta);
      return;
    }

    const removeButton = event.target.closest("[data-cart-remove]");
    if (removeButton) {
      removeCartItem(removeButton.dataset.cartRemove);
      return;
    }
  });

  document.querySelector("[data-checkout-country]")?.addEventListener("change", renderShippingOptions);
  document.querySelector("[data-shipping-method]")?.addEventListener("change", renderCartPage);
  document.querySelector("[data-checkout-form]")?.addEventListener("submit", handleCheckoutSubmit);
  document.querySelector("[data-stripe-checkout-button]")?.addEventListener("click", handleStripeCheckout);
  discountForm?.addEventListener("submit", applyCartDiscount);
  if (discountForm && appliedDiscount) {
    discountForm.elements.namedItem("code").value = appliedDiscount.code;
  }
  document.querySelector("[data-remove-discount]")?.addEventListener("click", () => {
    saveCartDiscount(null);
    discountForm.reset();
    discountForm.elements.namedItem("code").focus();
    discountStatus.textContent = "Discount removed.";
  });

  document.querySelector("[data-dismiss-cart-notice]")?.addEventListener("click", () => {
    dismissCartNotices();
    renderCartPage();
  });
  document.querySelector("[data-dismiss-cart-prices]")?.addEventListener("click", () => {
    dismissCartPriceChanges();
    renderCartPage();
  });
  document.querySelector("[data-cancel-checkout]")?.addEventListener("click", () => {
    cancelCheckout().catch((error) => {
      const message = document.querySelector("[data-active-checkout-message]");
      if (message) message.textContent = error.message;
    });
  });
  window.addEventListener("storage", (event) => {
    if (event.key === null || event.key === checkoutKeyStorage()) showActiveCheckout().catch(() => {});
  });
  initialiseCheckout().then(showActiveCheckout).catch(() => {});
})();
