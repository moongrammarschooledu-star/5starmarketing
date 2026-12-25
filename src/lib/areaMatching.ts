import type { Property } from "./models/property";

// Works out which area a property is in. The `locationArea` column says
// "Lahore" on almost every property (even ones in other cities), so the area is
// read from the location text the admin typed.

const OTHER_CITIES = ["islamabad", "rawalpindi", "multan", "faisalabad", "sargodha", "gujranwala", "bahawalpur", "kalam", "sialkot"];

/** Localities recognised inside a location text. DHA phases count as one area. */
const LOCALITIES = [
  "johar town",
  "dha",
  "bahria orchard",
  "bahria town",
  "wapda town",
  "model town",
  "faisal town",
  "iqbal town",
  "nasheman iqbal",
  "gulberg",
  "garden town",
  "valencia",
  "military accounts",
  "township",
  "mustafa town",
  "iep town",
  "bor society",
  "chanar bagh",
  "thokar niaz baig",
  "college road",
  "ali town",
  "gulshan ravi",
  "lake city",
  "air line society",
  "al kabir town",
  "naz town",
  "highcourt society",
];

/** Lower case, no punctuation, and the common spellings of one place made equal. */
export function normArea(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\btoqn\b/g, "town")
    .replace(/\bguldberg\b/g, "gulberg")
    .replace(/\bfaislabad\b/g, "faisalabad")
    .replace(/\bb o r\b/g, "bor")
    .replace(/\b(d h a|defence)\b/g, "dha")
    .replace(/\bnasheman e iqbal\b/g, "nasheman iqbal")
    .replace(/\ballama iqbal\b(?! town)/g, "iqbal town")
    .replace(/\bmilitary account\b/g, "military accounts")
    .replace(/\bbahria (phase)\b/g, "bahria town $1")
    .replace(/\b([a-z]) (\d)\b/g, "$1$2");
}

const has = (haystack: string, phrase: string) => ` ${haystack} `.includes(` ${phrase} `);

/** The city named in the location or title, else in the city field; Lahore when
 *  none is named. (The city field was left as "Lahore" on some other-city ones.) */
export function propertyCity(p: Pick<Property, "location" | "title" | "city">): string {
  const text = normArea(`${p.location} ${p.title}`);
  if (has(text, "lahore")) return "lahore";
  const inText = OTHER_CITIES.find((c) => has(text, c));
  return inText ?? OTHER_CITIES.find((c) => has(normArea(p.city), c)) ?? "lahore";
}

/** "lahore" -> "Lahore", for lists and filters. */
export const cityLabel = (city: string) => city.charAt(0).toUpperCase() + city.slice(1);

/** True when the area a client asked for is where this property is. Set
 *  `cityChosen` when the city is already filtered separately. */
export function wantedAreaMatches(wanted: string, p: Property, cityChosen = false): boolean {
  const w = normArea(wanted);
  if (!w) return false;
  // "DHA" asked for in Lahore must not bring DHA Islamabad.
  const city = propertyCity(p);
  if (!cityChosen && city !== "lahore" && !has(w, city)) return false;

  const specificArea = p.locationArea === "Lahore" || p.locationArea === "Other Locations" ? "" : p.locationArea;
  const haystack = normArea([p.location, p.city, p.title, specificArea, p.mapsQuery ?? ""].join(" "));
  if (has(haystack, w)) return true;
  const words = haystack.split(" ");
  return w.split(" ").every((token) => token.length >= 2 && words.some((word) => word === token || word.startsWith(token)));
}

/** The known localities a property sits in, and its location text with the city
 *  and "near ..." landmarks removed (for places not in the list). */
function areaOf(p: Property) {
  const parts = p.location.split(",").map((part) => normArea(part).replace(/\b(near|opposite)\b.*$/, "").trim());
  const rest = parts
    .join(" ")
    .split(" ")
    .filter((word) => word && word !== "lahore" && word !== "pakistan" && !OTHER_CITIES.includes(word))
    .join(" ");
  const specificArea = p.locationArea === "Lahore" || p.locationArea === "Other Locations" ? "" : normArea(p.locationArea);
  const localities = LOCALITIES.filter((l) => has(rest, l) || specificArea === l);
  return { city: propertyCity(p), localities, rest: rest || normArea(p.location) };
}

export function sameArea(a: Property, b: Property): boolean {
  const x = areaOf(a);
  const y = areaOf(b);
  if (x.city !== y.city) return false;
  if (x.localities.length > 0 || y.localities.length > 0) return x.localities.some((l) => y.localities.includes(l));
  return Boolean(x.rest) && x.rest === y.rest;
}
