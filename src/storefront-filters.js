import * as catalog from "./product-catalog.js";

const { GLOAMWEALD_PRODUCTS: products, PRODUCT_TYPE_CONFIG: productTypes,
  PRODUCT_PROFILES: productProfiles, PRODUCT_AESTHETICS: productAesthetics } = catalog;
export const SHOP_COMPONENTS = Object.fromEntries(
  Object.entries(catalog.PRODUCT_COMPONENTS).map(([id, component]) => [id, component.label]),
);

export function productHasLore(product) {
  return typeof product?.lore === "string" && product.lore.trim().length > 0;
}

export function productComponentList(product) {
  const components = [...(product?.components || [])];
  if (productHasLore(product) && !components.includes("lore")) components.push("lore");
  return components;
}

export function productAestheticList(product) {
  const defaultPendant = catalog.pendantOptionsForProduct(product).find((option) => option.isDefault);
  return [...new Set([
    ...(product.aesthetics || []),
    ...(product.pendantAesthetics?.[defaultPendant?.id] || []),
  ])];
}

export function shopFilterGroups() {
  const labels = {
    type: Object.fromEntries(Object.entries(productTypes).map(([id, config]) => [id, config.label || config.title])),
    profile: Object.fromEntries(Object.entries(productProfiles).map(([id, profile]) => [id, profile.label])),
    aesthetic: Object.fromEntries(Object.entries(productAesthetics).map(([id, aesthetic]) => [id, aesthetic.label])),
    component: SHOP_COMPONENTS,
  };
  const used = {
    type: products.map(({ type }) => type),
    profile: products.map(({ profile }) => profile).filter(Boolean),
    aesthetic: products.flatMap(productAestheticList),
    component: products.flatMap(productComponentList),
  };
  const shownComponents = new Set(used.component);
  for (const [id, component] of Object.entries(catalog.PRODUCT_COMPONENTS)) {
    if (component.alwaysShow) shownComponents.add(id);
    if (component.legacy) shownComponents.delete(id);
  }
  // Retain known values for bookmarked filters whose pieces have been archived.
  return Object.fromEntries(Object.entries(labels).map(([name, groupLabels]) => {
    const shown = name === "component" ? shownComponents : new Set(used[name]);
    return [name, { labels: groupLabels, values: [...new Set([...Object.keys(groupLabels), ...shown])], shown }];
  }));
}

export function filterLabel(group, value) {
  return group.name === "component" && value === "fossil" ? "Remove Fossil filter" : group.labels[value] || value;
}

export function allPiecesLabel(count) {
  return `Showing all ${count} ${count === 1 ? "piece" : "pieces"}.`;
}

export function initialiseShopFilters() {
  const panel = document.querySelector("[data-shop-filters]");
  const grid = document.querySelector("[data-shop-grid]");
  if (!panel || !grid) return;

  const search = panel.querySelector("#shop-search");
  const clearSearch = panel.querySelector(".shop-search-clear");
  const sort = panel.querySelector("#shop-sort");
  const status = panel.querySelector("#filter-status");
  const clear = panel.querySelector("#clear-filters");
  const empty = document.querySelector("#empty-state");
  const scrollTopButton = document.querySelector(".shop-scroll-top");
  const profiles = productProfiles || {};
  const aesthetics = productAesthetics || {};
  const profileOrder = Object.keys(profiles);
  const searchable = (value) => String(value || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const productsById = new Map(products.map((product) => [product.id, product]));

  const cards = [...grid.querySelectorAll("[data-product]")].map((card, index) => {
    const product = productsById.get(card.dataset.productId);
    return {
      card,
      index,
      price: card.dataset.priceValue === "" ? null : Number(card.dataset.priceValue),
      profile: profileOrder.indexOf(product.profile),
      searchText: searchable([
        product.name,
        product.description,
        product.material,
        product.weave,
        productTypes[product.type]?.label,
        profiles[product.profile]?.label,
      ].join(" ")),
      facets: {
        type: [product.type],
        profile: product.profile ? [product.profile] : [],
        aesthetic: productAestheticList(product),
        component: productComponentList(product),
      },
    };
  });

  const groups = Object.entries(shopFilterGroups()).map(([name, model]) => {
    const fieldset = panel.querySelector(`[data-shop-filter="${name}"]`);
    return { ...model, name, fieldset, options: fieldset.querySelector(".filter-options"), selected: new Set() };
  });
  const profileGroup = groups.find((group) => group.name === "profile");
  for (const option of sort.options) {
    if (option.value.startsWith("profile-")) option.hidden = profileGroup.shown.size < 2;
  }

  function renderFilterOptions(group) {
    const visibleValues = group.values.filter((value) => group.shown.has(value) || group.selected.has(value));
    group.fieldset.hidden = visibleValues.length === 0;
    group.options.replaceChildren(...visibleValues.map((value) => {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.filterValue = value;
      button.textContent = filterLabel(group, value);
      button.setAttribute("aria-pressed", String(group.selected.has(value)));
      return button;
    }));
  }

  function updateShopUrl() {
    const params = new URLSearchParams(location.search);
    params.delete("availability");
    for (const group of groups) {
      const values = group.values.filter((value) => group.selected.has(value));
      values.length ? params.set(group.name, values.join(",")) : params.delete(group.name);
    }
    const query = search.value.trim();
    query ? params.set("q", query) : params.delete("q");
    sort.value === "default" ? params.delete("sort") : params.set("sort", sort.value);
    const serialized = params.toString();
    history.replaceState(history.state, "", `${location.pathname}${serialized ? `?${serialized}` : ""}${location.hash}`);
  }

  function sortProducts() {
    const [field, direction] = sort.value.split("-");
    const sorted = [...cards];
    if (field === "profile" || field === "price") {
      sorted.sort((a, b) => {
        const first = a[field];
        const second = b[field];
        if (first === second) return a.index - b.index;
        if (first === null || first === -1) return 1;
        if (second === null || second === -1) return -1;
        return direction === "ascending" ? first - second : second - first;
      });
    }
    grid.append(...sorted.map(({ card }) => card));
  }

  function updateScrollTopButton() {
    scrollTopButton.hidden = panel.getBoundingClientRect().bottom > 0;
  }

  function updateProducts() {
    const activeGroups = groups.filter((group) => group.selected.size > 0);
    const terms = searchable(search.value.trim()).split(/\s+/).filter(Boolean);
    let visibleCount = 0;

    for (const entry of cards) {
      const matchesFilters = activeGroups.every(({ name, selected }) =>
        entry.facets[name].some((value) => selected.has(value)),
      );
      const matchesSearch = terms.every((term) => entry.searchText.includes(term));
      entry.card.hidden = !matchesFilters || !matchesSearch;
      if (!entry.card.hidden) visibleCount += 1;
    }

    clearSearch.hidden = search.value === "";
    clear.hidden = activeGroups.length === 0 && terms.length === 0;
    empty.hidden = visibleCount !== 0;
    const noun = cards.length === 1 ? "piece" : "pieces";
    status.textContent = clear.hidden
      ? allPiecesLabel(cards.length)
      : `Showing ${visibleCount} of ${cards.length} ${noun}.`;
    updateScrollTopButton();
  }

  function restoreShopState() {
    const params = new URLSearchParams(location.search);
    for (const group of groups) {
      const values = params.getAll(group.name).flatMap((value) => value.split(",").map((part) => part.trim()));
      group.selected = new Set(values.filter((value) => group.values.includes(value)));
      renderFilterOptions(group);
    }
    search.value = params.get("q") || "";
    const requestedSort = params.get("sort");
    sort.value = [...sort.options].some((option) => option.value === requestedSort && !option.hidden)
      ? requestedSort
      : "default";
    if (params.has("availability") || requestedSort === "made-to-order") updateShopUrl();
    sortProducts();
    updateProducts();
  }

  for (const group of groups) {
    group.options.addEventListener("click", (event) => {
      const button = event.target.closest("[data-filter-value]");
      if (!button) return;

      const { filterValue } = button.dataset;
      if (group.selected.has(filterValue)) {
        group.selected.delete(filterValue);
      } else {
        group.selected.add(filterValue);
      }
      if (!group.shown.has(filterValue)) {
        renderFilterOptions(group);
        (group.options.querySelector("button") || search).focus({ preventScroll: true });
      } else {
        button.setAttribute("aria-pressed", String(group.selected.has(filterValue)));
      }
      updateShopUrl();
      updateProducts();
    });
  }

  clear.addEventListener("click", () => {
    search.value = "";
    for (const group of groups) {
      group.selected.clear();
      renderFilterOptions(group);
    }
    updateShopUrl();
    updateProducts();
    search.focus();
  });

  search.addEventListener("input", () => {
    updateShopUrl();
    updateProducts();
  });
  clearSearch.addEventListener("click", () => {
    search.value = "";
    search.focus();
    search.dispatchEvent(new Event("input", { bubbles: true }));
  });
  sort.addEventListener("change", () => {
    sortProducts();
    updateShopUrl();
  });

  scrollTopButton.addEventListener("click", () => {
    document.querySelector(".page-hero--shop h1")?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  });
  window.addEventListener("scroll", updateScrollTopButton, { passive: true });
  window.addEventListener("resize", updateScrollTopButton);
  window.addEventListener("popstate", restoreShopState);
  restoreShopState();
}
