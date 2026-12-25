
// Ye module SerpApi se real Google Shopping data fetch karega.
const SERPAPI_ENDPOINT = "https://serpapi.com/search.json";

export class ShoppingProviderError extends Error {
  constructor(message, code, status = 502) {
    super(message);
    this.name = "ShoppingProviderError";
    this.code = code;
    this.status = status;
  }
}

export async function searchGoogleShopping({
  query,
  apiKey,
  country = "in",
  language = "en",
  fetchImpl = fetch
}) {
  if (!apiKey) {
    throw new ShoppingProviderError(
      "SerpApi is not configured. Add SERPAPI_KEY to server/.env and restart the backend.",
      "SERPAPI_NOT_CONFIGURED",
      503
    );
  }

  const params = new URLSearchParams({
    engine: "google_shopping",
    q: query,
    api_key: apiKey,
    gl: country,
    hl: language
  });

  let response;

  try {
    response = await fetchImpl(
      `${SERPAPI_ENDPOINT}?${params}`,
      {
        headers: {
          Accept: "application/json"
        },
        signal: AbortSignal.timeout(20000)
      }
    );

  } catch (error) {
    const timeout =
      error.name === "TimeoutError" ||
      error.name === "AbortError";

    throw new ShoppingProviderError(
      timeout
        ? "Shopping search timed out. Please try again."
        : "Could not reach the shopping provider.",
      timeout
        ? "SHOPPING_SEARCH_TIMEOUT"
        : "SHOPPING_PROVIDER_UNAVAILABLE",
      timeout ? 504 : 502
    );
  }

  const payload = await response.json().catch(() => ({}));

  if (!response.ok || payload.error) {
    const status = response.status === 429 ? 429 : 502;

    throw new ShoppingProviderError(
      payload.error ||
        "Shopping provider request failed. Check the SerpApi account and quota.",
      "SERPAPI_REQUEST_FAILED",
      status
    );
  }

  return {
    searchId: payload.search_metadata?.id ?? null,
    products: Array.isArray(payload.shopping_results)
      ? payload.shopping_results
      : []
  };
}
