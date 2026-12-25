import type { Property } from "./models/property";
import type { PropertySearchFilters } from "./models/propertySearch";
import { normArea, propertyCity, wantedAreaMatches } from "./areaMatching";
import { propertyPriceValue, propertySizeMarla } from "./demandMatching";
import { SQFT_PER_MARLA } from "./pkUnits";

// The parts of the website search the database cannot answer: price and size
// were typed as text on almost every property, and city and area are only
// reliable when read from the location. So these are applied here, after the
// database has handled the other filters.

export function needsRefine(f: PropertySearchFilters): boolean {
  return Boolean(
    f.city || f.area || f.minPrice !== undefined || f.maxPrice !== undefined || f.minSize !== undefined || f.maxSize !== undefined || f.sort?.startsWith("price_") || f.sort?.startsWith("size_")
  );
}

const sizeSqft = (p: Property) => {
  if (p.sizeSqft && p.sizeSqft > 0) return p.sizeSqft;
  const marla = propertySizeMarla(p);
  return marla === null ? null : marla * SQFT_PER_MARLA;
};

/** A value that is not known never passes a range the visitor asked for. */
const inRange = (value: number | null, min?: number, max?: number) =>
  min === undefined && max === undefined ? true : value !== null && (min === undefined || value >= min) && (max === undefined || value <= max);

/** Filters by city, area, price and size, and sorts by price or size when
 *  asked (unknown values last). Otherwise the given order is kept. */
export function refineProperties(items: Property[], f: PropertySearchFilters): Property[] {
  const city = f.city ? normArea(f.city) : "";
  const out = items.filter(
    (p) =>
      (!city || propertyCity(p) === city) &&
      (!f.area || wantedAreaMatches(f.area, p, Boolean(city))) &&
      inRange(propertyPriceValue(p), f.minPrice, f.maxPrice) &&
      inRange(sizeSqft(p), f.minSize, f.maxSize)
  );

  const value = f.sort?.startsWith("price_") ? propertyPriceValue : f.sort?.startsWith("size_") ? sizeSqft : null;
  if (!value) return out;
  const direction = f.sort?.endsWith("_desc") ? -1 : 1;
  return out.sort((a, b) => {
    const x = value(a);
    const y = value(b);
    if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
    return (x - y) * direction;
  });
}
