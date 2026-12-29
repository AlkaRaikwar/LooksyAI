import { normalizeShoppingProduct } from "./products.js";
import { rankProducts } from "./ranking.js";
import { searchGoogleShopping } from "../../providers/serpapi.js";

const MAX_COMPONENTS = 5;

function fail(message, status = 400, code = "INVALID_OUTFIT_REQUEST") {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  return error;
}

function parseJson(value) {
  if (typeof value !== "string") return null;
  const cleaned = value.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try { return JSON.parse(cleaned); } catch { return null; }
}

function normalizeComponents(value, totalBudget) {
  if (!Array.isArray(value)) throw fail("The stylist could not break this look into shopping items. Please try again.", 502, "OUTFIT_PLAN_INVALID");
  const seen = new Set();
  const components = value.slice(0, MAX_COMPONENTS).map((item, index) => {
    const name = String(item?.name || "").trim().slice(0, 100);
    const query = String(item?.searchQuery || "").trim().slice(0, 220);
    const key = String(item?.key || `item-${index + 1}`).toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 40);
    if (!name || !query || seen.has(key)) return null;
    seen.add(key);
    const allocation = Number(item?.budgetAllocation);
    return {
      key,
      name,
      searchQuery: query,
      budgetAllocation: Number.isFinite(allocation) ? Math.max(0, Math.floor(allocation)) : 0,
      reason: String(item?.reason || "").trim().slice(0, 180)
    };
  }).filter(Boolean);
  if (!components.length) throw fail("No purchasable outfit components could be identified from this look.", 502, "OUTFIT_COMPONENTS_EMPTY");

  let remaining = totalBudget;
  const withBudgets = components.map((item, index) => {
    const remainingItems = components.length - index;
    const fairShare = Math.floor(remaining / remainingItems);
    const allocation = Math.min(item.budgetAllocation || fairShare, fairShare);
    remaining -= allocation;
    return { ...item, budgetAllocation: allocation };
  });
  return withBudgets;
}

async function createPlan({ brief, profile, description, imageUrl, budget, apiKey, baseUrl, model, fetchImpl }) {
  if (!apiKey) throw fail("Configure GROQ_API_KEY to analyse an approved look before shopping.", 503, "AI_NOT_CONFIGURED");
  const endpoint = (baseUrl || process.env.AI_BASE_URL || "https://api.groq.com/openai/v1").replace(/\/$/, "");
  const prompt = [
    "You are LooksyAI's outfit-to-shopping planner for India.",
    "Break the approved complete outfit into no more than five separately purchasable components.",
    "Prioritise the main garment, then footwear, bag and only essential accessories visible or described. Do not add optional extras just to fill the list.",
    "Use concrete Google Shopping search queries with item type, colour, style/material where supported, and India.",
    "Allocate the total budget across all components. Allocations must be positive where possible and their sum must not exceed the total budget.",
    "Return ONLY JSON: { \"components\": [{ \"key\": \"top\", \"name\": \"Main outfit\", \"searchQuery\": \"... India\", \"budgetAllocation\": 1200, \"reason\": \"...\" }] }",
    "Never invent products, prices, stores, or availability.",
    `Total hard budget: INR ${budget}`,
    `Styling brief: ${brief}`,
    `User preferences: ${JSON.stringify(profile || {})}`,
    `Generated look description: ${description || "Not provided"}`
  ].join("\n\n");

  let response;
  try {
    response = await fetchImpl(`${endpoint}/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: imageUrl ? "qwen/qwen3.8-27b" : (model || process.env.AI_MODEL || "openai/gpt-oss-20b"),
        temperature: 0.2,
        response_format: { type: "json_object" },
        messages: [{ role: "system", content: "Return valid JSON only." }, { role: "user", content: imageUrl ? [{ type: "text", text: prompt + "\\nInspect the approved outfit image and use visible garment details to create the component list." }, { type: "image_url", image_url: { url: imageUrl } }] : prompt }]
      }),
      signal: AbortSignal.timeout(25000)
    });
  } catch {
    throw fail("The AI shopping planner could not be reached. Please try again.", 502, "AI_PROVIDER_UNAVAILABLE");
  }
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw fail("The AI shopping planner request failed. Check Groq configuration or quota.", response.status === 429 ? 429 : 502, "AI_PROVIDER_REQUEST_FAILED");
  const result = parseJson(payload.choices?.[0]?.message?.content);
  if (!result) throw fail("The AI shopping planner returned an invalid outfit plan.", 502, "OUTFIT_PLAN_INVALID");
  return normalizeComponents(result.components, budget);
}

export async function searchApprovedOutfit({
  brief, profile = {}, description = "", imageUrl = null, budget,
  apiKey = process.env.GROQ_API_KEY || process.env.AI_API_KEY,
  baseUrl, model, shoppingApiKey = process.env.SERPAPI_KEY,
  fetchImpl = fetch, searchImpl = searchGoogleShopping
}) {
  const totalBudget = Number(budget);
  if (!Number.isFinite(totalBudget) || totalBudget <= 0 || totalBudget > 10000000) {
    throw fail("Please provide a valid total outfit budget in INR.", 400, "INVALID_OUTFIT_BUDGET");
  }
  if (!shoppingApiKey) throw fail("Live shopping is not configured. Add SERPAPI_KEY to the backend environment.", 503, "SHOPPING_NOT_CONFIGURED");
  if (imageUrl) {
    let parsed;
    try { parsed = new URL(imageUrl); } catch { throw fail("The approved look image URL is invalid."); }
    const allowedHost = parsed.hostname === "fal.media" || parsed.hostname.endsWith(".fal.media") || parsed.hostname === "storage.googleapis.com";
    if (parsed.protocol !== "https:" || !allowedHost || parsed.username || parsed.password) throw fail("Only the generated LooksyAI preview can be used for visual product matching.");
  }

  const components = await createPlan({ brief, profile, description, imageUrl, budget: totalBudget, apiKey, baseUrl, model, fetchImpl });
  const searched = await Promise.all(components.map(async component => {
    const providerResult = await searchImpl({
      query: component.searchQuery,
      apiKey: shoppingApiKey,
      fetchImpl
    });
    const normalized = (providerResult.products || [])
      .map(normalizeShoppingProduct)
      .filter(Boolean)
      .map(product => ({ ...product, category: component.name }));
    const results = rankProducts(normalized, {
      product: component.name,
      budget: component.budgetAllocation,
      colour: null,
      occasion: null,
      styleGoals: []
    }, 3);
    return {
      ...component,
      searchId: providerResult.searchId || null,
      resultCount: results.length,
      products: results,
      status: results.length ? "found" : "no_match"
    };
  }));

  const recommendedTotal = searched.reduce((sum, component) => {
    const cheapest = component.products.reduce((min, product) => product.price !== null ? Math.min(min, product.price) : min, Infinity);
    return sum + (Number.isFinite(cheapest) ? cheapest : 0);
  }, 0);
  const matchedComponents = searched.filter(component => component.status === "found").length;
  return {
    status: "completed",
    provider: "SerpApi Google Shopping",
    currency: "INR",
    totalBudget,
    matchedComponents,
    componentCount: searched.length,
    recommendedTotal: matchedComponents === searched.length ? recommendedTotal : null,
    withinBudget: matchedComponents === searched.length && recommendedTotal <= totalBudget,
    components: searched
  };
}
