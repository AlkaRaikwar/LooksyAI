import { parseShoppingIntent, buildShoppingQuery } from "./intent.js";

const DEFAULT_MODEL = "gpt-4o-mini";
const MAX_HISTORY_MESSAGES = 12;

const SYSTEM_PROMPT = `You are LooksyAI, a thoughtful personal fashion stylist and shopping agent for users in India.

Your job is to understand the complete meaning of the user's request, not just extract a product keyword. Preserve context across turns. Ask one concise follow-up question only when an answer materially improves the recommendation. Do not repeat questions the user already answered.

Understand and retain: product/category, occasion, colour, aesthetic, desired impression, budget and currency, location, fit/silhouette, fabric, size, and optional personal styling profile. Never infer body measurements, skin tone, age, gender, or other personal attributes. Ask for optional profile details only when relevant and explain why.

Return ONLY valid JSON with this exact shape:
{
  "reply": "natural conversational response to the user",
  "nextStep": "ask_question" | "search_products" | "designer_search",
  "question": null or "one concise question",
  "intent": {
    "product": null,
    "colour": null,
    "occasion": null,
    "styleGoals": [],
    "budget": null,
    "currency": "INR",
    "location": null,
    "fit": null,
    "fabric": null,
    "size": null,
    "bodyProfile": {},
    "constraints": [],
    "excludedProductNames": [],
    "searchQuery": ""
  }
}

Rules:
- Keep the user's budget as a hard limit unless they explicitly approve changing it.
- Choose search_products when there is enough information to search; do not ask unnecessary questions.
- Choose designer_search only when the user explicitly wants custom design or no suitable purchasable option has been found.
- Never claim that a product exists, is available, or matches until real search results are supplied.
- Never invent retailers, designers, phone numbers, prices, delivery dates, quotes, reviews, or conversations.
- If the user asks how to trust products, explain that you will show source links and available evidence, not make unsupported guarantees.
- When the user attaches an image, inspect visible clothing, colours and style details and use them as a visual reference. Do not infer sensitive personal traits.\n- Treat product URLs as user-provided references; do not claim to have opened or verified them.\n- Preserve prior intent when the latest message adds or corrects a detail.
- If the user rejects previous recommendations, acknowledge the feedback, preserve all unchanged constraints, and search for meaningfully different options.
- Populate intent.excludedProductNames with names of previously shown products the user rejects. For broad feedback such as “I don't like these” or “show something different”, exclude all previously shown products.
- Use natural, warm, concise language. Avoid robotic summaries such as "I understood: dress black India".
`;

function safeJson(value) {
  if (typeof value !== "string") return null;
  const cleaned = value.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try {
    return JSON.parse(cleaned);
  } catch {
    return null;
  }
}

function normalizeIntent(intent, message, previousIntent = null) {
  const fallback = parseShoppingIntent(message);
  const source = {
    ...(previousIntent && typeof previousIntent === "object" ? previousIntent : {}),
    ...(intent && typeof intent === "object" ? intent : {})
  };

  return {
    product: source.product || fallback.product,
    colour: source.colour || source.color || fallback.colour,
    occasion: source.occasion || fallback.occasion,
    styleGoals: Array.isArray(source.styleGoals) ? source.styleGoals.slice(0, 10) : [],
    budget: Number.isFinite(Number(source.budget)) && source.budget !== null
      ? Number(source.budget)
      : fallback.budget,
    currency: source.currency || "INR",
    location: source.location || null,
    fit: source.fit || null,
    fabric: source.fabric || null,
    size: source.size || null,
    bodyProfile: source.bodyProfile && typeof source.bodyProfile === "object"
      ? source.bodyProfile
      : {},
    constraints: Array.isArray(source.constraints) ? source.constraints.slice(0, 12) : [],
    excludedProductNames: [...new Set([
      ...(Array.isArray(previousIntent?.excludedProductNames) ? previousIntent.excludedProductNames : []),
      ...(Array.isArray(source.excludedProductNames) ? source.excludedProductNames : [])
    ].filter(name => typeof name === "string").map(name => name.trim()).filter(Boolean))].slice(0, 10),
    searchQuery: String(source.searchQuery || buildShoppingQuery({ ...fallback, ...source })).slice(0, 300)
  };
}

function isBroadRejection(message) {
  return /\b(?:i\s+)?(?:don't|dont|do not|didn't|didnt)\s+like\s+(?:these|them|the suggestions|the options|any of these)\b|\b(?:none of these|not these|show me something different|something else|different options)\b/i.test(message);
}

function fallbackConversation({ message, history = [], previousIntent = null, previousProducts = [] }) {
  const parsed = parseShoppingIntent(message);
  const prior = previousIntent && typeof previousIntent === "object" ? previousIntent : {};
  const intent = {
    ...prior,
    ...parsed,
    product: parsed.product || prior.product || null,
    colour: parsed.colour || prior.colour || null,
    occasion: parsed.occasion || prior.occasion || null,
    budget: parsed.budget ?? prior.budget ?? null,
    styleGoals: prior.styleGoals || [],
    constraints: prior.constraints || [],
    excludedProductNames: isBroadRejection(message)
      ? previousProducts.map(product => product.name).filter(Boolean).slice(0, 10)
      : (prior.excludedProductNames || []),
    searchQuery: ""
  };
  const hasCoreRequest = Boolean(intent.product || intent.colour || intent.occasion);
  const reply = hasCoreRequest
    ? "I have the basic shopping details. To provide personalized styling and multi-turn recommendations, configure a supported AI provider using GROQ_API_KEY or AI_API_KEY. I can still run the current live product search from the details captured so far."
    : "Tell me the item, occasion, preferred style and budget. You can also add details over multiple messages; I will keep the context during this chat.";
  return {
    reply,
    nextStep: hasCoreRequest ? "search_products" : "ask_question",
    question: hasCoreRequest ? null : "What occasion are you dressing for, and what budget should I keep?",
    intent: normalizeIntent(intent, message, prior),
    aiEnabled: false,
    historyCount: Array.isArray(history) ? history.length : 0
  };
}

export async function runShoppingConversation({
  message,
  history = [],
  previousIntent = null,
  apiKey = process.env.GROQ_API_KEY || process.env.AI_API_KEY,
  baseUrl,
  model,
  previousProducts = [],
  imageAttachments = [],
  fetchImpl = fetch
}) {
  const cleanMessage = String(message || "").trim();
  if (!cleanMessage) {
    const error = new Error("Please tell me what you want to find or design.");
    error.status = 400;
    error.code = "EMPTY_MESSAGE";
    throw error;
  }

  if (!apiKey) {
    const fallback = fallbackConversation({ message: cleanMessage, history, previousIntent, previousProducts });
    return imageAttachments.length
      ? { ...fallback, reply: `${fallback.reply} I received the image, but visual analysis needs a configured Groq API key.` }
      : fallback;
  }

  const configuredProvider = String(process.env.AI_PROVIDER || "").trim().toLowerCase();
  const provider = configuredProvider || (
    process.env.GROQ_API_KEY || String(apiKey).startsWith("gsk_") ? "groq" : "openai"
  );
  const resolvedBaseUrl = (
    baseUrl ||
    process.env.AI_BASE_URL ||
    (provider === "groq" ? "https://api.groq.com/openai/v1" : "https://api.openai.com/v1")
  ).replace(/\/$/, "");
  const resolvedModel = model || process.env.AI_MODEL || (
    provider === "groq" ? "openai/gpt-oss-20b" : DEFAULT_MODEL
  );

  const safeHistory = (Array.isArray(history) ? history : [])
    .filter(item => item && ["user", "assistant"].includes(item.role) && typeof item.content === "string")
    .slice(-MAX_HISTORY_MESSAGES)
    .map(item => ({ role: item.role, content: item.content.slice(0, 2000) }));

  const safePreviousProducts = (Array.isArray(previousProducts) ? previousProducts : [])
    .filter(product => product && typeof product.name === "string")
    .slice(0, 10)
    .map(product => ({ name: product.name.slice(0, 180), brand: String(product.brand || "").slice(0, 80) }));
  const broadRejection = isBroadRejection(cleanMessage);
  const safeImages = (Array.isArray(imageAttachments) ? imageAttachments : []).slice(0, 3);
  if (safeImages.length && provider !== "groq") {
    const error = new Error("Image understanding is currently supported through the Groq provider only.");
    error.status = 400;
    error.code = "IMAGE_PROVIDER_UNSUPPORTED";
    throw error;
  }
  const userContent = [
    { type: "text", text: cleanMessage.slice(0, 4000) },
    ...safeImages.map(image => ({
      type: "image_url",
      image_url: { url: image.dataUrl }
    }))
  ];

  const messages = [
    { role: "system", content: SYSTEM_PROMPT },
    ...(safePreviousProducts.length ? [{
      role: "system",
      content: `Previously shown products (use this context when the user gives feedback; do not repeat rejected items): ${JSON.stringify(safePreviousProducts)}`
    }] : []),
    ...(previousIntent ? [{
      role: "system",
      content: `Previously collected shopping intent (preserve unless user changes it): ${JSON.stringify(previousIntent).slice(0, 3000)}`
    }] : []),
    ...safeHistory,
    { role: "user", content: safeImages.length ? userContent : cleanMessage.slice(0, 4000) }
  ];

  let response;
  try {
    response = await fetchImpl(`${resolvedBaseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: safeImages.length ? "qwen/qwen3.8-27b" : resolvedModel,
        temperature: 0.35,
        response_format: { type: "json_object" },
        messages
      }),
      signal: AbortSignal.timeout(25000)
    });
  } catch {
    const error = new Error("The AI stylist could not be reached. Please try again in a moment.");
    error.status = 502;
    error.code = "AI_PROVIDER_UNAVAILABLE";
    throw error;
  }

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error("The AI provider request failed. Check the AI provider configuration and account quota.");
    error.status = response.status === 429 ? 429 : 502;
    error.code = "AI_PROVIDER_REQUEST_FAILED";
    throw error;
  }

  const result = safeJson(payload.choices?.[0]?.message?.content);
  if (!result || typeof result.reply !== "string") {
    const error = new Error("The AI stylist returned an invalid response. Please try again.");
    error.status = 502;
    error.code = "AI_RESPONSE_INVALID";
    throw error;
  }

  const nextStep = ["ask_question", "search_products", "designer_search"].includes(result.nextStep)
    ? result.nextStep
    : "ask_question";

  return {
    reply: result.reply.slice(0, 1200),
    nextStep,
    question: typeof result.question === "string" ? result.question.slice(0, 400) : null,
    intent: normalizeIntent({
      ...result.intent,
      excludedProductNames: [
        ...(Array.isArray(result.intent.excludedProductNames) ? result.intent.excludedProductNames : []),
        ...(broadRejection ? safePreviousProducts.map(product => product.name) : [])
      ]
    }, cleanMessage, previousIntent),
    aiEnabled: true
  };
}
