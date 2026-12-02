import data from "./catalogue-data.generated.js";
import { GLOAMWEALD_PRODUCTS } from "./product-catalog.js";

export const WORLD_HUB_HERO = data.world.hero;
export const WORLD_BEGIN_HERE = data.world.book;
export const WORLD_LORE_FROM_EDGE = data.stories;
export const WORLD_COLLECTION_CARDS = data.collections;

export function relatedProductsForStory(id) {
  return GLOAMWEALD_PRODUCTS.filter((product) => product.storyIds?.includes(id));
}
