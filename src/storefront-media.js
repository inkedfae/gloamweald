import { assetUrl } from "./asset-paths.js";
import data from "./catalogue-data.js";
import { escapeHtml } from "./storefront-links.js";

const widthsByImage = data.cardImagePaths;
const cardSizes = "(max-width: 680px) 95vw, (max-width: 900px) 46vw, (max-width: 1120px) 31vw, 24vw";

export function cardImageAttributes(image) {
  const original = escapeHtml(assetUrl(image.src));
  const widths = widthsByImage[image.src];
  if (!widths?.length) return `src="${original}"`;
  const encoded = assetUrl(image.src);
  const srcset = widths.map((width) => `${encoded}.card-${width}.webp ${width}w`).join(", ");
  const fallback = widths[1] || widths[0];
  return `src="${encoded}.card-${fallback}.webp" srcset="${srcset}" sizes="${cardSizes}"`;
}
