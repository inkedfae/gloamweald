const lengthScale = 1000;
const amountScale = 10_000;
const toLengthUnits = (cm) => Math.round(cm * lengthScale);
const toAmountUnits = (amount) => BigInt(Math.round(amount * amountScale));

function invalid(field, message) {
  throw new Error(field + " · " + message);
}

function buildRepeatSizing(rule, countsByLength) {
  const sameLengthClaspIds = rule.sameLengthClaspIds ?? [];
  const estimatedLengthsByClasp = {};
  for (const [id, offset] of Object.entries(rule.estimatedClaspOffsetsCm ?? {})) {
    const field = `estimatedClaspOffsetsCm.${id}`;
    if (sameLengthClaspIds.includes(id)) invalid(field, "Choose either a measured match or an estimate for this clasp.");
    estimatedLengthsByClasp[id] = Object.fromEntries(Object.keys(countsByLength).map((length) => {
      const estimate = (toLengthUnits(Number(length)) + toLengthUnits(offset)) / lengthScale;
      if (estimate <= 0 || estimate >= 1000) invalid(field, `The estimate for ${length} cm must be between 0 and 1000 cm.`);
      return [length, estimate];
    }));
  }
  return { countsByLength, sameLengthClaspIds, estimatedLengthsByClasp };
}

// Called after schema validation. Iterate in exact length units or whole repeat
// counts, and round the retail amount only after applying the full adjustment.
export function generateLengthPrices(rule) {
  const perRepeat = rule.method === "per-repeat";
  const toSize = perRepeat ? Number : toLengthUnits;
  const scale = perRepeat ? 1 : lengthScale;
  const min = toSize(perRepeat ? rule.minCount : rule.minLengthCm);
  const max = toSize(perRepeat ? rule.maxCount : rule.maxLengthCm);
  const step = perRepeat ? 1 : toLengthUnits(rule.stepCm);
  const rangeField = perRepeat ? "maxCount" : "maxLengthCm";
  const presetField = perRepeat ? "presetCounts" : "presetLengths";
  const defaultField = perRepeat ? "defaultCount" : "defaultLengthCm";
  const referenceLength = toLengthUnits(rule.referenceLengthCm);
  const reference = perRepeat ? rule.referenceCount : referenceLength;
  const lengthPerRepeat = perRepeat ? toLengthUnits(rule.lengthPerRepeatCm) : 0;
  const presets = rule[presetField].map(toSize);
  const defaultSize = toSize(rule[defaultField]);

  if (max < min) invalid(rangeField, "Set the maximum at or above the minimum.");
  if ((max - min) % step !== 0) invalid(rangeField, "The step must land exactly on the maximum.");
  if ((max - min) / step + 1 > 250) invalid(rangeField, "Offer 250 sizes or fewer.");
  const available = (size) => size >= min && size <= max && (size - min) % step === 0;
  const sizeLabel = (size) => perRepeat ? size + " repeats" : size / lengthScale + " cm";
  for (const size of presets) {
    if (!available(size)) invalid(presetField, sizeLabel(size) + " is not in the generated range.");
  }
  if (!presets.includes(defaultSize)) invalid(defaultField, "Choose one of the preset sizes.");

  const overrides = new Map();
  for (const [key, price] of Object.entries(rule.priceOverrides ?? {})) {
    const size = toSize(Number(key));
    if (!available(size)) invalid("priceOverrides", sizeLabel(size) + " is not in the generated range.");
    if (overrides.has(size)) invalid("priceOverrides", "Two overrides refer to " + sizeLabel(size) + ".");
    overrides.set(size, price);
  }

  const referenceAmount = toAmountUnits(rule.referenceRetail) * BigInt(scale);
  const rate = toAmountUnits(perRepeat ? rule.ratePerRepeat : rule.ratePerCm);
  const roundToCents = BigInt(Math.round((rule.roundTo ?? 0.01) * 100));
  const roundingIncrement = roundToCents * BigInt(amountScale / 100 * scale);
  const finishedLength = (size) => (perRepeat ? referenceLength + (size - reference) * lengthPerRepeat : size) / lengthScale;
  const lengthPrices = {};
  const countsByLength = {};

  for (let size = min; size <= max; size += step) {
    const length = finishedLength(size);
    if (length <= 0 || length >= 1000) invalid("referenceLengthCm", sizeLabel(size) + " must give a finished length between 0 and 1000 cm.");
    if (Object.hasOwn(lengthPrices, length)) invalid(presetField, "Duplicate finished length " + length + " cm.");
    const amount = referenceAmount + BigInt(size - reference) * rate;
    const cents = ((amount + roundingIncrement / 2n) / roundingIncrement) * roundToCents;
    const price = overrides.get(size) ?? Number(cents) / 100;
    if (price <= 0 || price > 1_000_000) invalid("referenceRetail", sizeLabel(size) + " must have a retail price between $0.01 and $1,000,000 AUD.");
    lengthPrices[length] = price;
    if (perRepeat) countsByLength[length] = size;
  }

  return {
    presetLengths: presets.map(finishedLength),
    lengthPrices,
    defaultLengthCm: finishedLength(defaultSize),
    ...(perRepeat && { repeatSizing: buildRepeatSizing(rule, countsByLength) }),
  };
}
