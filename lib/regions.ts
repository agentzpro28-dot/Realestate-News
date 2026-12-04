export const REGIONS = ["tamilnadu", "india", "world"] as const;

export type Region = (typeof REGIONS)[number];

export const REGION_LABELS: Record<Region, string> = {
  tamilnadu: "Tamil Nadu",
  india: "India",
  world: "World",
};

const ALIASES: Record<string, Region> = {
  tamilnadu: "tamilnadu",
  tn: "tamilnadu",
  tamizhnadu: "tamilnadu",
  india: "india",
  national: "india",
  world: "world",
  global: "world",
  international: "world",
};

export function isRegion(value: unknown): value is Region {
  return typeof value === "string" && (REGIONS as readonly string[]).includes(value);
}

/**
 * Accepts the many ways an agent may spell a region:
 * "Tamil Nadu", "TN", "tamil-nadu", "INDIA", " world " ...
 */
export function normalizeRegion(input: unknown): Region | null {
  if (typeof input !== "string") return null;
  const key = input.toLowerCase().replace(/[^a-z]/g, "");
  return ALIASES[key] ?? null;
}
