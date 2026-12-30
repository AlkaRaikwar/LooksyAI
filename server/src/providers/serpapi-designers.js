const SERPAPI_ENDPOINT = "https://serpapi.com/search.json";

function safeHttpUrl(value) {
  try { return ["http:", "https:"].includes(new URL(String(value)).protocol) ? String(value).slice(0, 500) : null; }
  catch { return null; }
}

export class DesignerSearchError extends Error {
  constructor(message, code, status = 502) {
    super(message);
    this.name = "DesignerSearchError";
    this.code = code;
    this.status = status;
  }
}

export function normalizeDesigner(result) {
  const name = String(result?.title || result?.name || "").trim();
  const address = String(result?.address || "").trim();
  if (!name || !address) return null;
  const phone = String(result?.phone || "").trim();
  const website = String(result?.website || "").trim();
  const rating = Number(result?.rating);
  const reviews = Number(result?.reviews || result?.reviews_count);
  const placeId = String(result?.place_id || "").trim();
  const mapsUrl = String(result?.link || result?.gps_coordinates?.latitude && result?.gps_coordinates?.longitude
    ? result?.link || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name + " " + address)}`
    : "").trim();
  return {
    id: placeId || `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${address.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 30)}`,
    name: name.slice(0, 140),
    address: address.slice(0, 240),
    phone: phone.slice(0, 50) || null,
    website: /^https?:\/\//i.test(website) ? website.slice(0, 500) : null,
    rating: Number.isFinite(rating) && rating >= 0 && rating <= 5 ? rating : null,
    reviewCount: Number.isFinite(reviews) && reviews >= 0 ? Math.floor(reviews) : null,
    mapsUrl: safeHttpUrl(mapsUrl),
    source: "SerpApi Google Maps"
  };
}

export async function searchLocalDesigners({ query, location, apiKey = process.env.SERPAPI_KEY, fetchImpl = fetch }) {
  if (!apiKey) throw new DesignerSearchError("Live local designer search is not configured. Add SERPAPI_KEY to the backend environment.", "DESIGNER_SEARCH_NOT_CONFIGURED", 503);
  const params = new URLSearchParams({
    engine: "google_maps",
    q: `${query} in ${location}`,
    api_key: apiKey,
    hl: "en",
    gl: "in"
  });
  let response;
  try {
    response = await fetchImpl(`${SERPAPI_ENDPOINT}?${params}`, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(20000)
    });
  } catch (error) {
    const timeout = error.name === "TimeoutError" || error.name === "AbortError";
    throw new DesignerSearchError(timeout ? "Designer search timed out. Please try again." : "Could not reach the local business search provider.", timeout ? "DESIGNER_SEARCH_TIMEOUT" : "DESIGNER_PROVIDER_UNAVAILABLE", timeout ? 504 : 502);
  }
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.error) {
    throw new DesignerSearchError(payload.error || "Local designer search failed. Check your SerpApi account and quota.", response.status === 429 ? "SERPAPI_RATE_LIMITED" : "DESIGNER_SEARCH_FAILED", response.status === 429 ? 429 : 502);
  }
  const results = Array.isArray(payload.local_results) ? payload.local_results : [];
  const seen = new Set();
  const designers = results.map(normalizeDesigner).filter(Boolean).filter(item => {
    const key = item.id.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 12);
  return { provider: "SerpApi Google Maps", searchId: payload.search_metadata?.id || null, designers };
}
