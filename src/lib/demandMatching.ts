import type { Property } from "./models/property";
import type { MatchLevel, PropertyDemand } from "./models/demand";
import { formatMarla, formatPrice, parsePriceText, parseSizeToMarla, SQFT_PER_MARLA } from "./pkUnits";
import { sameArea, wantedAreaMatches } from "./areaMatching";

// Matches a client's demand with a property (or the other way round). Pure
// and deterministic - no database access - so it can be checked on its own.
//
// AREA and BUDGET decide what matches: a property in another area, or well over
// the budget, is not shown at all. Type, size and bedrooms only change the order.
// (Only when a demand names neither an area nor a budget do type and size filter.)
//
// Most properties were entered with the price and size only as text ("3 Crore
// 65 Lac", "22 Marla"), so those are read with pkUnits instead of relying on
// the numeric fields, which are mostly empty. Whatever a property does not say
// is never guessed: it scores half and is listed under "concerns".

export interface DemandMatch {
  property: Property;
  /** 0-100. */
  score: number;
  level: MatchLevel;
  /** What fits, in plain words. */
  reasons: string[];
  /** What does not fit or is unknown. */
  concerns: string[];
}

const POINTS = { area: 40, budget: 40, type: 10, size: 6, bedrooms: 4 };
/** A property up to this much over the maximum budget still shows, flagged. */
const OVER_BUDGET_TOLERANCE = 0.15;
/** A "similar property" may be this much cheaper than the one being viewed. */
const SIMILAR_UNDER = 0.3;
/** A property up to this much outside the wanted size still counts half. */
const SIZE_SLACK = 0.2;
/** Beyond this the size is simply a different kind of property. */
const SIZE_HARD_LIMIT = 0.35;
/** The most a match can score when something besides area and budget differs. */
const OTHER_MISS_CAP = 84;
const NO_PRICE_CAP = 69;

export function levelForScore(score: number): MatchLevel {
  return score >= 85 ? "Strong" : score >= 70 ? "Good" : "Partial";
}

/** The property's price in rupees: the numeric field when an admin filled it
 *  in, otherwise read from the price text. */
export function propertyPriceValue(p: Property): number | null {
  if (p.priceValue && p.priceValue > 0) return p.priceValue;
  const parsed = parsePriceText(p.price);
  // Rent budgets are monthly, so a yearly rent is compared per month.
  if (parsed !== null && p.purpose === "For Rent" && /per\s*(year|annum)|yearly|annual/i.test(p.price)) return Math.round(parsed / 12);
  return parsed;
}

/** The property's size in Marla. The size text comes first (it is what the
 *  admin actually typed and checked); square feet is the fallback. */
export function propertySizeMarla(p: Property): number | null {
  const fromText = parseSizeToMarla(p.size);
  if (fromText !== null) return fromText;
  return p.sizeSqft && p.sizeSqft > 0 ? Math.round((p.sizeSqft / SQFT_PER_MARLA) * 100) / 100 : null;
}

export function matchPropertyToDemand(demand: PropertyDemand, property: Property): DemandMatch | null {
  if (property.status !== "Available") return null;

  // (a girvi demand is not matched automatically: the properties are listed only for sale or rent)
  const purposeOk = demand.purpose !== "For Girvi" && (property.purpose === demand.purpose || (demand.purpose === "For Sale" && property.purpose === "Investment"));
  if (!purposeOk) return null;

  const reasons: string[] = [];
  const concerns: string[] = [];
  let score = 0;
  let cap = 100;
  const hasArea = demand.locations.length > 0;
  const hasBudget = demand.budgetMin != null || demand.budgetMax != null;
  /** With no area and no budget to go by, type and size still have to fit. */
  const strict = !hasArea && !hasBudget;

  // 1. Area - must match when the client named one.
  if (hasArea) {
    const hit = demand.locations.find((loc) => wantedAreaMatches(loc, property));
    if (!hit) return null;
    reasons.push(`Area matches (${hit})`);
  }
  score += POINTS.area;

  // 2. Budget - must be within reach when the client named one.
  if (hasBudget) {
    const price = propertyPriceValue(property);
    if (price === null) {
      score += POINTS.budget * 0.5;
      cap = NO_PRICE_CAP;
      concerns.push("Price not entered on the property");
    } else if (demand.budgetMax != null && price > demand.budgetMax) {
      const over = (price - demand.budgetMax) / demand.budgetMax;
      if (over > OVER_BUDGET_TOLERANCE) return null;
      score += POINTS.budget * 0.4;
      concerns.push(`${Math.round(over * 100)}% above budget (${formatPrice(price)})`);
    } else if (demand.budgetMin != null && price < demand.budgetMin * 0.7) {
      score += POINTS.budget * 0.8;
      reasons.push(`Well below budget (${formatPrice(price)})`);
    } else {
      score += POINTS.budget;
      reasons.push(`Within budget (${formatPrice(price)})`);
    }
  } else {
    score += POINTS.budget;
  }

  // 3. The rest only orders the matches.
  if (demand.propertyTypes.length === 0 || demand.propertyTypes.includes(property.type)) {
    score += POINTS.type;
    reasons.push(`${property.type}, ${property.purpose}`);
  } else {
    if (strict) return null;
    cap = Math.min(cap, OTHER_MISS_CAP);
    concerns.push(`Different type: ${property.type} (wanted ${demand.propertyTypes.join(" / ")})`);
  }

  if (demand.sizeMinMarla != null || demand.sizeMaxMarla != null) {
    const marla = propertySizeMarla(property);
    if (marla === null) {
      score += POINTS.size * 0.5;
      concerns.push("Size not readable on the property");
    } else {
      const min = demand.sizeMinMarla ?? 0;
      const max = demand.sizeMaxMarla ?? Infinity;
      if (marla >= min && marla <= max) {
        score += POINTS.size;
        reasons.push(`Size fits (${formatMarla(marla)})`);
      } else {
        const bound = marla < min ? min : max;
        const off = Math.abs(marla - bound) / bound;
        if (strict && off > SIZE_HARD_LIMIT) return null;
        if (off <= SIZE_SLACK) score += POINTS.size * 0.5;
        // Outside the wanted size is never a "Strong" match, however close.
        cap = Math.min(cap, OTHER_MISS_CAP);
        concerns.push(`${marla < min ? "Smaller" : "Larger"} than wanted (${formatMarla(marla)})`);
      }
    }
  } else {
    score += POINTS.size;
  }

  if (demand.minBedrooms != null) {
    if (property.bedrooms == null) {
      score += POINTS.bedrooms * 0.5;
      concerns.push("Bedrooms not entered on the property");
    } else if (property.bedrooms >= demand.minBedrooms) {
      score += POINTS.bedrooms;
      reasons.push(`${property.bedrooms} bedrooms`);
    } else {
      concerns.push(`Only ${property.bedrooms} bedrooms`);
    }
  } else {
    score += POINTS.bedrooms;
  }

  const final = Math.round(Math.min(score, cap));
  return { property, score: final, level: levelForScore(final), reasons, concerns };
}

/** "Similar properties": same purpose, same area and a price close to the one
 *  being viewed. Same type comes first, then the nearest price. */
export function similarByAreaAndBudget(current: Property, candidates: Property[], limit: number): Property[] {
  const price = propertyPriceValue(current);
  const gap = (p: Property) => {
    const other = propertyPriceValue(p);
    return price === null || other === null ? 0 : Math.abs(other - price) / price;
  };
  return candidates
    .filter((p) => p.id !== current.id && p.status === "Available" && p.purpose === current.purpose && sameArea(current, p))
    .filter((p) => {
      if (price === null) return true;
      const other = propertyPriceValue(p);
      return other !== null && other >= price * (1 - SIMILAR_UNDER) && other <= price * (1 + OVER_BUDGET_TOLERANCE);
    })
    .sort((a, b) => Number(b.type === current.type) - Number(a.type === current.type) || gap(a) - gap(b))
    .slice(0, limit);
}

/** Every available property that fits this demand, best first. */
export function matchPropertiesToDemand(demand: PropertyDemand, properties: Property[]): DemandMatch[] {
  return properties
    .map((p) => matchPropertyToDemand(demand, p))
    .filter((m): m is DemandMatch => m !== null)
    .sort((a, b) => b.score - a.score || b.property.createdAt.localeCompare(a.property.createdAt));
}

export interface DemandForProperty {
  demand: PropertyDemand;
  match: DemandMatch;
}

/** The other direction: which still-open demands fit this property, best first. */
export function matchDemandsToProperty(property: Property, demands: PropertyDemand[]): DemandForProperty[] {
  return demands
    .filter((d) => d.status === "Open" || d.status === "Matched")
    .map((demand) => ({ demand, match: matchPropertyToDemand(demand, property) }))
    .filter((x): x is DemandForProperty => x.match !== null)
    .sort((a, b) => b.match.score - a.match.score);
}
