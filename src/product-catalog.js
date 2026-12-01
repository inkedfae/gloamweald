/*
  Product catalogue source of truth.

  Edit launch products in LAUNCH_PRODUCT_DEFINITIONS. Keep IDs and slugs stable
  when editing titles, and use lowercase, URL-safe values. Public purchase needs
  a confirmed price, placeholderPrice: false, and orderable: true.
  List photos in gallery order under images: [{ src, alt }]. On desktop shop
  cards, the second photo also previews when the pointer is over the first.

  Every launch product can override its shared settings with product-specific
  values. Verify provisional length and clasp settings before accepting orders.
  Set publication: "archived" to remove a launch product from public listings
  and checkout while preserving its record for existing lore and old links.
*/

export const CATALOG_CURRENCY = "AUD";

export const CLASP_OPTIONS = Object.freeze({
  carabiner: {
    id: "carabiner",
    name: "Carabiner",
    priceDelta: 0,
    supportsExtender: true,
  },
  bayonet: {
    id: "bayonet",
    name: "Bayonet clasp",
    priceDelta: 0,
    supportsExtender: false,
  },
  "swivel-hook": {
    id: "swivel-hook",
    name: "Swivel hook clasp",
    priceDelta: 0,
    supportsExtender: false,
  },
  lobster: {
    id: "lobster",
    name: "Lobster clasp",
    priceDelta: 1,
    image: "",
    dimensions: "Measurement to be added",
    supportsExtender: true,
    description: "A compact, conventional jewellery clasp.",
  },
  "ring-clasp": {
    id: "ring-clasp",
    name: "Ring clasp",
    priceDelta: 0,
    image: "",
    dimensions: "Measurement to be added",
    supportsExtender: true,
    description: "A ring-style closure used as the included clasp on selected bracelets.",
  },
  toggle: {
    id: "toggle",
    name: "Toggle clasp",
    priceDelta: 3,
    image: "",
    dimensions: "Measurement to be added",
    supportsExtender: true,
    description: "A decorative ring-and-bar closure.",
  },
  "small-carabiner": {
    id: "small-carabiner",
    name: "Small carabiner",
    priceDelta: 3,
    image: "",
    dimensions: "Measurement to be added",
    supportsExtender: true,
    description: "A sturdy clip with a compact profile.",
  },
  "medium-carabiner": {
    id: "medium-carabiner",
    name: "Medium carabiner",
    priceDelta: 3,
    image: "",
    dimensions: "Measurement to be added",
    supportsExtender: true,
    description: "A stronger visible clip suited to heavier pieces.",
  },
  "large-carabiner": {
    id: "large-carabiner",
    name: "Large carabiner",
    priceDelta: 3,
    image: "",
    dimensions: "Measurement to be added",
    supportsExtender: true,
    description: "A bolder clip for substantial pieces.",
  },
  "slide-lock": {
    id: "slide-lock",
    name: "Slide-lock clasp",
    priceDelta: 3,
    image: "",
    dimensions: "Measurement to be added",
    supportsExtender: true,
    description: "A broad clasp for cuff-style chainmaille.",
  },
});

export const PRODUCT_TYPE_CONFIG = Object.freeze({
  bracelets: {
    slug: "bracelets",
    label: "Bracelet",
    title: "Bracelets",
    description:
      "Bracelet sizes refer to the finished end-to-end length, including the clasp. Each bracelet is sized before being added to the cart, and compatible clasp and extender options are shown on the individual product page.",
    buyingGuideTitle: "Sizing & customisation guide",
    buyingGuide: [
      "Measure an existing bracelet end to end, including the clasp.",
      "If you do not have a bracelet to measure, measure your wrist and add ease for comfort.",
      "Wide or heavy bracelets may feel tighter than finer chains.",
      "Many weaves are built in repeating sections, so the finished length may be up to 5 mm longer than requested rather than smaller.",
      "Extenders are available with compatible clasp styles.",
      "Clasp options vary by design.",
    ],
    fallbackUrl: "/types/bracelets",
  },
  necklaces: {
    slug: "necklaces",
    label: "Necklace",
    title: "Necklaces",
    description:
      "Single-weave necklaces are offered at finished lengths of 41, 46, 51 and 56 cm, including the clasp and attachment hardware. The individual product page shows the options for that design.",
    buyingGuideTitle: "Sizing & customisation guide",
    buyingGuide: [
      "Measure a necklace that falls where you want the new piece to sit, or use string to test the desired drop.",
      "Measure the string against a ruler before choosing a length.",
      "A compatible 5 cm or 7 cm extender adds adjustable wearing length.",
      "Contact Gloamweald for a custom length before ordering.",
      "Pendants may alter the visual drop even when the chain length is unchanged.",
    ],
    fallbackUrl: "/types/necklaces",
  },
  "wallet-chains": {
    slug: "wallet-chains",
    label: "Wallet Chain",
    title: "Wallet chains",
    description:
      "Wallet-chain length is measured from one attachment point to the other along the chain. Use string to test the amount of drape you want between your belt loop and wallet, keys or other attachment point, then measure the string.",
    buyingGuideTitle: "Sizing & customisation guide",
    buyingGuide: [
      "A longer chain creates a deeper drape.",
      "Attachment hardware contributes to the total finished length.",
      "The selected length refers to the complete end-to-end item, including hardware.",
      "Extenders are not offered on wallet chains unless a specific product enables an equivalent option.",
    ],
    fallbackUrl: "/types/wallet-chains",
  },
  earrings: {
    slug: "earrings",
    label: "Earrings",
    title: "Earrings",
    description: "Earrings are listed with their relevant hardware and dimensions on each product page.",
    buyingGuideTitle: "Sizing & customisation guide",
    buyingGuide: ["Check the product page for dimensions, weight notes and available hardware."],
    fallbackUrl: "/types/earrings",
  },
  cuffs: {
    slug: "cuffs",
    label: "Cuff",
    title: "Cuffs",
    description: "Check each cuff for its finished length, dimensions and closure options.",
    buyingGuideTitle: "Sizing & customisation guide",
    buyingGuide: ["Measure a cuff that fits you and check the length and closure details before ordering."],
    fallbackUrl: "/types/cuffs",
  },
  other: {
    slug: "other",
    label: "Accessories",
    title: "Accessories",
    description: "Accessories and other pieces use product-specific notes and customisation where relevant.",
    buyingGuideTitle: "Sizing & customisation guide",
    buyingGuide: ["Check the product page for measurements and available options."],
    fallbackUrl: "/types/other",
  },
});

export const PRODUCT_PROFILES = Object.freeze({
  micromaille: {
    label: "Micromaille / Delicate",
    description: "Fine-scale construction, intricate detailing, and delicate proportions",
  },
  light: {
    label: "Light",
    description: "Subtle, low-profile, and relatively lightweight",
  },
  standard: {
    label: "Standard",
    description: "Balanced proportions with a meaningful presence",
  },
  heavy: {
    label: "Heavy",
    description: "Bold, substantial, and visually prominent",
  },
});

export const PRODUCT_AESTHETICS = Object.freeze({
  minimal: {
    label: "Minimal",
    description: "Clean forms, restrained detailing, understated construction",
  },
  industrial: {
    label: "Industrial",
    description: "Mechanical structures, exposed hardware, utilitarian steelwork",
  },
  armoured: {
    label: "Armoured",
    description: "Dense interlocking structures, maille, and armour-inspired forms",
  },
  barbed: {
    label: "Barbed",
    description: "Sharp silhouettes, pointed forms, and aggressive textures",
  },
  "dark-romantic": {
    label: "Dark Romantic",
    description: "Flowing, intricate, ornamental, or elegant forms",
  },
  organic: {
    label: "Organic",
    description: "Natural materials or structures inspired by organic forms",
  },
  folkloric: {
    label: "Folkloric",
    description: "Mythological, otherworldly, historical, or folklore-inspired designs",
  },
});

export function createLengthOptions(ranges) {
  const options = [];
  ranges.forEach(({ from, to, step, priceDelta = 0 }) => {
    for (let value = from; value <= to + 0.0001; value += step) {
      const rounded = Math.round(value * 10) / 10;
      options.push({
        value: rounded,
        label: `${rounded.toLocaleString("en-AU", { maximumFractionDigits: 1 })} cm`,
        priceDelta,
      });
    }
  });
  return options;
}

export const STANDARD_BRACELET_LENGTHS = Object.freeze(
  createLengthOptions([
    { from: 14, to: 21, step: 0.5, priceDelta: 0 },
    { from: 21.5, to: 23, step: 0.5, priceDelta: 5 },
    { from: 23.5, to: 25, step: 0.5, priceDelta: 10 },
  ]),
);

export const BRACELET_LENGTH_TOLERANCE_NOTE =
  "I will do my best to come as close to the specified length as possible. This may involve extra rings or modified patterns near the clasp, and may not be exact. If I cannot make it exactly the desired length, I will never make it smaller; it may instead finish up to 5 mm over the desired length. Some weaves also flex and shift with tension, so measurements are taken with the bracelet extended to its full length.";

export const NECKLACE_LENGTH_ADJUSTMENT_NOTE =
  "Necklaces are generally made to the advertised length. You may request up to 5 cm less or up to 2 cm over the listed length. For other alterations or lengths, contact Gloamweald before ordering so I can provide a more appropriate price.";

export const STANDARD_EXTENDER_OPTIONS = Object.freeze(
  createLengthOptions([
    { from: 2, to: 5, step: 1, priceDelta: 0 },
    { from: 6, to: 10, step: 1, priceDelta: 1 },
  ]),
);

function necklaceAdjustmentOptions(advertisedLengthCm) {
  const base = Number(advertisedLengthCm);
  if (!Number.isFinite(base) || base <= 0) return [];

  return createLengthOptions([{ from: base - 5, to: base + 2, step: 1, priceDelta: 0 }]).map(
    (option) => {
      const difference = Math.round((option.value - base) * 10) / 10;
      const suffix =
        difference === 0
          ? "advertised length"
          : `${difference > 0 ? "+" : ""}${difference.toLocaleString("en-AU", {
              maximumFractionDigits: 1,
            })} cm`;

      return {
        ...option,
        label: `${option.label} (${suffix})`,
      };
    },
  );
}

export const STANDARD_WALLET_CHAIN_LENGTHS = Object.freeze(
  createLengthOptions([
    { from: 45, to: 65, step: 5, priceDelta: 0 },
    { from: 70, to: 80, step: 5, priceDelta: 10 },
  ]),
);

export const WALLET_CHAIN_PENDANT_OPTIONS = Object.freeze({
  sword: {
    id: "sword",
    label: "Sword pendant",
    priceDelta: 0,
  },
  raven: {
    id: "raven",
    label: "Raven pendant",
    priceDelta: 0,
  },
  "raven-skull": {
    id: "raven-skull",
    label: "Raven skull pendant",
    priceDelta: 0,
  },
  none: {
    id: "none",
    label: "No pendant",
    priceDelta: 0,
  },
});

export const GLOAMWEALD_COLLECTIONS = Object.freeze({
  morrigan: {
    name: "The Morrigan",
    url: "collection-morrigan.html",
  },
  tenebris: {
    name: "Tenebris",
    url: "collection-tenebris.html",
  },
  "wyrms-hoard": {
    name: "The Wyrm's Hoard",
    url: "collection-wyrms-hoard.html",
  },
});

const STANDARD_LENGTH_LABELS = Object.freeze({
  bracelets: "Finished bracelet length",
  necklaces: "Finished necklace length",
  "wallet-chains": "Finished wallet-chain length",
});
const NECKLACE_INCH_LABELS = Object.freeze({ 41: 16, 46: 18, 51: 20, 56: 22 });
const STANDARD_LENGTH_HELP = "Finished length is measured from end-to-end, inclusive of clasp/s.";

const LAUNCH_EXTENDERS = Object.freeze({
  bracelets: {
    enabled: true,
    options: [
      { value: 3, label: "3 cm", priceDelta: 0 },
      { value: 5, label: "5 cm", priceDelta: 1 },
      { value: 7, label: "7 cm", priceDelta: 2 },
    ],
  },
  necklaces: {
    enabled: true,
    options: [
      {
        value: 5,
        label: "5 cm",
        name: "5 cm stainless steel extender",
        material: "Stainless steel",
        dimensions: "5 cm",
        priceDelta: 0,
      },
      {
        value: 7,
        label: "7 cm",
        name: "7 cm stainless steel extender",
        material: "Stainless steel",
        dimensions: "7 cm",
        priceDelta: 1,
      },
    ],
  },
  "wallet-chains": { enabled: false },
});

function standardLengthConfig(type, lengthPrices, defaultLengthCm, overrides) {
  return {
    enabled: true,
    required: true,
    label: STANDARD_LENGTH_LABELS[type] || "Finished length",
    customOrder: true,
    helperText: STANDARD_LENGTH_HELP,
    toleranceNote: "The finished length may vary slightly depending on the weave and hardware.",
    ...overrides,
    defaultValue: defaultLengthCm,
    options: Object.entries(lengthPrices).map(([key, retailPrice]) => {
      const value = Number(key);
      const inches = type === "necklaces" ? NECKLACE_INCH_LABELS[value] : undefined;
      return { value, label: inches ? `${value} cm / ${inches}″` : `${value} cm`, retailPrice };
    }),
  };
}

const celticVisionsTogglePhoto = {
  src: "assets/images/catalogue/cv_standard_bracelet_toggle.jpg",
  alt: "Celtic Visions bracelet with its flared-bar toggle fastened",
};

const barbedCelticVisionsTogglePhoto = {
  src: "assets/images/catalogue/b-cv_heavy_bracelet_toggle.jpg",
  alt: "Barbed Celtic Visions bracelet with its flared-bar toggle fastened",
};

const dragonbackTogglePhoto = {
  src: "assets/images/catalogue/dragonback_micro_bracelet_toggle.jpg",
  alt: "Persian Dragonback micromaille bracelet with the straight toggle bar and ring unfastened",
};

const denseEuropeanMailleComparisonPhoto = {
  src: "assets/images/catalogue/eu4-1_weightcomparison_bracelet.jpg",
  alt: "Heavy and standard Dense European Maille bracelets side by side",
};

const halfPersianHeavyBayonetPhoto = {
  src: "assets/images/catalogue/hp4-1_heavy_bracelet_bayonet.jpg",
  alt: "Heavy Half-Persian bracelet with its bayonet clasp fastened",
};

const halfPersianLightNecklaceRingClaspPhoto = {
  src: "assets/images/catalogue/hp4-1_light_necklace_ringclasp.jpg",
  alt: "Light Half-Persian necklace on a display bust with the ring clasp at the front",
};

const halfPersianBraceletComparisonPhoto = {
  src: "assets/images/catalogue/hp4-1_weightcomparison_bracelet.jpg",
  alt: "Light, standard and heavy Half-Persian bracelets laid side by side",
};

const halfPersianNecklaceComparisonPhoto = {
  src: "assets/images/catalogue/hp4-1_weightcomparison_necklace.jpg",
  alt: "Light, standard and heavy Half-Persian necklaces layered on the same display bust",
};

const fullFlatPersianBayonetPhoto = {
  src: "assets/images/catalogue/ffp5-1_heavy_bracelet_bayonet.jpg",
  alt: "Full Flat Persian bracelet with its bayonet clasp fastened",
};

const jensPindLightBraceletTogglePhoto = {
  src: "assets/images/catalogue/jpl_light_bracelet_toggle.jpg",
  alt: "Light Jens Pind bracelet with its straight-bar toggle fastened",
};

const jensPindBraceletComparisonPhoto = {
  src: "assets/images/catalogue/jpl_weightcomparison_bracelet.jpg",
  alt: "Light, standard and heavy Jens Pind bracelets laid side by side",
};

const jensPindNecklaceComparisonPhoto = {
  src: "assets/images/catalogue/jpl_weightcomparison_necklace.jpg",
  alt: "Standard and heavy Jens Pind necklaces layered on the same display bust",
};

const bonelinkLore = {
  lore:
    `Hundreds of years ago, a long-forgotten story lived out deep within the Gloamweald, telling of a young maiden who lived in a small village at the edge of the forest. She was a kind girl, very ordinary by all accounts, with a stubborn streak that often ruffled feathers and, some whispered, was why she had still not married, despite being well past the age many thought she should have.

One evening, as the last of the day's light slipped behind the trees and villagers began closing shutters, lighting candles and calling their children indoors, she quietly walked into the Gloamweald alone, despite the warnings shouted after her, despite everybody knowing better than to wander beneath those trees after dark, and despite nobody understanding what could possibly have been important enough to draw her there.

By morning she had not returned.

The villagers gathered where the old road disappeared beneath the trees, waiting anxiously, certain that she would appear at any moment, but as the hours wore on and the sun climbed high above the forest before slowly beginning its descent once more, hope faded with the light. It was only as evening settled for a second time, the shadows growing long and twilight beginning to creep once more between the trunks, that somebody spotted movement deep amongst the trees.

A figure.

Then another cry rang out.

It was her.

Relief swept through the gathered villagers, and several of the braver souls hurried forward to meet her, laughing and calling her name, but their smiles quickly faded as she drew closer.

Her feet were bare, bloodied and caked with mud, the hem of her pale dress hanging in shredded strips, stained with earth and torn on briars, her hair loose, wild and tangled as though she had spent days pushing through undergrowth, and her face, almost unrecognisable beneath the dirt, seemed strangely empty, her wide, glassy eyes fixed on nothing at all.
\u0020\u0020
She never answered their questions, never acknowledged the frightened voices calling after her, never even seemed to notice the hands reaching out to help.

Instead, she walked silently through the crowd, clutching something so strange and gruesome that the villagers scarcely knew where to look.

It was a chain, fashioned from dozens of little bones, each one carefully strung together with coarse twine woven from her own hair. No one recognised the bones, no one knew what creature they belonged to, and no one was brave enough to ask where she had found them.

Ignoring the frightened whispers around her, she made her way back to the little cottage where she lived alone, disappearing inside and quietly closing the door behind her.

Over the days that followed, several well-intentioned villagers knocked upon her door, bringing warm meals, fresh bread, flowers from their gardens and every excuse they could think of to check on her, but no matter how long they waited, or how softly they called her name, she never answered.

Then, just as suddenly as she had vanished from the village, she returned to it.

On the next market day, with merchants calling from their stalls and children weaving between crowded streets, the maiden simply walked into the village square as though nothing at all had happened.

At first, nobody recognised her.

Her features had hardly changed, and yet she seemed almost impossibly beautiful. Her once tangled hair now fell in soft, dark waves, woven back with delicate wildflowers that never seemed to wilt. She wore a finely made dress beneath a handsome travelling cloak, both of which looked far beyond anything she could ever have afforded, yet somehow suited her so perfectly that nobody questioned it for long.

There was something else, too.

People found themselves smiling as she passed, lingering in conversation longer than they had intended, laughing more easily than they usually would. She always seemed to know exactly the right thing to say, whether comforting a grieving widow, calming an anxious child, or settling some petty disagreement before it could become an argument, and to stand beside her, even for only a few moments, was simply... joyful.

The villagers were confused, of course, and questions still lingered in the backs of their minds, but before long they found themselves simply happy for her, and, little by little, the strange events surrounding her return became something people spoke of less and less.

The months that followed were unusually fortunate.

The little garden beside her cottage flourished beyond anything the village had ever seen, producing vegetables larger than any before them, flowers brighter than seemed possible, and fruit so plentiful that she often gave much of it away to neighbours who had fallen on hard times. She never seemed to want for anything, though nobody could explain how she had come by the beautiful clothes she now wore, nor where the quiet prosperity that surrounded her had come from.

In time, many young men sought her hand, though it was a handsome young blacksmith, hardworking, gentle, and well respected throughout the village, who eventually won her heart. Before long they were married, and together they raised three healthy children, living what anyone looking in from the outside would have called a long, peaceful and happy life.

Only now and then, when the wind caught her cloak as she worked amongst her flowers, or she bent to gather herbs from the garden, would those nearby hear the gentle rattle of the little chain still hanging at her waist, or catch the briefest glimpse of pale white before it disappeared once more beneath the folds of cloth.

Nobody ever asked to see it.

Nobody ever asked where it had come from.

Perhaps they feared the answer.

Or perhaps they loved her too much to care.

When she eventually passed away peacefully in old age, her husband was already an old man himself, long retired from the forge where he had spent almost his entire life. In the months that followed he quietly returned to his workshop one final time and, with hands that now trembled from age, carefully studied every little bone of the strange chain his wife had worn for almost the whole of her life before painstakingly forging three chains from steel in their likeness, one for each of their children.

What became of the original bones has never been agreed upon.

Some stories claim the old blacksmith buried them beside his wife, believing they belonged with her and nowhere else.

Others insist he sealed them forever within the steel itself, so that a small part of the original chain would live on in every generation that followed.

The blacksmith never revealed the truth.

The three children treasured their chains throughout their lives, and before long other smiths were asked to forge similar ones for those wishing to honour the old story. As the generations passed, the names of the maiden, the blacksmith and even the village itself were slowly forgotten, but the tradition quietly endured.

To this day, little chains of forged steel, shaped in memory of those forgotten bones, are given as gifts between loved ones, carried by travellers setting out on long journeys, and worn by those beginning a new chapter in their lives, in the hope that perhaps, just perhaps, a little of that old story still lingers within them.

And it is still said, all these centuries later, that those with a stubborn, determined heart find the Gloamweald just a little kinder.`,
  loreAccent: "#b9af9c",
  loreGlow: "rgba(185, 175, 156, 0.34)",
};

const LAUNCH_PRODUCT_DEFINITIONS = [
  {
    id: "half-persian-bracelet-light",
    name: "Half-Persian Bracelet - Light",
    type: "bracelets",
    lengthPrices: { 16: 67, 17: 69, 18: 71, 19: 74, 20: 76, 21: 78, 22: 80 },
    defaultLengthCm: 19,
    weave: "Half-Persian 4-in-1",
    weaveFamily: "Persian",
    productFamily: "half-persian-bracelet",
    profile: "light",
    aesthetics: ["minimal", "industrial"],
    description:
      "A slender Half-Persian weave chainmail bracelet with a tightly interlocking yet flexible structure. Fine steelwork and a low-profile silhouette make this an understated piece for everyday wear, worn alone or layered with other jewellery.",
    archivedSourceId: "half-persian-bracelet-light-build",
    images: [
      {
        src: "assets/images/catalogue/hp4-1_light_bracelet_1.jpg",
        alt: "Light Half-Persian bracelet laid in a circle with its carabiner fastened",
      },
      halfPersianBraceletComparisonPhoto,
    ],
    alternativeClasps: { "ring-clasp": { dimensions: "12 mm", priceDelta: 2.75 } },
    specifications: {
      finishedWidthMm: 6,
      finishedThicknessMm: 3,
      approximateDimensions: true,
      referenceRing: { internalDiameterMm: 5, wireDiameterMm: 1 },
    },
  },
  {
    id: "half-persian-bracelet-standard",
    name: "Half-Persian Bracelet - Standard",
    type: "bracelets",
    lengthPrices: { 16: 54, 17: 55, 18: 56, 19: 58, 20: 59, 21: 61, 22: 62 },
    defaultLengthCm: 19,
    weave: "Half-Persian 4-in-1",
    weaveFamily: "Persian",
    productFamily: "half-persian-bracelet",
    profile: "standard",
    aesthetics: ["industrial"],
    description:
      "Interlocking steel rings form a continuous flowing pattern with a pronounced ridged surface. A substantial everyday bracelet, balancing the mechanical character of Half-Persian chainmail with a clean, wearable silhouette.",
    archivedSourceId: "half-persian-bracelet",
    images: [
      {
        src: "assets/images/catalogue/hp4-1_standard_bracelet_1.jpg",
        alt: "Standard Half-Persian bracelet laid in a circle with its carabiner fastened",
      },
      halfPersianBraceletComparisonPhoto,
    ],
    specifications: {
      finishedWidthMm: 8,
      finishedThicknessMm: 4,
      referenceRing: { internalDiameterMm: 7.5, wireDiameterMm: 1.5 },
    },
  },
  {
    id: "half-persian-bracelet-heavy",
    name: "Half-Persian Bracelet - Heavy",
    type: "bracelets",
    lengthPrices: { 16: 57, 17: 59, 18: 60, 19: 62, 20: 64, 21: 65, 22: 67 },
    defaultLengthCm: 19,
    weave: "Half-Persian 4-in-1",
    weaveFamily: "Persian",
    productFamily: "half-persian-bracelet",
    profile: "heavy",
    aesthetics: ["industrial", "armoured"],
    description:
      "Heavy-gauge steel woven into a broad, deeply textured Half-Persian chain. Its pronounced ridges, substantial links, and imposing silhouette give this bracelet a distinctly industrial character.",
    archivedSourceId: "half-persian-bracelet-heavy-build",
    images: [
      {
        src: "assets/images/catalogue/hp4-1_heavy_bracelet_1.jpg",
        alt: "Heavy Half-Persian bracelet laid in a circle with its carabiner fastened",
      },
      {
        src: "assets/images/catalogue/hp4-1_heavy_bracelet_carabiner.jpg",
        alt: "Heavy Half-Persian bracelet with the carabiner in the foreground",
      },
      halfPersianHeavyBayonetPhoto,
      {
        src: "assets/images/catalogue/hp4-1_heavy_bracelet_bayonet2.jpg",
        alt: "Heavy Half-Persian bracelet with the two parts of its bayonet clasp separated",
      },
      halfPersianBraceletComparisonPhoto,
    ],
    alternativeClasps: { bayonet: { priceDelta: 4, image: halfPersianHeavyBayonetPhoto.src } },
    specifications: {
      finishedWidthMm: 11,
      finishedThicknessMm: 6,
      approximateDimensions: true,
      referenceRing: { internalDiameterMm: 10, wireDiameterMm: 2 },
    },
  },
  {
    id: "half-persian-necklace-light",
    name: "Half-Persian Necklace - Light",
    type: "necklaces",
    lengthPrices: { 41: 123, 46: 134, 51: 145, 56: 156 },
    defaultLengthCm: 51,
    weave: "Half-Persian 4-in-1",
    weaveFamily: "Persian",
    productFamily: "half-persian-necklace",
    profile: "light",
    aesthetics: ["minimal", "industrial"],
    description:
      "A fine Half-Persian chainmail necklace with a continuous, directional pattern. Its slender profile provides subtle texture and structure, making it suitable for everyday wear and ideal for layering with other chains and pendants.",
    archivedSourceId: "half-persian-necklace-light-build",
    images: [
      {
        src: "assets/images/catalogue/hp4-1_light_necklace_1.jpg",
        alt: "Light Half-Persian necklace draped over a black display bust",
      },
      halfPersianLightNecklaceRingClaspPhoto,
      halfPersianNecklaceComparisonPhoto,
    ],
    alternativeClasps: {
      "ring-clasp": { dimensions: "12 mm", priceDelta: 2.75, image: halfPersianLightNecklaceRingClaspPhoto.src },
    },
    specifications: {
      finishedWidthMm: 5,
      finishedThicknessMm: 3,
      approximateDimensions: true,
      referenceRing: { internalDiameterMm: 5, wireDiameterMm: 1 },
    },
  },
  {
    id: "half-persian-necklace-standard",
    name: "Half-Persian Necklace - Standard",
    type: "necklaces",
    lengthPrices: { 41: 88, 46: 94, 51: 101, 56: 108 },
    defaultLengthCm: 51,
    weave: "Half-Persian 4-in-1",
    weaveFamily: "Persian",
    productFamily: "half-persian-necklace",
    profile: "standard",
    aesthetics: ["industrial"],
    description:
      "A textured steel necklace built from interlocking Half-Persian links. Its distinctive ridged construction creates a continuous, mechanical pattern with enough visual weight to stand alone, and enough simplicity to compliment layered necklaces.",
    archivedSourceId: "small-half-persian-necklace",
    images: [
      {
        src: "assets/images/catalogue/hp4-1_standard_necklace_1.jpg",
        alt: "Standard Half-Persian necklace draped over a black display bust",
      },
      halfPersianNecklaceComparisonPhoto,
    ],
    specifications: {
      finishedWidthMm: 6,
      finishedThicknessMm: 3.5,
      referenceRing: { internalDiameterMm: 7.5, wireDiameterMm: 1.5 },
    },
  },
  {
    id: "half-persian-necklace-heavy",
    name: "Half-Persian Necklace - Heavy",
    type: "necklaces",
    lengthPrices: { 41: 97, 46: 105, 51: 112, 56: 120 },
    defaultLengthCm: 51,
    weave: "Half-Persian 4-in-1",
    weaveFamily: "Persian",
    productFamily: "half-persian-necklace",
    profile: "heavy",
    aesthetics: ["industrial", "armoured"],
    description:
      "Heavy-gauge steel rings interlock into a continuous Half-Persian chain, forming a pronounced, ridged surface. Substantial proportions and dense steelwork give this necklace a bold, industrial silhouette with a distinctly armoured character.",
    images: [
      {
        src: "assets/images/catalogue/hp4-1_heavy_necklace_1.jpg",
        alt: "Heavy Half-Persian necklace draped over a black display bust",
      },
      {
        src: "assets/images/catalogue/hp4-1_heavy_necklace_2.jpg",
        alt: "Heavy Half-Persian necklace on a display bust with the carabiner visible",
      },
      halfPersianNecklaceComparisonPhoto,
    ],
    alternativeClasps: { bayonet: { priceDelta: 4 } },
  },
  {
    id: "half-persian-wallet-chain",
    name: "Half-Persian Wallet Chain",
    type: "wallet-chains",
    lengthPrices: { 45: 88, 55: 101, 65: 114, 75: 127 },
    defaultLengthCm: 55,
    weave: "Half-Persian 4-in-1",
    weaveFamily: "Persian",
    productFamily: "half-persian-wallet-chain",
    profile: "heavy",
    aesthetics: ["industrial", "armoured"],
    description:
      "A substantial Half-Persian wallet chain constructed from interlocking steel rings and finished with oversized hardware. Its directional structure creates a pronounced industrial texture, with an optional sword pendant adding a distinctive medieval detail.",
    archivedSourceId: "half-persian-wallet-chain-pendant",
    pendantId: "sword",
    pendantAesthetics: { sword: ["folkloric"] },
    specifications: {
      finishedWidthMm: 15,
      finishedThicknessMm: 8,
    },
    images: [
      {
        src: "assets/images/catalogue/hp4-1_heavy_walletchain_1.jpg",
        alt: "Half-Persian wallet chain with two carabiners and a sword pendant",
      },
      {
        src: "assets/images/catalogue/hp4-1_heavy_walletchain_2.jpg",
        alt: "Close-up of the sword pendant and carabiner on the Half-Persian wallet chain",
      },
    ],
  },
  {
    id: "full-flat-persian-bracelet",
    name: "Full Flat Persian Bracelet",
    type: "bracelets",
    lengthPrices: { 16: 71, 17: 74, 18: 77, 19: 80, 20: 82, 21: 85, 22: 88 },
    defaultLengthCm: 19,
    weave: "Full Flat Persian 5-in-1",
    weaveFamily: "Persian",
    productFamily: "full-flat-persian-bracelet",
    profile: "heavy",
    aesthetics: ["industrial", "armoured"],
    description:
      "A broad, flattened weave of densely interlocking steel rings. Full Flat Persian creates a layered, armour-like surface with pronounced texture and substantial presence.",
    images: [
      {
        src: "assets/images/catalogue/ffp5-1_heavy_bracelet_1.jpg",
        alt: "Full Flat Persian bracelet laid in a circle with its carabiner fastened",
      },
      {
        src: "assets/images/catalogue/ffp5-1_heavy_bracelet_carabiner.jpg",
        alt: "Full Flat Persian bracelet with the carabiner in the foreground",
      },
      fullFlatPersianBayonetPhoto,
      {
        src: "assets/images/catalogue/ffp5-1_heavy_bracelet_bayonet2.jpg",
        alt: "Full Flat Persian bracelet shown with the two parts of a bayonet clasp separated",
      },
    ],
    alternativeClasps: { bayonet: { priceDelta: 4, image: fullFlatPersianBayonetPhoto.src } },
  },
  {
    id: "full-flat-persian-wallet-chain",
    name: "Full Flat Persian Wallet Chain",
    type: "wallet-chains",
    lengthPrices: { 45: 137, 55: 164, 65: 191, 75: 218 },
    defaultLengthCm: 55,
    weave: "Full Flat Persian 5-in-1",
    weaveFamily: "Persian",
    productFamily: "full-flat-persian-wallet-chain",
    profile: "heavy",
    aesthetics: ["industrial", "armoured"],
    description:
      "A heavy steel wallet chain woven in Full Flat Persian, creating a broad, layered structure reminiscent of interlocking armour. Finished with durable, marine-grade hardware and featuring an optional raven skull pendant.",
    images: [
      {
        src: "assets/images/catalogue/ffp5-1_heavy_walletchain_1.jpg",
        alt: "Full Flat Persian wallet chain with a carabiner at each end and a raven skull pendant",
      },
      {
        src: "assets/images/catalogue/ffp5-1_heavy_walletchain_2.jpg",
        alt: "Close-up of the raven skull pendant and carabiner on the Full Flat Persian wallet chain",
      },
    ],
    pendantId: "raven-skull",
    pendantAesthetics: { "raven-skull": ["folkloric"] },
  },
  {
    id: "functional-wallet-chain-product",
    name: "Functional Wallet Chain Product",
    type: "wallet-chains",
    lengthPrices: { 45: 1, 55: 2, 65: 3, 75: 4 },
    defaultLengthCm: 55,
    weave: "Byzantine and double links",
    productFamily: "functional-wallet-chain",
    profile: "heavy",
    aesthetics: ["industrial"],
    description:
      "Thick Byzantine sections join weighty double links in a repeating, bone-like pattern. Its thick, articulated structure brings the imagery of a chain of bones to a substantial everyday piece.",
    ...bonelinkLore,
    pendantId: "raven",
    pendantAesthetics: { raven: ["folkloric"] },
    specifications: { finishedWidthMm: 12, finishedThicknessMm: 12 },
    includedClaspId: "medium-carabiner",
    alternativeClasps: {
      "swivel-hook": { name: "Swivel hook clasp and carabiner", priceDelta: 1 },
    },
    customisation: {
      hardwareNote: "The swivel hook replaces one carabiner. The finished length includes both attachments.",
    },
  },
  {
    id: "jens-pind-bracelet-light",
    name: "Jens Pind Bracelet - Light",
    type: "bracelets",
    lengthPrices: { 16: 108, 17: 112, 18: 117, 19: 122, 20: 127, 21: 132, 22: 137 },
    defaultLengthCm: 19,
    weave: "Jens Pind Linkage (JPL)",
    weaveFamily: "Spiral",
    productFamily: "jens-pind-bracelet",
    profile: "light",
    aesthetics: ["minimal"],
    description:
      "Fine steel rings interlock into a continuous spiral, creating a slender chain with subtle, repeating detail. A restrained and versatile bracelet with a compact silhouette.",
    archivedSourceId: "jpl-bracelet-light-build",
    images: [
      {
        src: "assets/images/catalogue/jpl_light_bracelet_1.jpg",
        alt: "Light Jens Pind bracelet laid in a circle with its carabiner fastened",
      },
      jensPindLightBraceletTogglePhoto,
      jensPindBraceletComparisonPhoto,
    ],
    alternativeClasps: {
      toggle: { name: "Toggle (Straight bar)", priceDelta: 1, image: jensPindLightBraceletTogglePhoto.src },
      "ring-clasp": { dimensions: "12 mm", priceDelta: 3 },
    },
    specifications: {
      finishedWidthMm: 4,
      finishedThicknessMm: 4,
      approximateDimensions: true,
    },
  },
  {
    id: "jens-pind-bracelet-standard",
    name: "Jens Pind Bracelet - Standard",
    type: "bracelets",
    lengthPrices: { 16: 73, 17: 76, 18: 78, 19: 81, 20: 84, 21: 86, 22: 89 },
    defaultLengthCm: 19,
    weave: "Jens Pind Linkage (JPL)",
    weaveFamily: "Spiral",
    productFamily: "jens-pind-bracelet",
    profile: "standard",
    aesthetics: ["minimal", "industrial"],
    description:
      "A continuous spiral of closely interlocking steel rings. The compact, three-dimensional structure of Jens Pind Linkage creates a distinctive repeating texture while maintaining a clean, balanced profile.",
    archivedSourceId: "jpl-bracelet-mid-build",
    images: [
      {
        src: "assets/images/catalogue/jpl_standard_bracelet_1.jpg",
        alt: "Standard Jens Pind bracelet laid in a circle with its carabiner fastened",
      },
      jensPindBraceletComparisonPhoto,
    ],
    specifications: {
      finishedWidthMm: 5,
      finishedThicknessMm: 5,
      approximateDimensions: true,
      referenceRing: { internalDiameterMm: 4.2, wireDiameterMm: 1.4 },
    },
  },
  {
    id: "jens-pind-bracelet-heavy",
    name: "Jens Pind Bracelet - Heavy",
    type: "bracelets",
    lengthPrices: { 16: 74, 17: 77, 18: 80, 19: 82, 20: 85, 21: 88, 22: 90 },
    defaultLengthCm: 19,
    weave: "Jens Pind Linkage (JPL)",
    weaveFamily: "Spiral",
    productFamily: "jens-pind-bracelet",
    profile: "heavy",
    aesthetics: ["industrial"],
    description:
      "A substantial steel bracelet formed from thick rings interlocked into a continuous spiral. Its rounded, densely packed structure gives the piece a pronounced mechanical character and considerable visual weight.",
    archivedSourceId: "jpl-bracelet-heavy-build",
    images: [
      {
        src: "assets/images/catalogue/jpl_heavy_bracelet_1.jpg",
        alt: "Heavy Jens Pind bracelet laid in a circle with its carabiner fastened",
      },
      jensPindBraceletComparisonPhoto,
    ],
    specifications: {
      finishedWidthMm: 7,
      finishedThicknessMm: 7,
      approximateDimensions: true,
    },
  },
  {
    id: "jens-pind-necklace-standard",
    name: "Jens Pind Necklace - Standard",
    type: "necklaces",
    lengthPrices: { 41: 139, 46: 153, 51: 166, 56: 179 },
    defaultLengthCm: 51,
    weave: "Jens Pind Linkage (JPL)",
    weaveFamily: "Spiral",
    productFamily: "jens-pind-necklace",
    profile: "standard",
    aesthetics: ["minimal", "industrial"],
    description:
      "Closely interlocking steel rings form a continuous, three-dimensional spiral. The compact construction and repeating texture give this necklace a clean, structured appearance suitable for wearing alone or alongside other pieces.",
    archivedSourceId: "jpl-necklace-mid-build",
    images: [
      {
        src: "assets/images/catalogue/jpl_standard_necklace_1.jpg",
        alt: "Standard Jens Pind necklace draped over a black display bust",
      },
      {
        src: "assets/images/catalogue/jpl_standard_necklace_2.jpg",
        alt: "Standard Jens Pind necklace on a display bust with the carabiner visible",
      },
      jensPindNecklaceComparisonPhoto,
    ],
    specifications: {
      finishedWidthMm: 5,
      finishedThicknessMm: 5,
      approximateDimensions: true,
      referenceRing: { internalDiameterMm: 4.2, wireDiameterMm: 1.4 },
    },
  },
  {
    id: "jens-pind-necklace-heavy",
    name: "Jens Pind Necklace - Heavy",
    type: "necklaces",
    lengthPrices: { 41: 140, 46: 153, 51: 167, 56: 180 },
    defaultLengthCm: 51,
    weave: "Jens Pind Linkage (JPL)",
    weaveFamily: "Spiral",
    productFamily: "jens-pind-necklace",
    profile: "heavy",
    aesthetics: ["industrial"],
    description:
      "Heavy-gauge steel rings woven into a dense, continuous spiral. The rounded construction and substantial proportions create a bold statement chain with a distinctly mechanical appearance.",
    images: [
      {
        src: "assets/images/catalogue/jpl_heavy_necklace_1.jpg",
        alt: "Heavy Jens Pind necklace draped over a black display bust",
      },
      {
        src: "assets/images/catalogue/jpl_heavy_necklace_2.jpg",
        alt: "Closer view of the Heavy Jens Pind necklace on a black display bust",
      },
      jensPindNecklaceComparisonPhoto,
    ],
    archivedSourceId: "jpl-necklace-heavy-build",
    specifications: {
      finishedWidthMm: 7,
      finishedThicknessMm: 7,
      approximateDimensions: true,
    },
  },
  {
    id: "celtic-visions-bracelet-standard",
    name: "Celtic Visions Bracelet",
    type: "bracelets",
    lengthPrices: { 16: 88, 17: 93, 18: 97, 19: 101, 20: 106, 21: 106, 22: 110 },
    defaultLengthCm: 19,
    weave: "Celtic Visions",
    weaveFamily: "Celtic",
    productFamily: "celtic-visions-bracelet",
    profile: "standard",
    aesthetics: ["armoured", "folkloric"],
    description:
      "Repeating units of interlocking steel rings form an intricate, geometric chain. The open spaces and layered circular forms of Celtic Visions give this bracelet an ornamental character reminiscent of old metalwork.",
    images: [
      {
        src: "assets/images/catalogue/cv_standard_bracelet_1.jpg",
        alt: "Celtic Visions bracelet laid in a circle with its carabiner fastened",
      },
      celticVisionsTogglePhoto,
    ],
    alternativeClasps: { toggle: { name: "Toggle (Flared bar)", priceDelta: 1, image: celticVisionsTogglePhoto.src } },
  },
  {
    id: "barbed-celtic-visions-bracelet",
    name: "Barbed Celtic Visions Bracelet",
    type: "bracelets",
    lengthPrices: { 16: 76, 17: 81, 18: 86, 19: 86, 20: 91, 21: 96, 22: 96 },
    defaultLengthCm: 19,
    weave: "Modified Celtic Visions - Barbed",
    weaveFamily: "Celtic",
    productFamily: "barbed-celtic-visions-bracelet",
    profile: "heavy",
    aesthetics: ["barbed", "industrial", "armoured"],
    description:
      "Heavy steel chainmail wristband with a shadow of barbed-wire structure. Repeating, angular forms interrupt the chain's geometric pattern, creating a bold and aggressive silhouette. Dense, tactile, and made to be worn hard.",
    archivedSourceId: "barbed-wire-bracelet-heavy-build",
    images: [
      {
        src: "assets/images/catalogue/b-cv_heavy_bracelet_1.jpg",
        alt: "Barbed Celtic Visions bracelet laid in a circle with its carabiner fastened",
      },
      {
        src: "assets/images/catalogue/b-cv_heavy_bracelet_2.jpg",
        alt: "Close-up of the repeating angular links of the Barbed Celtic Visions bracelet",
      },
      barbedCelticVisionsTogglePhoto,
    ],
    alternativeClasps: { toggle: { name: "Toggle (Flared bar)", priceDelta: 1, image: barbedCelticVisionsTogglePhoto.src } },
    specifications: {
      finishedWidthMm: 20,
      finishedThicknessMm: 9,
      approximateDimensions: true,
    },
  },
  {
    id: "dense-european-maille-bracelet-standard",
    name: "Dense European Maille Bracelet - Standard",
    type: "bracelets",
    lengthPrices: { 16: 100, 17: 104, 18: 108, 19: 113, 20: 117, 21: 121, 22: 126 },
    defaultLengthCm: 19,
    weave: "European 4-in-1 - Dense",
    weaveFamily: "European",
    productFamily: "dense-european-maille-bracelet",
    profile: "standard",
    aesthetics: ["armoured", "industrial"],
    description:
      "A narrow band of densely interlocking European chainmail. Its compact construction draws on traditional maille armour, creating a layered steel surface with a close, repeating texture.",
    images: [
      {
        src: "assets/images/catalogue/eu4-1_standard_bracelet_1.jpg",
        alt: "Standard Dense European Maille bracelet with its carabiner fastened",
      },
      denseEuropeanMailleComparisonPhoto,
    ],
    specifications: {
      referenceRing: { internalDiameterMm: 4.2, wireDiameterMm: 1.4 },
    },
  },
  {
    id: "dense-european-maille-bracelet-heavy",
    name: "Dense European Maille Bracelet - Heavy",
    type: "bracelets",
    lengthPrices: { 16: 83, 17: 86, 18: 89, 19: 92, 20: 96, 21: 99, 22: 102 },
    defaultLengthCm: 19,
    weave: "European 4-in-1 - Dense",
    weaveFamily: "European",
    productFamily: "dense-european-maille-bracelet",
    profile: "heavy",
    aesthetics: ["armoured", "industrial"],
    description:
      "Substantial steel rings woven into a dense band of European maille. Overlapping links create a heavily textured, armour-inspired surface with a bold and imposing silhouette.",
    images: [
      {
        src: "assets/images/catalogue/eu4-1_heavy_bracelet_1.jpg",
        alt: "Heavy Dense European Maille bracelet with its carabiner fastened",
      },
      denseEuropeanMailleComparisonPhoto,
    ],
  },
  {
    id: "persian-dragonback-bracelet-micromaille",
    name: "Persian Dragonback Bracelet - Micromaille",
    type: "bracelets",
    lengthPrices: { 16: 245, 17: 258, 18: 272, 19: 285, 20: 298, 21: 311, 22: 325 },
    defaultLengthCm: 19,
    weave: "Persian Dragonback",
    weaveFamily: "Persian",
    productFamily: "persian-dragonback-bracelet",
    profile: "micromaille",
    aesthetics: ["armoured", "dark-romantic"],
    description:
      "Intricate Persian chainmail woven on a miniature scale. Tiny interlocking steel rings form a finely articulated, ridged structure reminiscent of overlapping scales, bringing the complexity of heavier maille into a delicate silhouette.",
    images: [
      {
        src: "assets/images/catalogue/dragonback_micro_bracelet_1.jpg",
        alt: "Persian Dragonback micromaille bracelet laid in a circle",
      },
      {
        src: "assets/images/catalogue/dragonback_micro_bracelet_2.jpg",
        alt: "Persian Dragonback micromaille bracelet held in a hand for scale",
      },
      {
        src: "assets/images/catalogue/dragonback_micro_bracelet_3.jpg",
        alt: "Persian Dragonback micromaille bracelet angled to show its fine weave",
      },
      {
        src: "assets/images/catalogue/dragonback_micro_bracelet_carabiner.jpg",
        alt: "Persian Dragonback micromaille bracelet with the carabiner in the foreground",
      },
      dragonbackTogglePhoto,
      {
        src: "assets/images/catalogue/dragonback_micro_bracelet_toggle2.jpg",
        alt: "Persian Dragonback micromaille bracelet with its straight-bar toggle fastened",
      },
    ],
    alternativeClasps: { toggle: { name: "Toggle (Straight bar)", priceDelta: 1, image: dragonbackTogglePhoto.src } },
    specifications: {
      referenceRing: { internalDiameterMm: 3.6, wireDiameterMm: 0.7 },
    },
  },
  {
    id: "agsg-bracelet-standard",
    name: "Alternating Great Southern Gathering Bracelet",
    type: "bracelets",
    lengthPrices: { 16: 86, 17: 89, 18: 93, 19: 96, 20: 100, 21: 104, 22: 107 },
    defaultLengthCm: 19,
    weave: "Alternating Great Southern Gathering (AGSG)",
    weaveFamily: "Persian",
    productFamily: "agsg-bracelet",
    profile: "standard",
    aesthetics: ["industrial", "armoured"],
    description:
      "Interlocking steel rings alternate in direction to form a symmetrical, intricately layered chain. The repeating structure creates a distinctly sculptural surface, balancing the mechanical character of Persian chainmail with an ornamental, armour-inspired appearance.",
    images: [
      {
        src: "assets/images/catalogue/agsg_standard_bracelet_1.jpg",
        alt: "Alternating Great Southern Gathering bracelet with its carabiner fastened",
      },
    ],
    specifications: {
      construction: "Ring internal diameter 6.1 mm · Wire diameter 1.2 mm · Ring outer diameter 8.5 mm",
    },
  },
];

// Historical records are retained in their original form for lore, assets and old links.
const HISTORICAL_PRODUCTS = Object.freeze([
  {
    id: "dark-elf-bracelet",
    slug: "dark-elf-bracelet",
    name: "Elf Weave Bracelet",
    type: "bracelets",
    components: [],
    collection: null,
    price: {
      amount: 1,
      currency: CATALOG_CURRENCY,
    },
    description:
      "A spinal Elf weave creates a flexible bracelet with a raised central ridge and intricate texture. Dark and distinctive, it resembles something shaped around an ancient spine. It fastens with a substantial ring clasp that can be worn as a centrepiece or turned discreetly beneath the wrist.",
    material: "Stainless steel",
    clasp: "Ring clasp",
    dimensions: "Custom length x 13mm x 9mm",
    status: "Available - Made to order",
    orderable: false,
    visual: "classic",
    customisation: {
      length: {
        enabled: true,
        required: true,
        label: "Finished bracelet length",
        mode: "standard",
        options: STANDARD_BRACELET_LENGTHS,
        toleranceNote: BRACELET_LENGTH_TOLERANCE_NOTE,
      },
      clasp: {
        enabled: true,
        required: false,
        includedOptionId: "ring-clasp",
        allowedOptionIds: ["ring-clasp", "lobster", "small-carabiner", "medium-carabiner", "large-carabiner"],
      },
      extender: {
        enabled: true,
        options: STANDARD_EXTENDER_OPTIONS,
      },
    },
    images: [
      { src: "assets/images/elf-weave-bracelet-1.webp", alt: "Elf Weave Bracelet in stainless steel on a dark surface" },
      { src: "assets/images/elf-weave-bracelet-2.webp", alt: "Elf Weave Bracelet ring-clasp detail on a dark surface" },
      { src: "assets/images/elf-weave-bracelet-3.webp", alt: "Close view of the Elf Weave Bracelet pattern" },
      { src: "assets/images/elf-weave-bracelet-4.webp", alt: "Close view of the Elf Weave Bracelet ring clasp" },
      { src: "assets/images/elf-weave-bracelet-model-1.webp", alt: "Elf Weave Bracelet worn around a tattooed wrist" },
      { src: "assets/images/elf-weave-bracelet-model-2.webp", alt: "Elf Weave Bracelet worn on a tattooed wrist" },
    ],
  },

  {
    id: "half-persian-bracelet",
    slug: "half-persian-bracelet",
    name: "Half-Persian Bracelet - Mid-build",
    type: "bracelets",
    components: [],
    collection: null,
    price: {
      amount: 1,
      currency: CATALOG_CURRENCY,
    },
    description:
      "The classic Half-Persian weave creates a timeless, flexible bracelet that drapes comfortably around the wrist. Its flowing pattern catches the light with every movement, balancing simplicity with quiet strength. ",
    material: "Stainless steel",
    clasp: "Lobster clasp",
    dimensions: "Custom length x 8mm x 4mm",
    status: "Available - Made to order",
    orderable: false,
    visual: "classic",
    customisation: {
      length: {
        enabled: true,
        required: true,
        label: "Finished bracelet length",
        mode: "standard",
        options: STANDARD_BRACELET_LENGTHS,
        toleranceNote: BRACELET_LENGTH_TOLERANCE_NOTE,
      },
      clasp: {
        enabled: true,
        required: false,
        includedOptionId: "lobster",
        allowedOptionIds: ["lobster", "toggle", "small-carabiner", "medium-carabiner"],
      },
      extender: {
        enabled: true,
        options: STANDARD_EXTENDER_OPTIONS,
      },
    },
    images: [
      { src: "assets/images/half-persian-bracelet-mid-build-1.webp", alt: "Half-Persian Bracelet - Mid-build clasp detail on a dark surface" },
      { src: "assets/images/half-persian-bracelet-mid-build-2.webp", alt: "Half-Persian Bracelet - Mid-build in stainless steel on a dark surface" },
    ],
  },
  {
    id: "leoma-amulet",
    slug: "leoma-amulet",
    name: "Lēoma Amulet",
    type: "bracelets",
    components: ["gemstone"],
    collection: null,
    price: {
      amount: 1,
      currency: CATALOG_CURRENCY,
    },
    description:
      "A tightly woven Jens Pind Linkage (JPL) chain creates a firm, structured band with a dense, cord-like feel. At its centre, a sphere of misty grey labradorite reveals flashes of blue and green at it turns through the light.",
    lore:
      "Lēoma: an old word, once referring to radiance, or light. In a nearby village, folk gave this name to the wandering lights sometimes seen between the thick trees of the Gloamweald, dancing just beyond the path, vanishing whenever pursued. The healers and elders, those of the old ways, possessed a certain skill that enabled them to occasionally gently coax a lēoma into certain stones, where it would remain safe and hidden. Only at the right angle does the captive light reveal itself, and when worn close to the skin, it is said to ward away the unnerving shadows that seem to watch from between the trees.",
    loreAccent: "#6f8fa5",
    loreGlow: "rgba(111, 143, 165, 0.4)",
    material: "Stainless steel · labradorite",
    clasp: "Lobster clasp",
    dimensions: "Custom length x 5mm x 5mm",
    status: "Available - Made to order",
    orderable: false,
    visual: "classic",
    customisation: {
      length: {
        enabled: true,
        required: true,
        label: "Finished bracelet length",
        mode: "standard",
        options: STANDARD_BRACELET_LENGTHS,
        toleranceNote: BRACELET_LENGTH_TOLERANCE_NOTE,
      },
      clasp: {
        enabled: true,
        required: false,
        includedOptionId: "lobster",
        allowedOptionIds: ["lobster", "small-carabiner", "medium-carabiner"],
      },
      extender: {
        enabled: true,
        options: STANDARD_EXTENDER_OPTIONS,
      },
    },
    images: [],
  },
  {
    id: "vertebrae-bracelet",
    slug: "vertebrae-bracelet",
    name: "Snake Vertebrae Bracelet",
    type: "bracelets",
    components: ["gemstone", "bone"],
    collection: null,
    price: {
      amount: 1,
      currency: CATALOG_CURRENCY,
    },
    description:
      "Delicate chain with snake vertebrae and garnet.",
    material: "Stainless steel",
    clasp: "Lobster clasp",
    dimensions: "Custom length x 12mm x 3.5mm",
    status: "Available - Made to order",
    orderable: false,
    visual: "classic",
    customisation: {
      length: {
        enabled: true,
        required: true,
        label: "Finished bracelet length",
        mode: "standard",
        options: STANDARD_BRACELET_LENGTHS,
        toleranceNote: BRACELET_LENGTH_TOLERANCE_NOTE,
      },
      clasp: {
        enabled: true,
        required: false,
        includedOptionId: "lobster",
        allowedOptionIds: ["lobster", "toggle", "small-carabiner", "medium-carabiner"],
      },
      extender: {
        enabled: true,
        options: STANDARD_EXTENDER_OPTIONS,
      },
    },
    images: [],
  },

  {
    id: "celtic-visions-bracelet",
    slug: "celtic-visions-bracelet",
    name: "Barbed Wire Bracelet - Mid-build",
    type: "bracelets",
    components: [],
    collection: null,
    price: {
      amount: 1,
      currency: CATALOG_CURRENCY,
    },
    description:
      "This intricate Celtic-inspired weave has an elegant balance of strength and detail. If you look closely, it may seem to be looking back at you, watching over you with quiet vigilance.",
    material: "Stainless steel",
    clasp: "Toggle bar",
    dimensions: "Custom length x 17mm x 8mm",
    status: "Available - Made to order",
    orderable: false,
    visual: "classic",
    customisation: {
      length: {
        enabled: true,
        required: true,
        label: "Finished bracelet length",
        mode: "standard",
        options: STANDARD_BRACELET_LENGTHS,
        toleranceNote: BRACELET_LENGTH_TOLERANCE_NOTE,
      },
      clasp: {
        enabled: true,
        required: false,
        includedOptionId: "toggle",
        allowedOptionIds: ["lobster", "toggle", "medium-carabiner"],
      },
      extender: {
        enabled: true,
        options: STANDARD_EXTENDER_OPTIONS,
      },
    },
    images: [],
  },

  {
    id: "european-4-in-1-cuff-6mm",
    slug: "european-4-in-1-cuff-6mm",
    name: "Chainmaille Cuff - Mid-build",
    type: "bracelets",
    components: [],
    collection: null,
    price: {
      amount: 1,
      currency: CATALOG_CURRENCY,
    },
    description:
      "A tightly woven sheet of European 4-in-1 maille with a dense, armour-inspired texture. Small rings create a refined pattern that recalls the close-linked mail once worn beneath cloaks and armour.",
    material: "Stainless steel",
    clasp: "Slide lock",
    dimensions: "Custom length x 24mm x 3.5mm",
    status: "Available - Made to order",
    orderable: false,
    visual: "classic",
    customisation: {
      length: {
        enabled: true,
        required: true,
        label: "Finished bracelet length",
        mode: "standard",
        options: STANDARD_BRACELET_LENGTHS,
        helperText:
          "This cuff is wider than a fine chain bracelet. Choose the finished length carefully and size up if you are between sizes.",
        toleranceNote: BRACELET_LENGTH_TOLERANCE_NOTE,
      },
      clasp: {
        enabled: true,
        required: false,
        includedOptionId: "slide-lock",
        allowedOptionIds: ["slide-lock"],
      },
      extender: {
        enabled: true,
        options: STANDARD_EXTENDER_OPTIONS,
      },
    },
    images: [],
  },
  {
    id: "small-half-persian-necklace",
    slug: "small-half-persian-necklace",
    name: "Half-Persian Necklace - Mid-build",
    type: "necklaces",
    components: [],
    collection: null,
    price: {
      amount: 1,
      currency: CATALOG_CURRENCY,
    },
    description:
      "A slim Half-Persian chain with an understated, close-wearing profile. Its narrow, flowing pattern drapes elegantly over collarbones or rippled fabric. Perfect for daily wear, this necklace pairs with any outfit, and is ideal for layering with other necklaces.",
    material: "Stainless steel",
    clasp: "Lobster clasp",
    dimensions: "470mm x 6mm x 3.5mm",
    status: "Available - Made to order",
    orderable: false,
    visual: "classic",
    customisation: {
      length: {
        enabled: true,
        required: true,
        label: "Finished necklace length",
        mode: "adjustment",
        inputType: "select",
        advertisedLengthCm: 47,
        options: necklaceAdjustmentOptions(47),
        helperText:
          "Choose the completed end-to-end necklace length, including the clasp.",
        toleranceNote: NECKLACE_LENGTH_ADJUSTMENT_NOTE,
      },
      clasp: {
        enabled: true,
        required: false,
        includedOptionId: "lobster",
        allowedOptionIds: ["lobster", "toggle", "small-carabiner"],
      },
      extender: {
        enabled: true,
        options: STANDARD_EXTENDER_OPTIONS,
      },
    },
    images: [],
  },

  {
    id: "full-persian-necklace",
    slug: "full-persian-necklace",
    name: "Full Persian Necklace",
    type: "necklaces",
    components: [],
    collection: null,
    price: {
      amount: 1,
      currency: CATALOG_CURRENCY,
    },
    description:
      "The classic Full Persian weave creates a dense, fluid chain with a substantial feel. Smooth and weighty, it settles naturally against the body.",
    material: "Stainless steel",
    clasp: "Lobster clasp",
    dimensions: "600mm x 8mm x 8mm",
    status: "Available - Made to order",
    orderable: false,
    visual: "classic",
    customisation: {
      length: {
        enabled: true,
        required: true,
        label: "Finished necklace length",
        mode: "adjustment",
        inputType: "select",
        advertisedLengthCm: 60,
        options: necklaceAdjustmentOptions(60),
        helperText:
          "Choose the completed end-to-end necklace length, including the clasp.",
        toleranceNote: NECKLACE_LENGTH_ADJUSTMENT_NOTE,
      },
      clasp: {
        enabled: true,
        required: false,
        includedOptionId: "lobster",
        allowedOptionIds: ["lobster", "toggle", "medium-carabiner"],
      },
      extender: {
        enabled: true,
        options: STANDARD_EXTENDER_OPTIONS,
      },
    },
    images: [],
  },

  {
    id: "bonelink-wallet-chain",
    slug: "bonelink-wallet-chain",
    name: "Bonelink Wallet Chain",
    type: "wallet-chains",
    components: [],
    collection: null,
    price: {
      amount: 1,
      currency: CATALOG_CURRENCY,
    },
    description:
      "Thick Byzantine sections join weighty double links in a repeating, bone-like pattern. Its thick, articulated structure brings the imagery of a chain of bones to a substantial everyday piece.",
    ...bonelinkLore,
    material: "Stainless steel",
    clasp: "Carabiner",
    dimensions: "638mm x 12mm x 12mm",
    status: "Available - In stock",
    orderable: false,
    visual: "classic",
    customisation: {
      length: {
        enabled: false,
      },
      pendant: {
        enabled: true,
        required: true,
        includedOptionId: "raven",
        allowedOptionIds: ["raven", "none"],
      },
      hardwareNote:
        "This in-stock piece is sold at the finished length shown. Contact Gloamweald if you need a different wallet-chain length.",
    },
    images: [
      { src: "assets/images/bonelink-wallet-chain-1.webp", alt: "Bonelink Wallet Chain in stainless steel on a dark surface" },
    ],
  },

  {
    id: "half-persian-wallet-chain-pendant",
    slug: "half-persian-wallet-chain-pendant",
    name: "Half-Persian Wallet Chain",
    type: "wallet-chains",
    components: [],
    collection: null,
    price: {
      amount: 1,
      currency: CATALOG_CURRENCY,
    },
    description:
      "A flowing Half-Persian wallet chain finished by default with a small sword pendant suspended from Byzantine links. The fine hanging detail moves freely beneath the heavier main chain, or can be removed for a cleaner chain-only configuration.",
    material: "Stainless steel",
    clasp: "Carabiner",
    dimensions: "620mm x 15mm x 8mm",
    status: "Available - Made to order",
    orderable: false,
    visual: "classic",
    customisation: {
      length: {
        enabled: true,
        required: true,
        label: "Finished wallet-chain length",
        mode: "standard",
        options: STANDARD_WALLET_CHAIN_LENGTHS,
        helperText:
          "Choose the complete end-to-end length, including attachment hardware.",
      },
      clasp: {
        enabled: true,
        required: false,
        includedOptionId: "medium-carabiner",
        allowedOptionIds: ["medium-carabiner", "large-carabiner"],
      },
      pendant: {
        enabled: true,
        required: true,
        includedOptionId: "sword",
        allowedOptionIds: ["sword", "none"],
      },
      extender: {
        enabled: false,
      },
    },
    images: [
      { src: "assets/images/half-persian-wallet-chain-1.webp", alt: "Half-Persian Wallet Chain in stainless steel on a dark surface" },
    ],
  },
    {
    id: "waymarker-necklace",
    slug: "waymarker-necklace",
    name: "Wayfinder Necklace",
    type: "necklaces",
    components: ["gemstone"],
    collection: null,
    price: {
      amount: null,
      label: "Coming soon",
      currency: CATALOG_CURRENCY,
    },
    description:
      "Byzantine weave interrupted by thick rings, creating a steady rhythm along the chain. Like weathered markers along an old forest path, each link leads to a tapered point - a map for forgotten places, featuring a larvikite gemstone to keep you to the path.",
    lore:
      "The oldest paths through the Gloamweald were never marked with signs. Travellers instead followed rings of iron hung from branches or hammered into trunks, each one pointing towards the next before the forest swallowed it from view.",
    loreAccent: "#8f9a8a",
    loreGlow: "rgba(143, 154, 138, 0.36)",
    material: "Stainless steel · larvikite",
    clasp: "Lobster clasp",
    dimensions: "Custom length x mm x mm",
    status: "Coming soon",
    orderable: false,
    visual: "classic",
    images: [],
  },
  
  {
    id: "briar-imp-earrings",
    slug: "briar-imp-earrings",
    name: "Briar Imp Earrings",
    type: "earrings",
    components: [],
    collection: null,
    price: {
      amount: null,
      label: "Coming soon",
      currency: CATALOG_CURRENCY,
    },
    description:
      "Compact knots of interlinked stainless steel are finished with polished, outward-facing spikes. The upper spikes form a horned silhouette, with loosely-linked rings allowing each peice to shift with movement and life.",
    lore:
      "Briar imps make their nests where the undergrowth grows too thick for larger creatures to follow. Their horns resemble thorns, their bodies curl into tight, spined knots, and they are easily mistaken for burrs caught among the branches. They are troublesome little things, but not entirely cruel. Leave one a bright scrap of metal and it may guard your path from biting insects and painful flora. Refuse payment, and you may find that every briar finds your sock, and that biting insects are far kinder than a spiteful imp carrying sharp teeth and a grudge.",
    loreAccent: "#a13945",
    loreGlow: "rgba(161, 57, 69, 0.42)",
    material: "Stainless steel",
    clasp: "Earring",
    dimensions: "mm x mm x mm",
    status: "Coming soon",
    orderable: false,
    visual: "classic",
    images: [
      { src: "assets/images/briar-imp-earrings-1.webp", alt: "Briar Imp Earrings in stainless steel with polished spikes on a dark surface" },
    ],
  },

  {
    id: "half-persian-bracelet-light-build",
    slug: "half-persian-bracelet-light-build",
    name: "Half-Persian Bracelet - Light-build",
    type: "bracelets",
    components: [],
    collection: null,
    price: {
      amount: null,
      label: "Price to be confirmed",
      currency: CATALOG_CURRENCY,
    },
    description:
      "A lighter-scale Half-Persian bracelet with the same flowing, flexible pattern in a finer everyday build.",
    material: "Stainless steel",
    clasp: "Lobster clasp",
    dimensions: "Custom length x approximately 6mm x 3mm",
    status: "Price to be confirmed",
    orderable: false,
    visual: "classic",
    customisation: {
      length: {
        enabled: true,
        required: true,
        label: "Finished bracelet length",
        mode: "standard",
        options: STANDARD_BRACELET_LENGTHS,
        toleranceNote: BRACELET_LENGTH_TOLERANCE_NOTE,
      },
      clasp: {
        enabled: true,
        required: false,
        includedOptionId: "lobster",
        allowedOptionIds: ["lobster", "toggle", "small-carabiner", "medium-carabiner"],
      },
      extender: {
        enabled: true,
        options: STANDARD_EXTENDER_OPTIONS,
      },
    },
    images: [],
  },

  {
    id: "half-persian-bracelet-heavy-build",
    slug: "half-persian-bracelet-heavy-build",
    name: "Half-Persian Bracelet - Heavy-build",
    type: "bracelets",
    components: [],
    collection: null,
    price: {
      amount: null,
      label: "Price to be confirmed",
      currency: CATALOG_CURRENCY,
    },
    description:
      "A heavier-scale Half-Persian bracelet with a broader drape and more substantial hand-feel.",
    material: "Stainless steel",
    clasp: "Medium carabiner",
    dimensions: "Custom length x approximately 11mm x 6mm",
    status: "Price to be confirmed",
    orderable: false,
    visual: "classic",
    customisation: {
      length: {
        enabled: true,
        required: true,
        label: "Finished bracelet length",
        mode: "standard",
        options: STANDARD_BRACELET_LENGTHS,
        toleranceNote: BRACELET_LENGTH_TOLERANCE_NOTE,
      },
      clasp: {
        enabled: true,
        required: false,
        includedOptionId: "medium-carabiner",
        allowedOptionIds: ["medium-carabiner", "large-carabiner", "toggle"],
      },
      extender: {
        enabled: true,
        options: STANDARD_EXTENDER_OPTIONS,
      },
    },
    images: [
      { src: "assets/images/half-persian-bracelet-heavy-build-1.webp", alt: "Half-Persian Bracelet - Heavy-build clasp detail on a dark surface" },
      { src: "assets/images/half-persian-bracelet-heavy-build-2.webp", alt: "Half-Persian Bracelet - Heavy-build in stainless steel on a dark surface" },
      { src: "assets/images/half-persian-bracelet-heavy-build-3.webp", alt: "Close view of the Half-Persian Bracelet - Heavy-build weave" },
    ],
  },

  {
    id: "jpl-bracelet-light-build",
    slug: "jpl-bracelet-light-build",
    name: "JPL Bracelet - Light-build",
    type: "bracelets",
    components: [],
    collection: null,
    price: {
      amount: null,
      label: "Price to be confirmed",
      currency: CATALOG_CURRENCY,
    },
    description:
      "A fine Jens Pind Linkage bracelet with a smooth, cord-like structure and compact profile.",
    material: "Stainless steel",
    clasp: "Lobster clasp",
    dimensions: "Custom length x approximately 4mm x 4mm",
    status: "Price to be confirmed",
    orderable: false,
    visual: "classic",
    customisation: {
      length: {
        enabled: true,
        required: true,
        label: "Finished bracelet length",
        mode: "standard",
        options: STANDARD_BRACELET_LENGTHS,
        toleranceNote: BRACELET_LENGTH_TOLERANCE_NOTE,
      },
      clasp: {
        enabled: true,
        required: false,
        includedOptionId: "lobster",
        allowedOptionIds: ["lobster", "small-carabiner", "medium-carabiner"],
      },
      extender: {
        enabled: true,
        options: STANDARD_EXTENDER_OPTIONS,
      },
    },
    images: [],
  },

  {
    id: "jpl-bracelet-mid-build",
    slug: "jpl-bracelet-mid-build",
    name: "JPL Bracelet - Mid-build",
    type: "bracelets",
    components: [],
    collection: null,
    price: {
      amount: null,
      label: "Price to be confirmed",
      currency: CATALOG_CURRENCY,
    },
    description:
      "A mid-scale Jens Pind Linkage bracelet with a dense rounded weave and steady weight.",
    material: "Stainless steel",
    clasp: "Lobster clasp",
    dimensions: "Custom length x approximately 5mm x 5mm",
    status: "Price to be confirmed",
    orderable: false,
    visual: "classic",
    customisation: {
      length: {
        enabled: true,
        required: true,
        label: "Finished bracelet length",
        mode: "standard",
        options: STANDARD_BRACELET_LENGTHS,
        toleranceNote: BRACELET_LENGTH_TOLERANCE_NOTE,
      },
      clasp: {
        enabled: true,
        required: false,
        includedOptionId: "lobster",
        allowedOptionIds: ["lobster", "small-carabiner", "medium-carabiner"],
      },
      extender: {
        enabled: true,
        options: STANDARD_EXTENDER_OPTIONS,
      },
    },
    images: [],
  },

  {
    id: "jpl-bracelet-heavy-build",
    slug: "jpl-bracelet-heavy-build",
    name: "JPL Bracelet - Heavy-build",
    type: "bracelets",
    components: [],
    collection: null,
    price: {
      amount: null,
      label: "Price to be confirmed",
      currency: CATALOG_CURRENCY,
    },
    description:
      "A heavier Jens Pind Linkage bracelet with a firm rounded profile and pronounced chainmaille texture.",
    material: "Stainless steel",
    clasp: "Medium carabiner",
    dimensions: "Custom length x approximately 7mm x 7mm",
    status: "Price to be confirmed",
    orderable: false,
    visual: "classic",
    customisation: {
      length: {
        enabled: true,
        required: true,
        label: "Finished bracelet length",
        mode: "standard",
        options: STANDARD_BRACELET_LENGTHS,
        toleranceNote: BRACELET_LENGTH_TOLERANCE_NOTE,
      },
      clasp: {
        enabled: true,
        required: false,
        includedOptionId: "medium-carabiner",
        allowedOptionIds: ["medium-carabiner", "large-carabiner"],
      },
      extender: {
        enabled: true,
        options: STANDARD_EXTENDER_OPTIONS,
      },
    },
    images: [],
  },

  {
    id: "barbed-wire-bracelet-heavy-build",
    slug: "barbed-wire-bracelet-heavy-build",
    name: "Barbed Wire Bracelet - Heavy-build",
    type: "bracelets",
    components: [],
    collection: null,
    price: {
      amount: null,
      label: "Price to be confirmed",
      currency: CATALOG_CURRENCY,
    },
    description:
      "A larger-scale Barbed Wire bracelet with an intricate raised construction and a stronger, more imposing silhouette.",
    material: "Stainless steel",
    clasp: "Toggle clasp",
    dimensions: "Custom length x approximately 20mm x 9mm",
    status: "Price to be confirmed",
    orderable: false,
    visual: "classic",
    customisation: {
      length: {
        enabled: true,
        required: true,
        label: "Finished bracelet length",
        mode: "standard",
        options: STANDARD_BRACELET_LENGTHS,
        toleranceNote: BRACELET_LENGTH_TOLERANCE_NOTE,
      },
      clasp: {
        enabled: true,
        required: false,
        includedOptionId: "toggle",
        allowedOptionIds: ["toggle", "medium-carabiner", "large-carabiner"],
      },
      extender: {
        enabled: true,
        options: STANDARD_EXTENDER_OPTIONS,
      },
    },
    images: [],
  },

  {
    id: "chainmaille-cuff-light-build",
    slug: "chainmaille-cuff-light-build",
    name: "Chainmaille Cuff - Light-build",
    type: "bracelets",
    components: [],
    collection: null,
    price: {
      amount: null,
      label: "Price to be confirmed",
      currency: CATALOG_CURRENCY,
    },
    description:
      "A lighter European 4-in-1 chainmaille cuff with a flexible sheet-like weave and refined armour-inspired texture.",
    material: "Stainless steel",
    clasp: "Slide-lock clasp",
    dimensions: "Custom length x approximately 18mm x 3mm",
    status: "Price to be confirmed",
    orderable: false,
    visual: "classic",
    customisation: {
      length: {
        enabled: true,
        required: true,
        label: "Finished bracelet length",
        mode: "standard",
        options: STANDARD_BRACELET_LENGTHS,
        helperText: "This cuff is wider than a fine chain bracelet. Choose the finished length carefully and size up if you are between sizes.",
        toleranceNote: BRACELET_LENGTH_TOLERANCE_NOTE,
      },
      clasp: {
        enabled: true,
        required: false,
        includedOptionId: "slide-lock",
        allowedOptionIds: ["slide-lock"],
      },
      extender: {
        enabled: true,
        options: STANDARD_EXTENDER_OPTIONS,
      },
    },
    images: [],
  },

  {
    id: "jpl-cuff-light-build",
    slug: "jpl-cuff-light-build",
    name: "JPL Cuff - Light-build",
    type: "bracelets",
    components: [],
    collection: null,
    price: {
      amount: null,
      label: "Price to be confirmed",
      currency: CATALOG_CURRENCY,
    },
    description:
      "A light cuff-style piece built from linked Jens Pind sections for a structured, flexible band.",
    material: "Stainless steel",
    clasp: "Slide-lock clasp",
    dimensions: "Custom length x approximately 20mm x 4mm",
    status: "Price to be confirmed",
    orderable: false,
    visual: "classic",
    customisation: {
      length: {
        enabled: true,
        required: true,
        label: "Finished bracelet length",
        mode: "standard",
        options: STANDARD_BRACELET_LENGTHS,
        helperText: "This cuff is wider than a fine chain bracelet. Choose the finished length carefully and size up if you are between sizes.",
        toleranceNote: BRACELET_LENGTH_TOLERANCE_NOTE,
      },
      clasp: {
        enabled: true,
        required: false,
        includedOptionId: "slide-lock",
        allowedOptionIds: ["slide-lock"],
      },
      extender: {
        enabled: true,
        options: STANDARD_EXTENDER_OPTIONS,
      },
    },
    images: [],
  },

  {
    id: "half-persian-necklace-light-build",
    slug: "half-persian-necklace-light-build",
    name: "Half-Persian Necklace - Light-build",
    type: "necklaces",
    components: [],
    collection: null,
    price: {
      amount: null,
      label: "Price to be confirmed",
      currency: CATALOG_CURRENCY,
    },
    description:
      "A lighter Half-Persian necklace with a narrow flowing profile suited to everyday wear and layering.",
    material: "Stainless steel",
    clasp: "Lobster clasp",
    dimensions: "450mm x approximately 5mm x 3mm",
    status: "Price to be confirmed",
    orderable: false,
    visual: "classic",
    customisation: {
      length: {
        enabled: true,
        required: true,
        label: "Finished necklace length",
        mode: "adjustment",
        inputType: "select",
        advertisedLengthCm: 45,
        options: necklaceAdjustmentOptions(45),
        helperText: "Choose the completed end-to-end necklace length, including the clasp.",
        toleranceNote: NECKLACE_LENGTH_ADJUSTMENT_NOTE,
      },
      clasp: {
        enabled: true,
        required: false,
        includedOptionId: "lobster",
        allowedOptionIds: ["lobster", "toggle", "small-carabiner"],
      },
      extender: {
        enabled: true,
        options: STANDARD_EXTENDER_OPTIONS,
      },
    },
    images: [
      { src: "assets/images/half-persian-necklace-light-build-1.webp", alt: "Half-Persian Necklace - Light-build on a black display bust" },
      { src: "assets/images/half-persian-necklace-light-build-2.webp", alt: "Side view of Half-Persian Necklace - Light-build on a black display bust" },
      { src: "assets/images/half-persian-necklace-light-build-3.webp", alt: "Close view of the Half-Persian Necklace - Light-build weave" },
      { src: "assets/images/half-persian-necklace-light-build-model-1.webp", alt: "Half-Persian Necklace - Light-build worn around a tattooed neck" },
    ],
  },

  {
    id: "jpl-necklace-light-build",
    slug: "jpl-necklace-light-build",
    name: "JPL Necklace - Light-build",
    type: "necklaces",
    components: [],
    collection: null,
    price: {
      amount: null,
      label: "Price to be confirmed",
      currency: CATALOG_CURRENCY,
    },
    description:
      "A fine Jens Pind Linkage necklace with a rounded cord-like chain and subtle shine.",
    material: "Stainless steel",
    clasp: "Lobster clasp",
    dimensions: "450mm x approximately 4mm x 4mm",
    status: "Price to be confirmed",
    orderable: false,
    visual: "classic",
    customisation: {
      length: {
        enabled: true,
        required: true,
        label: "Finished necklace length",
        mode: "adjustment",
        inputType: "select",
        advertisedLengthCm: 45,
        options: necklaceAdjustmentOptions(45),
        helperText: "Choose the completed end-to-end necklace length, including the clasp.",
        toleranceNote: NECKLACE_LENGTH_ADJUSTMENT_NOTE,
      },
      clasp: {
        enabled: true,
        required: false,
        includedOptionId: "lobster",
        allowedOptionIds: ["lobster", "small-carabiner", "medium-carabiner"],
      },
      extender: {
        enabled: true,
        options: STANDARD_EXTENDER_OPTIONS,
      },
    },
    images: [],
  },

  {
    id: "jpl-necklace-mid-build",
    slug: "jpl-necklace-mid-build",
    name: "JPL Necklace - Mid-build",
    type: "necklaces",
    components: [],
    collection: null,
    price: {
      amount: null,
      label: "Price to be confirmed",
      currency: CATALOG_CURRENCY,
    },
    description:
      "A mid-scale Jens Pind Linkage necklace with a dense, even structure and clean rounded drape.",
    material: "Stainless steel",
    clasp: "Lobster clasp",
    dimensions: "470mm x approximately 5mm x 5mm",
    status: "Price to be confirmed",
    orderable: false,
    visual: "classic",
    customisation: {
      length: {
        enabled: true,
        required: true,
        label: "Finished necklace length",
        mode: "adjustment",
        inputType: "select",
        advertisedLengthCm: 47,
        options: necklaceAdjustmentOptions(47),
        helperText: "Choose the completed end-to-end necklace length, including the clasp.",
        toleranceNote: NECKLACE_LENGTH_ADJUSTMENT_NOTE,
      },
      clasp: {
        enabled: true,
        required: false,
        includedOptionId: "lobster",
        allowedOptionIds: ["lobster", "small-carabiner", "medium-carabiner"],
      },
      extender: {
        enabled: true,
        options: STANDARD_EXTENDER_OPTIONS,
      },
    },
    images: [
      { src: "assets/images/jpl-necklace-mid-build-1.webp", alt: "JPL Necklace - Mid-build on a black display bust" },
      { src: "assets/images/jpl-necklace-mid-build-2.webp", alt: "Side view of JPL Necklace - Mid-build on a black display bust" },
      { src: "assets/images/jpl-necklace-mid-build-3.webp", alt: "JPL Necklace - Mid-build clasp detail on a black display bust" },
      { src: "assets/images/jpl-necklace-mid-build-4.webp", alt: "Close view of the JPL Necklace - Mid-build weave" },
    ],
  },

  {
    id: "jpl-necklace-heavy-build",
    slug: "jpl-necklace-heavy-build",
    name: "JPL Necklace - Heavy-build",
    type: "necklaces",
    components: [],
    collection: null,
    price: {
      amount: null,
      label: "Price to be confirmed",
      currency: CATALOG_CURRENCY,
    },
    description:
      "A heavier Jens Pind Linkage necklace with a pronounced rounded chain and substantial weight.",
    material: "Stainless steel",
    clasp: "Medium carabiner",
    dimensions: "500mm x approximately 7mm x 7mm",
    status: "Price to be confirmed",
    orderable: false,
    visual: "classic",
    customisation: {
      length: {
        enabled: true,
        required: true,
        label: "Finished necklace length",
        mode: "adjustment",
        inputType: "select",
        advertisedLengthCm: 50,
        options: necklaceAdjustmentOptions(50),
        helperText: "Choose the completed end-to-end necklace length, including the clasp.",
        toleranceNote: NECKLACE_LENGTH_ADJUSTMENT_NOTE,
      },
      clasp: {
        enabled: true,
        required: false,
        includedOptionId: "medium-carabiner",
        allowedOptionIds: ["medium-carabiner", "large-carabiner"],
      },
      extender: {
        enabled: true,
        options: STANDARD_EXTENDER_OPTIONS,
      },
    },
    images: [],
  },

  {
    id: "chainmaille-necklace-light-build",
    slug: "chainmaille-necklace-light-build",
    name: "Chainmaille Necklace - Light-build",
    type: "necklaces",
    components: [],
    collection: null,
    price: {
      amount: null,
      label: "Price to be confirmed",
      currency: CATALOG_CURRENCY,
    },
    description:
      "A lighter chainmaille necklace with a close-linked texture and flexible, armour-inspired drape.",
    material: "Stainless steel",
    clasp: "Lobster clasp",
    dimensions: "450mm x approximately 6mm x 4mm",
    status: "Price to be confirmed",
    orderable: false,
    visual: "classic",
    customisation: {
      length: {
        enabled: true,
        required: true,
        label: "Finished necklace length",
        mode: "adjustment",
        inputType: "select",
        advertisedLengthCm: 45,
        options: necklaceAdjustmentOptions(45),
        helperText: "Choose the completed end-to-end necklace length, including the clasp.",
        toleranceNote: NECKLACE_LENGTH_ADJUSTMENT_NOTE,
      },
      clasp: {
        enabled: true,
        required: false,
        includedOptionId: "lobster",
        allowedOptionIds: ["lobster", "toggle", "small-carabiner"],
      },
      extender: {
        enabled: true,
        options: STANDARD_EXTENDER_OPTIONS,
      },
    },
    images: [],
  },

  {
    id: "chainmaille-necklace-mid-build",
    slug: "chainmaille-necklace-mid-build",
    name: "Chainmaille Necklace - Mid-build",
    type: "necklaces",
    components: [],
    collection: null,
    price: {
      amount: null,
      label: "Price to be confirmed",
      currency: CATALOG_CURRENCY,
    },
    description:
      "A mid-scale chainmaille necklace with a denser interlinked pattern and more visible structure.",
    material: "Stainless steel",
    clasp: "Lobster clasp",
    dimensions: "500mm x approximately 8mm x 5mm",
    status: "Price to be confirmed",
    orderable: false,
    visual: "classic",
    customisation: {
      length: {
        enabled: true,
        required: true,
        label: "Finished necklace length",
        mode: "adjustment",
        inputType: "select",
        advertisedLengthCm: 50,
        options: necklaceAdjustmentOptions(50),
        helperText: "Choose the completed end-to-end necklace length, including the clasp.",
        toleranceNote: NECKLACE_LENGTH_ADJUSTMENT_NOTE,
      },
      clasp: {
        enabled: true,
        required: false,
        includedOptionId: "lobster",
        allowedOptionIds: ["lobster", "toggle", "medium-carabiner"],
      },
      extender: {
        enabled: true,
        options: STANDARD_EXTENDER_OPTIONS,
      },
    },
    images: [],
  },

  {
    id: "aine-lariat",
    slug: "aine-lariat",
    name: "Áine's Lariat",
    type: "necklaces",
    components: ["gemstone"],
    collection: null,
    price: {
      amount: null,
      label: "Price to be confirmed",
      currency: CATALOG_CURRENCY,
    },
    description:
      "A delicate stainless-steel lariat-style necklace intended for moonstone or other luminous stone detailing.",
    material: "Stainless steel · moonstone",
    clasp: "Lobster clasp",
    dimensions: "550mm x approximately 4mm x 4mm",
    status: "Price to be confirmed",
    orderable: false,
    visual: "classic",
    customisation: {
      length: {
        enabled: true,
        required: true,
        label: "Finished necklace length",
        mode: "adjustment",
        inputType: "select",
        advertisedLengthCm: 55,
        options: necklaceAdjustmentOptions(55),
        helperText: "Choose the completed end-to-end necklace length, including the clasp.",
        toleranceNote: NECKLACE_LENGTH_ADJUSTMENT_NOTE,
      },
      clasp: {
        enabled: true,
        required: false,
        includedOptionId: "lobster",
        allowedOptionIds: ["lobster", "toggle", "small-carabiner"],
      },
      extender: {
        enabled: true,
        options: STANDARD_EXTENDER_OPTIONS,
      },
    },
    images: [
      { src: "assets/images/aine-lariat-1.webp", alt: "Áine's Lariat on a black display bust" },
      { src: "assets/images/aine-lariat-2.webp", alt: "Side view of Áine's Lariat on a black display bust" },
      { src: "assets/images/aine-lariat-3.webp", alt: "Close view of Áine's Lariat moonstone detail" },
    ],
  },

  {
    id: "faeblade-chain",
    slug: "faeblade-chain",
    name: "Faeblade Chain",
    type: "necklaces",
    components: [],
    collection: null,
    price: {
      amount: null,
      label: "Price to be confirmed",
      currency: CATALOG_CURRENCY,
    },
    description:
      "A stainless-steel necklace with a blade-like pendant detail and a dark, talismanic profile.",
    material: "Stainless steel",
    clasp: "Lobster clasp",
    dimensions: "550mm x pendant dimensions to be confirmed",
    status: "Price to be confirmed",
    orderable: false,
    visual: "classic",
    customisation: {
      length: {
        enabled: true,
        required: true,
        label: "Finished necklace length",
        mode: "adjustment",
        inputType: "select",
        advertisedLengthCm: 55,
        options: necklaceAdjustmentOptions(55),
        helperText: "Choose the completed end-to-end necklace length, including the clasp.",
        toleranceNote: NECKLACE_LENGTH_ADJUSTMENT_NOTE,
      },
      clasp: {
        enabled: true,
        required: false,
        includedOptionId: "lobster",
        allowedOptionIds: ["lobster", "toggle", "small-carabiner"],
      },
      extender: {
        enabled: true,
        options: STANDARD_EXTENDER_OPTIONS,
      },
    },
    images: [
      { src: "assets/images/faeblade-chain-1.webp", alt: "Faeblade Chain with dagger pendant on a black display bust" },
      { src: "assets/images/faeblade-chain-2.webp", alt: "Side view of the Faeblade Chain on a black display bust" },
      { src: "assets/images/faeblade-chain-3.webp", alt: "Close view of the Faeblade Chain pendant section" },
      { src: "assets/images/faeblade-chain-4.webp", alt: "Close view of the Faeblade Chain upper chain" },
    ],
  },

  {
    id: "vertebrae-weave-chunky-choker",
    slug: "vertebrae-weave-chunky-choker",
    name: "Vertebrae Weave Chunky Choker",
    type: "necklaces",
    components: [],
    collection: null,
    price: {
      amount: null,
      label: "Price to be confirmed",
      currency: CATALOG_CURRENCY,
    },
    description:
      "A chunky choker-scale piece using a raised vertebrae-like weave for a compact, spine-inspired silhouette.",
    material: "Stainless steel",
    clasp: "Medium carabiner",
    dimensions: "400mm x approximately 14mm x 6mm",
    status: "Price to be confirmed",
    orderable: false,
    visual: "classic",
    customisation: {
      length: {
        enabled: true,
        required: true,
        label: "Finished necklace length",
        mode: "adjustment",
        inputType: "select",
        advertisedLengthCm: 40,
        options: necklaceAdjustmentOptions(40),
        helperText: "Choose the completed end-to-end necklace length, including the clasp.",
        toleranceNote: NECKLACE_LENGTH_ADJUSTMENT_NOTE,
      },
      clasp: {
        enabled: true,
        required: false,
        includedOptionId: "medium-carabiner",
        allowedOptionIds: ["medium-carabiner", "large-carabiner"],
      },
      extender: {
        enabled: true,
        options: STANDARD_EXTENDER_OPTIONS,
      },
    },
    images: [
      { src: "assets/images/vertebrae-weave-chunky-choker-1.webp", alt: "Vertebrae Weave Chunky Choker on a black display bust" },
    ],
  },

  {
    id: "mini-snake-vertebrae-garnet-necklace",
    slug: "mini-snake-vertebrae-garnet-necklace",
    name: "Mini Snake Vertebrae + Garnet Necklace",
    type: "necklaces",
    components: ["gemstone", "bone"],
    collection: null,
    price: {
      amount: null,
      label: "Price to be confirmed",
      currency: CATALOG_CURRENCY,
    },
    description:
      "A smaller snake-vertebrae-inspired necklace accented with garnet for a compact relic-like finish.",
    material: "Stainless steel · garnet · bone",
    clasp: "Lobster clasp",
    dimensions: "450mm x pendant dimensions to be confirmed",
    status: "Price to be confirmed",
    orderable: false,
    visual: "classic",
    customisation: {
      length: {
        enabled: true,
        required: true,
        label: "Finished necklace length",
        mode: "adjustment",
        inputType: "select",
        advertisedLengthCm: 45,
        options: necklaceAdjustmentOptions(45),
        helperText: "Choose the completed end-to-end necklace length, including the clasp.",
        toleranceNote: NECKLACE_LENGTH_ADJUSTMENT_NOTE,
      },
      clasp: {
        enabled: true,
        required: false,
        includedOptionId: "lobster",
        allowedOptionIds: ["lobster", "toggle", "small-carabiner"],
      },
      extender: {
        enabled: true,
        options: STANDARD_EXTENDER_OPTIONS,
      },
    },
    images: [],
  },

  {
    id: "raven-pendant-necklace",
    slug: "raven-pendant-necklace",
    name: "Raven Pendant Necklace",
    type: "necklaces",
    components: [],
    collection: null,
    price: {
      amount: null,
      label: "Price to be confirmed",
      currency: CATALOG_CURRENCY,
    },
    description:
      "A stainless-steel chain carrying a raven pendant, intended as a simple dark talisman.",
    material: "Stainless steel",
    clasp: "Lobster clasp",
    dimensions: "500mm x pendant dimensions to be confirmed",
    status: "Price to be confirmed",
    orderable: false,
    visual: "classic",
    customisation: {
      length: {
        enabled: true,
        required: true,
        label: "Finished necklace length",
        mode: "adjustment",
        inputType: "select",
        advertisedLengthCm: 50,
        options: necklaceAdjustmentOptions(50),
        helperText: "Choose the completed end-to-end necklace length, including the clasp.",
        toleranceNote: NECKLACE_LENGTH_ADJUSTMENT_NOTE,
      },
      clasp: {
        enabled: true,
        required: false,
        includedOptionId: "lobster",
        allowedOptionIds: ["lobster", "toggle", "small-carabiner"],
      },
      extender: {
        enabled: true,
        options: STANDARD_EXTENDER_OPTIONS,
      },
    },
    images: [],
  },

  {
    id: "moonstone-delicate-earrings",
    slug: "moonstone-delicate-earrings",
    name: "Moonstone Delicate Earrings",
    type: "earrings",
    components: ["gemstone"],
    collection: null,
    price: {
      amount: null,
      label: "Price to be confirmed",
      currency: CATALOG_CURRENCY,
    },
    description:
      "Delicate stainless-steel earrings intended for moonstone detailing and light everyday movement.",
    material: "Stainless steel · moonstone",
    clasp: "Earring hardware",
    dimensions: "Dimensions to be confirmed",
    status: "Price to be confirmed",
    orderable: false,
    visual: "classic",
    customisation: {},
    images: [],
  },

  {
    id: "trailing-earrings",
    slug: "trailing-earrings",
    name: "Trailing Earrings",
    type: "earrings",
    components: [],
    collection: null,
    price: {
      amount: null,
      label: "Price to be confirmed",
      currency: CATALOG_CURRENCY,
    },
    description:
      "Trailing stainless-steel earrings with a longer drop and gentle chainmaille movement.",
    material: "Stainless steel",
    clasp: "Earring hardware",
    dimensions: "Dimensions to be confirmed",
    status: "Price to be confirmed",
    orderable: false,
    visual: "classic",
    customisation: {},
    images: [],
  },

  {
    id: "dagger-earrings",
    slug: "dagger-earrings",
    name: "Dagger Earrings",
    type: "earrings",
    components: [],
    collection: null,
    price: {
      amount: null,
      label: "Price to be confirmed",
      currency: CATALOG_CURRENCY,
    },
    description:
      "Stainless-steel earrings with a small dagger-like drop and sharp, minimal profile.",
    material: "Stainless steel",
    clasp: "Earring hardware",
    dimensions: "Dimensions to be confirmed",
    status: "Price to be confirmed",
    orderable: false,
    visual: "classic",
    customisation: {},
    images: [],
  },

  {
    id: "snake-vertebrae-garnet-earrings",
    slug: "snake-vertebrae-garnet-earrings",
    name: "Snake Vertebrae + Garnet Earrings",
    type: "earrings",
    components: ["gemstone", "bone"],
    collection: null,
    price: {
      amount: null,
      label: "Price to be confirmed",
      currency: CATALOG_CURRENCY,
    },
    description:
      "Snake-vertebrae-inspired stainless-steel earrings accented with garnet.",
    material: "Stainless steel · garnet · bone",
    clasp: "Earring hardware",
    dimensions: "Dimensions to be confirmed",
    status: "Price to be confirmed",
    orderable: false,
    visual: "classic",
    customisation: {},
    images: [],
  },

  {
    id: "barbed-wire-wallet-chain",
    slug: "barbed-wire-wallet-chain",
    name: "Barbed Wire Wallet Chain",
    type: "wallet-chains",
    components: [],
    collection: null,
    price: {
      amount: null,
      label: "Price to be confirmed",
      currency: CATALOG_CURRENCY,
    },
    description:
      "A heavy-build Barbed Wire wallet chain with the same raised, intricate construction adapted into a substantial draping chain.",
    material: "Stainless steel",
    clasp: "Medium carabiner",
    dimensions: "Custom wallet-chain length x approximately 20mm x 9mm",
    status: "Price to be confirmed",
    orderable: false,
    visual: "classic",
    customisation: {
      length: {
        enabled: true,
        required: true,
        label: "Finished wallet-chain length",
        mode: "standard",
        options: STANDARD_WALLET_CHAIN_LENGTHS,
        helperText: "Choose the complete end-to-end length, including attachment hardware.",
      },
      clasp: {
        enabled: true,
        required: false,
        includedOptionId: "medium-carabiner",
        allowedOptionIds: ["medium-carabiner", "large-carabiner"],
      },
      extender: {
        enabled: false,
      },
    },
    images: [],
  },
].map((product) => ({ ...product, publication: "archived" })));

const PROVISIONAL_LENGTHS = Object.freeze({
  bracelets: {
    enabled: true,
    required: true,
    label: "Finished bracelet length",
    mode: "standard",
    options: STANDARD_BRACELET_LENGTHS,
    toleranceNote: BRACELET_LENGTH_TOLERANCE_NOTE,
  },
  "wallet-chains": {
    enabled: true,
    required: true,
    label: "Finished wallet-chain length",
    mode: "standard",
    options: STANDARD_WALLET_CHAIN_LENGTHS,
    helperText: "Choose the complete end-to-end length, including attachment hardware.",
  },
});

const WALLET_HARDWARE_NOTE = "A carabiner at each end. The finished length includes both attachments.";

function launchClasp(alternatives, twoEnded, includedOptionId = "carabiner") {
  const alternativeEntries = Object.entries(alternatives ?? {});
  const optionOverrides = twoEnded
    ? { [includedOptionId]: { name: "Carabiner pair" } }
    : {};

  for (const [id, option] of alternativeEntries) {
    optionOverrides[id] = { supportsExtender: false, ...option };
  }

  return {
    enabled: true,
    required: false,
    includedOptionId,
    allowedOptionIds: [includedOptionId, ...alternativeEntries.map(([id]) => id)],
    optionOverrides,
  };
}

function removablePendant(includedOptionId, optionOverrides = {}) {
  return {
    enabled: true,
    required: true,
    includedOptionId,
    allowedOptionIds: [includedOptionId, "none"],
    optionOverrides,
  };
}

function launchProduct({
  id,
  archivedSourceId,
  includedClaspId,
  alternativeClasps,
  pendantId,
  lengthPrices,
  defaultLengthCm,
  placeholderPrice = false,
  price = { currency: CATALOG_CURRENCY },
  orderable = true,
  ...details
}) {
  const source = archivedSourceId
    ? HISTORICAL_PRODUCTS.find((product) => product.id === archivedSourceId)
    : null;
  const isWalletChain = details.type === "wallet-chains";
  const length = lengthPrices
    ? standardLengthConfig(details.type, lengthPrices, defaultLengthCm, details.customisation?.length)
    : details.customisation?.length ?? source?.customisation?.length;
  const provisionalLength = !length?.enabled && Boolean(PROVISIONAL_LENGTHS[details.type]);
  const { finishedWidthMm, finishedThicknessMm } = details.specifications || {};
  let dimensions = source?.dimensions;
  if (lengthPrices || isWalletChain) {
    const lengthLabel = lengthPrices ? "Selected finished length" : "Custom finished length";
    const approximation = details.specifications?.approximateDimensions ? "approximately " : "";
    dimensions = finishedWidthMm && finishedThicknessMm
      ? `${lengthLabel} x ${approximation}${finishedWidthMm}mm x ${finishedThicknessMm}mm`
      : undefined;
  }
  let status = "Price to be confirmed";
  if (placeholderPrice === false && (lengthPrices || Number.isFinite(price?.amount))) {
    status = orderable ? "Available" : "Available by enquiry";
  }

  return {
    id,
    slug: id,
    legacySlugs: source ? [productSlug(source)] : [],
    components: [],
    collection: null,
    price,
    placeholderPrice,
    material: "Stainless steel",
    constructionStyle: "Chainmail",
    clasp: isWalletChain ? "Carabiner at each end" : "Carabiner",
    dimensions,
    status,
    publication: "published",
    orderable,
    visual: "classic",
    provisionalLength,
    images: source?.images || [],
    ...details,
    customisation: {
      ...source?.customisation,
      ...(isWalletChain ? { hardwareNote: WALLET_HARDWARE_NOTE } : {}),
      ...details.customisation,
      length: length ?? PROVISIONAL_LENGTHS[details.type],
      clasp: details.customisation?.clasp ?? launchClasp(
        alternativeClasps,
        isWalletChain,
        includedClaspId ?? (isWalletChain ? source?.customisation?.clasp?.includedOptionId : undefined),
      ),
      pendant: details.customisation?.pendant ?? (pendantId
        ? removablePendant(pendantId, { none: { images: [] } })
        : source?.customisation?.pendant),
      extender: details.customisation?.extender ?? LAUNCH_EXTENDERS[details.type] ?? source?.customisation?.extender,
    },
  };
}

const LAUNCH_PRODUCTS = LAUNCH_PRODUCT_DEFINITIONS.map(launchProduct);

export const GLOAMWEALD_PRODUCTS = Object.freeze(
  LAUNCH_PRODUCTS.filter((product) => product.publication === "published"),
);

export const GLOAMWEALD_ARCHIVED_PRODUCTS = Object.freeze([
  ...HISTORICAL_PRODUCTS,
  ...LAUNCH_PRODUCTS.filter((product) => product.publication === "archived"),
]);

export const GLOAMWEALD_TEST_PRODUCTS = Object.freeze([]);

export function productById(id, { includeTestProducts = false } = {}) {
  return GLOAMWEALD_PRODUCTS.find((product) => product.id === id) ||
    (includeTestProducts && GLOAMWEALD_TEST_PRODUCTS.find((product) => product.id === id)) ||
    null;
}

export function productBySlug(slug, { includeTestProducts = false } = {}) {
  const value = String(slug || "").trim();
  return GLOAMWEALD_PRODUCTS.find((product) => productSlug(product) === value) ||
    (includeTestProducts && GLOAMWEALD_TEST_PRODUCTS.find((product) => productSlug(product) === value)) ||
    null;
}

export function archivedProductById(id) {
  return GLOAMWEALD_ARCHIVED_PRODUCTS.find((product) => product.id === id) || null;
}

export function archivedProductBySlug(slug) {
  const value = String(slug || "").trim();
  return GLOAMWEALD_ARCHIVED_PRODUCTS.find((product) => productSlug(product) === value) || null;
}

export function publishedProductForLegacySlug(slug) {
  const value = String(slug || "").trim();
  return GLOAMWEALD_PRODUCTS.find((product) => product.legacySlugs?.includes(value)) || null;
}

export function productSlug(product) {
  return product?.slug || product?.id || "";
}

function retailLengthOptions(product) {
  return lengthOptionsForProduct(product).filter((option) => Object.hasOwn(option, "retailPrice"));
}

function validRetailPrice(amount) {
  return Number.isFinite(amount) && amount >= 0;
}

function productPriceRange(product) {
  const options = retailLengthOptions(product);
  if (options.length) {
    const amounts = options.map((option) => option.retailPrice);
    if (!amounts.every(validRetailPrice)) return null;
    return { min: Math.min(...amounts), max: Math.max(...amounts) };
  }

  const amount = product?.price?.amount;
  return Number.isFinite(amount) ? { min: amount, max: amount } : null;
}

export function productPriceAmount(product) {
  return productPriceRange(product)?.min ?? null;
}

export function configuredBaseAmount(product, configuration = {}) {
  const options = retailLengthOptions(product);
  if (!options.length) return productPriceAmount(product);

  const requested = configuration.length?.value ?? product.customisation.length.defaultValue;
  const option = findLengthOption(product, requested);
  return validRetailPrice(option?.retailPrice) ? option.retailPrice : null;
}

export function canPurchaseProduct(product, { includeTestProducts = false } = {}) {
  const amount = productPriceAmount(product);
  if (product?.orderable !== true || amount === null || amount < 0) return false;

  const preview = includeTestProducts === true;
  const available = product.publication === "published" || (preview && product.publication === "test");
  return available && (preview || product.placeholderPrice === false);
}

export function productDisplayPrice(product) {
  const range = productPriceRange(product);
  if (range) {
    const currency = product.price?.currency || CATALOG_CURRENCY;
    const format = (amount, minimumFractionDigits) => amount.toLocaleString("en-AU", {
      minimumFractionDigits,
      maximumFractionDigits: 2,
    });
    return range.min === range.max
      ? `$${format(range.min, 2)} ${currency}`
      : `$${format(range.min, Number.isInteger(range.min) ? 0 : 2)}–$${format(range.max, Number.isInteger(range.max) ? 0 : 2)} ${currency}`;
  }

  return product?.price?.label || "Price on enquiry";
}

function normalisePriceDelta(value) {
  const amount = Number(value ?? 0);
  if (!Number.isFinite(amount)) {
    throw new Error("Invalid customisation price adjustment.");
  }
  return Math.round(amount * 100) / 100;
}

function quantityValue(value) {
  const quantity = Math.floor(Number(value) || 1);
  return Math.max(1, Math.min(10, quantity));
}

function selectedValue(value) {
  if (value && typeof value === "object" && "value" in value) return value.value;
  return value;
}

function selectedId(value) {
  if (value && typeof value === "object" && "id" in value) return value.id;
  return value;
}

function selectedExtenderValue(value) {
  if (value && typeof value === "object") {
    if ("selected" in value && !value.selected) return "no";
    if ("value" in value) return value.value;
    if ("lengthCm" in value) return value.lengthCm;
    if ("selected" in value && value.selected) return "yes";
  }
  return value;
}

function valuesMatch(a, b) {
  const numberA = Number(a);
  const numberB = Number(b);
  if (Number.isFinite(numberA) && Number.isFinite(numberB)) {
    return Math.abs(numberA - numberB) < 0.0001;
  }
  return String(a) === String(b);
}

export function customisationForProduct(product) {
  return product?.customisation || {};
}

export function lengthOptionsForProduct(product) {
  const length = customisationForProduct(product).length;
  return Array.isArray(length?.options) ? length.options : [];
}

export function claspOptionsForProduct(product) {
  const config = customisationForProduct(product).clasp;
  if (!config?.enabled) return [];

  const allowed = Array.isArray(config.allowedOptionIds) ? config.allowedOptionIds : [];
  const includedId = String(config.includedOptionId || allowed[0] || "").trim();
  const ids = [
    includedId,
    ...allowed.filter((id) => id && id !== includedId),
  ].filter(Boolean);

  return ids
    .map((id) => CLASP_OPTIONS[id])
    .filter(Boolean)
    .map((option) => {
      const overrides = config.optionOverrides?.[option.id];
      const name = overrides?.name ?? option.name;
      const priceDelta = option.id === includedId ? 0 : (overrides?.priceDelta ?? option.priceDelta);
      return {
        ...option,
        ...overrides,
        id: option.id,
        name,
        label: name,
        priceDelta: normalisePriceDelta(priceDelta),
        isIncluded: option.id === includedId,
      };
    });
}

export function extenderOptionsForProduct(product) {
  const config = customisationForProduct(product).extender;
  if (!config?.enabled) return [];

  if (Array.isArray(config.options) && config.options.length) {
    return config.options;
  }

  const lengthCm = Number(config.lengthCm) || 3;
  return [
    {
      value: lengthCm,
      label: `${lengthCm.toLocaleString("en-AU", { maximumFractionDigits: 1 })} cm`,
      priceDelta: normalisePriceDelta(config.priceDelta),
    },
  ];
}

export function pendantOptionsForProduct(product) {
  const config = customisationForProduct(product).pendant;
  if (!config?.enabled) return [];

  const allowed = Array.isArray(config.allowedOptionIds) ? config.allowedOptionIds : [];
  const includedId = String(config.includedOptionId || allowed[0] || "").trim();
  const ids = [
    includedId,
    ...allowed.filter((id) => id && id !== includedId),
  ].filter(Boolean);

  return ids
    .map((id) => WALLET_CHAIN_PENDANT_OPTIONS[id])
    .filter(Boolean)
    .map((option) => {
      const overrides = config.optionOverrides?.[option.id];
      const priceDelta = overrides?.priceDelta ?? (option.id === includedId ? 0 : option.priceDelta);
      return {
        ...option,
        ...overrides,
        id: option.id,
        name: overrides?.label ?? option.name ?? option.label,
        priceDelta: normalisePriceDelta(priceDelta),
        isIncluded: option.id === includedId,
        isDefault: option.id === includedId,
      };
    });
}

export function findLengthOption(product, value) {
  const wanted = selectedValue(value);
  return lengthOptionsForProduct(product).find((option) => valuesMatch(option.value, wanted)) || null;
}

export function findClaspOption(product, id) {
  const options = claspOptionsForProduct(product);
  const wanted = String(selectedId(id) || options[0]?.id || "").trim() || options[0]?.id || "";
  return options.find((option) => option.id === wanted) || null;
}

export function findExtenderOption(product, value) {
  const options = extenderOptionsForProduct(product);
  const wanted = selectedExtenderValue(value);
  if (wanted === undefined || wanted === null || wanted === "" || wanted === false || wanted === "no") {
    return null;
  }

  if (wanted === true || wanted === "true" || wanted === "yes" || wanted === "1") {
    return options.find((option) => valuesMatch(option.value, 3)) || options[0] || null;
  }

  return options.find((option) => valuesMatch(option.value, wanted)) || null;
}

export function claspSupportsExtender(product, claspId, extenderOption) {
  const config = customisationForProduct(product);
  if (!config.extender?.enabled) return false;

  const clasp = findClaspOption(product, claspId);
  if (config.clasp?.enabled && (!clasp || clasp.supportsExtender === false)) return false;

  return [config.extender.compatibleClaspIds, extenderOption?.compatibleClaspIds].every(
    (allowedIds) => allowedIds === undefined || (Array.isArray(allowedIds) && allowedIds.includes(clasp?.id)),
  );
}

function lengthBuildData(length, finishedTargetCm, claspId) {
  const construction = length.construction;
  if (!construction) return null;

  // The base is the measured weave length before any additional full repeats.
  const { wovenBaseCm, repeatCm, toleranceCm } = construction;
  const hardwareCm = construction.hardwareCmByClasp?.[claspId] ?? construction.hardwareCm;
  const overlapCm = construction.overlapCmByClasp?.[claspId] ?? construction.overlapCm ?? 0;
  if (!Number.isFinite(finishedTargetCm) || finishedTargetCm <= 0 ||
      !Number.isFinite(wovenBaseCm) || wovenBaseCm < 0 ||
      !Number.isFinite(repeatCm) || repeatCm <= 0 ||
      !Number.isFinite(toleranceCm) || toleranceCm < 0 ||
      !Number.isFinite(hardwareCm) || hardwareCm < 0 ||
      !Number.isFinite(overlapCm) || overlapCm < 0 || overlapCm > hardwareCm) {
    throw new Error("This product's finished length settings need confirmation.");
  }

  const netHardwareCm = hardwareCm - overlapCm;
  const repeats = Math.max(0, Math.round((finishedTargetCm - netHardwareCm - wovenBaseCm) / repeatCm));
  const wovenCm = Math.round((wovenBaseCm + repeats * repeatCm) * 1000) / 1000;
  const finishedCm = Math.round((wovenCm + netHardwareCm) * 1000) / 1000;
  if (Math.abs(finishedCm - finishedTargetCm) > toleranceCm + 0.000001) {
    throw new Error("Choose a different length or clasp. This combination falls outside the finishing tolerance.");
  }
  return { repeats, wovenCm, hardwareCm, ...(overlapCm ? { overlapCm } : {}), finishedCm };
}

export function findPendantOption(product, id) {
  const options = pendantOptionsForProduct(product);
  const wanted = String(selectedId(id) || options[0]?.id || "").trim() || options[0]?.id || "";
  return options.find((option) => option.id === wanted) || null;
}

export function normaliseProductConfiguration(product, selections = {}) {
  if (!product) throw new Error("Product is missing.");
  if (!product.orderable || productPriceAmount(product) === null) {
    throw new Error("This product is not currently orderable.");
  }

  const config = customisationForProduct(product);
  const normalised = {};

  if (config.length?.enabled) {
    const value = selectedValue(selections.length) ?? config.length.defaultValue;
    if ((value === undefined || value === "") && config.length.required) {
      throw new Error("Choose a finished length before adding this piece to your cart.");
    }

    if (value !== undefined && value !== "") {
      const option = findLengthOption(product, value);
      if (!option) throw new Error("Choose a valid finished length for this product.");
      normalised.length = {
        value: option.value,
        label: option.label,
        ...(Object.hasOwn(option, "retailPrice")
          ? { retailPrice: option.retailPrice }
          : { priceDelta: normalisePriceDelta(option.priceDelta) }),
      };
    }
  }

  if (config.clasp?.enabled) {
    const option = findClaspOption(product, selections.clasp);
    if (!option) throw new Error("Choose a compatible clasp for this product.");
    normalised.clasp = {
      id: option.id,
      label: option.label || option.name,
      priceDelta: normalisePriceDelta(option.priceDelta),
      supportsExtender: option.supportsExtender !== false,
    };
  }

  if (normalised.length && config.length.construction) {
    normalised.length.build = lengthBuildData(config.length, normalised.length.value, normalised.clasp?.id);
  }

  if (config.pendant?.enabled) {
    const option = findPendantOption(product, selections.pendant);
    if (!option) throw new Error("Choose a valid pendant option for this product.");
    normalised.pendant = {
      id: option.id,
      label: option.label || option.name,
      priceDelta: normalisePriceDelta(option.priceDelta),
    };
  }

  const requestedExtender = selectedExtenderValue(selections.extender);
  if (config.extender?.enabled) {
    const extenderOption = findExtenderOption(product, selections.extender);
    const wantsExtender = Boolean(extenderOption);
    if (wantsExtender && !claspSupportsExtender(product, normalised.clasp?.id, extenderOption)) {
      throw new Error("Extenders are not available with this clasp style.");
    }

    if (requestedExtender && requestedExtender !== "no" && !extenderOption) {
      throw new Error("Choose a valid extender length for this product.");
    }

    normalised.extender = {
      selected: wantsExtender,
      value: wantsExtender ? extenderOption.value : "",
      lengthCm: wantsExtender ? Number(extenderOption.value) : 0,
      label: wantsExtender ? (extenderOption.name || `${extenderOption.label} extender`) : "No extender",
      priceDelta: wantsExtender ? normalisePriceDelta(extenderOption.priceDelta) : 0,
    };
  } else if (requestedExtender && requestedExtender !== "no") {
    throw new Error("Extenders are not available for this product.");
  }

  return normalised;
}

export function configuredUnitAmount(product, configuration = {}) {
  const base = configuredBaseAmount(product, configuration);
  if (base === null) return null;

  const additions = Object.values(configuration).reduce(
    (total, option) => total + normalisePriceDelta(option?.priceDelta),
    0,
  );

  const total = Math.round((base + additions) * 100) / 100;
  if (total < 0) throw new Error("This configuration has an invalid price.");
  return total;
}

export function selectionSummary(configuration = {}) {
  return [
    configuration.length?.label,
    configuration.clasp?.label,
    configuration.pendant?.label,
    configuration.extender?.selected ? configuration.extender.label : "",
  ]
    .map((value) => String(value || "").trim())
    .filter(Boolean)
    .join(" · ");
}

export function cartLineKey(productId, configuration = {}) {
  const length = configuration.length?.value ?? "";
  const clasp = configuration.clasp?.id ?? "";
  const pendant = configuration.pendant?.id ?? "";
  const extender = configuration.extender?.selected
    ? `extender:${configuration.extender.lengthCm || configuration.extender.value}`
    : "no-extender";
  return [productId, `length:${length}`, `clasp:${clasp}`, `pendant:${pendant}`, extender].join("|");
}

export function configuredCartLine(input = {}, options = {}) {
  const productId = String(input.productId || input.id || "").trim();
  const product = productById(productId, options);
  if (!product) throw new Error("Cart contains an unknown product.");
  if (!canPurchaseProduct(product, options)) {
    throw new Error("This product is not currently available for checkout.");
  }

  const configuration = normaliseProductConfiguration(product, input.selections || {});
  const basePrice = configuredBaseAmount(product, configuration);
  const finalUnitPrice = configuredUnitAmount(product, configuration);
  if (finalUnitPrice === null) throw new Error("This length has no valid retail price.");
  const quantity = quantityValue(input.quantity);
  const key = cartLineKey(product.id, configuration);

  return {
    key,
    id: key,
    productId: product.id,
    productName: product.name,
    quantity,
    basePrice,
    finalUnitPrice,
    price: finalUnitPrice,
    lineTotal: Math.round(finalUnitPrice * quantity * 100) / 100,
    selections: configuration,
    lineSummary: selectionSummary(configuration),
    product,
  };
}

export function checkoutConfiguredLineItem(input = {}, options = {}) {
  const line = configuredCartLine(input, options);
  const name = line.lineSummary
    ? `${line.productName} - ${line.lineSummary}`
    : line.productName;

  return {
    id: line.productId,
    cartKey: line.key,
    name,
    productName: line.productName,
    quantity: line.quantity,
    unitAmount: line.finalUnitPrice,
    lineTotal: line.lineTotal,
    selections: line.selections,
    selectionSummary: line.lineSummary,
  };
}

export function checkoutProductById(id, options = {}) {
  const product = productById(id, options);
  const amount = productPriceAmount(product);

  if (!canPurchaseProduct(product, options)) return null;

  return {
    id: product.id,
    name: product.name,
    unitAmount: amount,
  };
}

export function validateProductCatalogue() {
  const issues = [];
  const ids = new Set();
  const slugs = new Set();

  [...GLOAMWEALD_PRODUCTS, ...GLOAMWEALD_TEST_PRODUCTS, ...GLOAMWEALD_ARCHIVED_PRODUCTS].forEach((product) => {
    const label = product?.id || product?.name || "Unnamed product";

    if (!product?.id) issues.push("A product is missing an id.");
    if (ids.has(product.id)) issues.push(`Duplicate product id: ${product.id}`);
    ids.add(product.id);

    const slug = productSlug(product);
    if (!slug) issues.push(`${label} is missing a slug.`);
    if (slugs.has(slug)) issues.push(`Duplicate product slug: ${slug}`);
    slugs.add(slug);

    if (!product?.name) issues.push(`${label} is missing a name.`);
    if (!PRODUCT_TYPE_CONFIG[product?.type]) issues.push(`${label} has an unsupported product type.`);
    if (product.profile && !Object.hasOwn(PRODUCT_PROFILES, product.profile)) {
      issues.push(`${label} has an unknown profile: ${product.profile}.`);
    }

    const aesthetics = [...(product.aesthetics || []), ...Object.values(product.pendantAesthetics || {}).flat()];
    aesthetics.forEach((aesthetic) => {
      if (!Object.hasOwn(PRODUCT_AESTHETICS, aesthetic)) issues.push(`${label} has an unknown aesthetic: ${aesthetic}.`);
    });

    const amount = productPriceAmount(product);
    if (product?.orderable && amount === null) issues.push(`${label} is orderable but has no numeric price.`);
    if (amount !== null && amount < 0) issues.push(`${label} has a negative price.`);

    if (!Array.isArray(product?.images)) {
      issues.push(`${label} has invalid images data.`);
    } else {
      product.images.forEach((image, index) => {
        if (!image?.src || !image?.alt) {
          issues.push(`${label} image ${index + 1} needs src and alt text.`);
        }
      });
    }

    const config = customisationForProduct(product);

    if (config.length?.enabled) {
      const options = lengthOptionsForProduct(product);
      if (config.length.required && !options.length) {
        issues.push(`${label} requires length but has no length options.`);
      }
      if (config.length.defaultValue !== undefined && !findLengthOption(product, config.length.defaultValue)) {
        issues.push(`${label} has a default length that is not an available option.`);
      }

      const values = new Set();
      options.forEach((option) => {
        const key = String(option.value);
        if (values.has(key)) issues.push(`${label} has duplicate length option ${key}.`);
        values.add(key);
        if (!option.label) issues.push(`${label} has a length option without a label.`);
        if (Object.hasOwn(option, "retailPrice") && !validRetailPrice(option.retailPrice)) {
          issues.push(`${label} has an invalid length price.`);
        }
        if (!Number.isFinite(Number(option.priceDelta ?? 0))) issues.push(`${label} has an invalid length modifier.`);
      });
    }

    if (config.clasp?.enabled) {
      const allowed = Array.isArray(config.clasp.allowedOptionIds) ? config.clasp.allowedOptionIds : [];
      if (!config.clasp.includedOptionId) {
        issues.push(`${label} needs an included clasp option.`);
      } else if (!CLASP_OPTIONS[config.clasp.includedOptionId]) {
        issues.push(`${label} includes unknown clasp option ${config.clasp.includedOptionId}.`);
      } else if (!allowed.includes(config.clasp.includedOptionId)) {
        issues.push(`${label} included clasp must also be in allowedOptionIds.`);
      }

      allowed.forEach((id) => {
        if (!CLASP_OPTIONS[id]) issues.push(`${label} allows unknown clasp option ${id}.`);
        if (!Number.isFinite(Number(config.clasp.optionOverrides?.[id]?.priceDelta ?? CLASP_OPTIONS[id]?.priceDelta ?? 0))) {
          issues.push(`${label} clasp option ${id} has an invalid price modifier.`);
        }
      });
    }

    if (config.extender?.enabled) {
      const options = extenderOptionsForProduct(product);
      if (!options.length) issues.push(`${label} has no extender options.`);
      options.forEach((option) => {
        const lengthCm = Number(option.value);
        if (!Number.isFinite(lengthCm) || lengthCm <= 0) {
          issues.push(`${label} has an invalid extender length.`);
        }
        if (!option.label) issues.push(`${label} has an extender option without a label.`);
        if (!Number.isFinite(Number(option.priceDelta ?? 0))) {
          issues.push(`${label} has an invalid extender price modifier.`);
        }
      });
    }

    if (config.pendant?.enabled) {
      const allowed = Array.isArray(config.pendant.allowedOptionIds) ? config.pendant.allowedOptionIds : [];
      const options = pendantOptionsForProduct(product);
      if (config.pendant.required && !options.length) {
        issues.push(`${label} requires pendant selection but has no pendant options.`);
      }

      if (!config.pendant.includedOptionId) {
        issues.push(`${label} needs an included pendant option.`);
      } else if (!WALLET_CHAIN_PENDANT_OPTIONS[config.pendant.includedOptionId]) {
        issues.push(`${label} includes unknown pendant option ${config.pendant.includedOptionId}.`);
      } else if (!allowed.includes(config.pendant.includedOptionId)) {
        issues.push(`${label} included pendant must also be in allowedOptionIds.`);
      }

      allowed.forEach((id) => {
        if (!WALLET_CHAIN_PENDANT_OPTIONS[id]) issues.push(`${label} allows unknown pendant option ${id}.`);
        if (!Number.isFinite(Number(config.pendant.optionOverrides?.[id]?.priceDelta ?? WALLET_CHAIN_PENDANT_OPTIONS[id]?.priceDelta ?? 0))) {
          issues.push(`${label} pendant option ${id} has an invalid price modifier.`);
        }
      });
    }
  });

  return issues;
}
