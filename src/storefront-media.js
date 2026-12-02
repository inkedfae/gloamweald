import data from "./catalogue-data.generated.js";
import { escapeHtml } from "./storefront-links.js";

const paths = new Set(data.cardImagePaths);
const cardSizes = "(max-width: 680px) 95vw, (max-width: 900px) 46vw, (max-width: 1120px) 31vw, 24vw";

export function cardImageAttributes(image) {
  const original = escapeHtml(image.src);
  if (!paths.has(image.src)) return `src="${original}"`;
  const srcset = [320, 640, 960].map((width) => `${original}.card-${width}.webp ${width}w`).join(", ");
  return `src="${original}.card-640.webp" srcset="${srcset}" sizes="${cardSizes}"`;
}
