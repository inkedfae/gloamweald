(() => {
  "use strict";

  /*
    Product data lives in src/product-catalog.js.
    This compatibility loader keeps the existing non-module pages working without
    duplicating product IDs, prices, or catalogue metadata here.
  */
  const CATALOG_PATH = "src/product-catalog.js?v=2";

  function loadPreviewConfig() {
    const { hostname } = window.location;
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(hostname);
    const pagesPreview = /^[^.]+\.[^.]+\.pages\.dev$/.test(hostname);
    if (!local && !pagesPreview) return null;

    try {
      const request = new XMLHttpRequest();
      request.open("GET", "/api/checkout-config", false);
      request.send(null);
      return request.status === 200 ? JSON.parse(request.responseText) : null;
    } catch {
      return null;
    }
  }

  function loadCatalogSource() {
    const request = new XMLHttpRequest();
    request.open("GET", CATALOG_PATH, false);
    request.send(null);

    if (request.status && (request.status < 200 || request.status >= 300)) {
      throw new Error(`Could not load ${CATALOG_PATH}.`);
    }

    return request.responseText;
  }

  function evaluateCatalog(source) {
    const browserSource = source
      .replaceAll("export const ", "const ")
      .replaceAll("export function ", "function ");

    return new Function(
      `${browserSource}
      return {
        CATALOG_CURRENCY,
        CLASP_OPTIONS,
        collections: GLOAMWEALD_COLLECTIONS,
        productTypes: PRODUCT_TYPE_CONFIG,
        productProfiles: PRODUCT_PROFILES,
        productAesthetics: PRODUCT_AESTHETICS,
        products: GLOAMWEALD_PRODUCTS,
        testProducts: GLOAMWEALD_TEST_PRODUCTS,
        archivedProductById,
        archivedProductBySlug,
        publishedProductForLegacySlug,
        canPurchaseProduct,
        cartLineKey,
        checkoutConfiguredLineItem,
        claspOptionsForProduct,
        claspSupportsExtender,
        configuredBaseAmount,
        configuredCartLine,
        configuredUnitAmount,
        customisationForProduct,
        findClaspOption,
        findExtenderOption,
        findLengthOption,
        findPendantOption,
        extenderOptionsForProduct,
        lengthOptionsForProduct,
        normaliseProductConfiguration,
        pendantOptionsForProduct,
        productById,
        productBySlug,
        productDisplayPrice,
        productPriceAmount,
        productSlug,
        selectionSummary,
        validateProductCatalogue,
      };`,
    )();
  }

  try {
    const catalog = evaluateCatalog(loadCatalogSource());
    const checkoutConfig = loadPreviewConfig();
    const previewCheckout = checkoutConfig?.previewCheckout === true;
    const checkoutOptions = { includeTestProducts: previewCheckout };
    const visibleTestProducts = catalog.testProducts.filter((product) => product.showInCatalogue === true);
    window.GLOAMWEALD_COLLECTIONS = catalog.collections;
    window.GLOAMWEALD_PRODUCT_TYPES = catalog.productTypes;
    window.GLOAMWEALD_CLASP_OPTIONS = catalog.CLASP_OPTIONS;
    window.GLOAMWEALD_PRODUCTS = [...catalog.products, ...visibleTestProducts].map((product) => ({
      ...product,
      displayPrice: catalog.productDisplayPrice(product),
    }));
    window.GloamwealdCatalog = {
      ...catalog,
      products: window.GLOAMWEALD_PRODUCTS,
      checkoutConfig,
      previewCheckout,
      productById: (id) => catalog.productById(id, checkoutOptions) ||
        visibleTestProducts.find((product) => product.id === id),
      productBySlug: (slug) => catalog.productBySlug(slug, checkoutOptions) ||
        visibleTestProducts.find((product) => catalog.productSlug(product) === slug),
      configuredCartLine: (input) => catalog.configuredCartLine(input, checkoutOptions),
      canPurchaseProduct: (product) => catalog.canPurchaseProduct(product, checkoutOptions),
    };
  } catch (error) {
    console.error("Gloamweald product catalogue could not be loaded.", error);
    window.GLOAMWEALD_COLLECTIONS = window.GLOAMWEALD_COLLECTIONS || {};
    window.GLOAMWEALD_PRODUCT_TYPES = window.GLOAMWEALD_PRODUCT_TYPES || {};
    window.GLOAMWEALD_CLASP_OPTIONS = window.GLOAMWEALD_CLASP_OPTIONS || {};
    window.GLOAMWEALD_PRODUCTS = window.GLOAMWEALD_PRODUCTS || [];
    window.GloamwealdCatalog = window.GloamwealdCatalog || {};
  }
})();
