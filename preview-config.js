// The preview flag separates sandbox carts from the live cart.
async function loadPreviewConfig() {
  const { hostname } = window.location;
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(hostname);
  const pagesPreview = /^[^.]+\.[^.]+\.pages\.dev$/.test(hostname);
  if (!local && !pagesPreview) return null;

  try {
    const response = await fetch("/api/checkout-config");
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

export const previewConfig = await loadPreviewConfig();
