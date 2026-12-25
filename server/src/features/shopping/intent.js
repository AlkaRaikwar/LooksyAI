
// Natural-language prompt ko structured shopping intent mein convert karega.

const COLOURS = [
  "black", "white", "blue", "red", "green",
  "pink", "beige", "brown", "navy", "grey", "gray"
];

const OCCASIONS = [
  "business summit",
  "business meeting",
  "interview",
  "office",
  "wedding",
  "party",
  "casual"
];

const firstMatch = (text, values) =>
  values.find(value => text.includes(value)) ?? null;

const parseNumber = value =>
  Number(String(value).replace(/,/g, ""));

export function parseShoppingIntent(message) {
  const originalRequest = String(message ?? "").trim();
  const text = originalRequest.toLowerCase();

  const budgetMatch = text.match(
    /(?:₹|rs\.?\s*)(\d[\d,]*)|\b(?:under|below|within)\s+(?:₹|rs\.?\s*)?(\d[\d,]*)/i
  );

  const quantityMatch = text.match(
    /\b(?:give me|show me|just|top)\s+(\d{1,2})\s+(?:shirts?|products?|options?|items?)\b/i
  );

  const heightMatch = text.match(
    /\b(\d)\s*(?:ft|feet|')\s*(?:(\d{1,2})\s*(?:in|inches|")?)?/i
  );

  const ageMatch = text.match(
    /\b(\d{1,2})\s*(?:years?\s*old|yrs?\s*old)\b/i
  );

  const product = /\bshirts?\b/i.test(text)
    ? "shirt"
    : /\btrousers?\b/i.test(text)
      ? "trousers"
      : /\bjeans?\b/i.test(text)
        ? "jeans"
        : /\bdress(?:es)?\b/i.test(text)
          ? "dress"
          : null;

  const colour = firstMatch(text, COLOURS);
  const occasion = firstMatch(text, OCCASIONS);

  const skinTone = firstMatch(text, [
    "fair", "medium", "olive", "deep", "dark"
  ]);

  const celebrityMatch = text.match(
    /(?:like|similar to|inspired by)\s+([a-z][a-z .'-]{1,40}?)(?:[,.;]|$)/i
  );

  return {
    product,
    colour,
    occasion,

    budget: budgetMatch
      ? parseNumber(budgetMatch[1] || budgetMatch[2])
      : null,

    requestedCount: quantityMatch
      ? Math.min(10, parseNumber(quantityMatch[1]))
      : 5,

    profile: {
      heightFeet: heightMatch
        ? parseNumber(heightMatch[1])
        : null,

      heightInches: heightMatch?.[2]
        ? parseNumber(heightMatch[2])
        : null,

      age: ageMatch
        ? parseNumber(ageMatch[1])
        : null,

      skinTone: skinTone || null
    },

    styleReference: celebrityMatch?.[1]?.trim() || null,
    originalRequest
  };
}

export function buildShoppingQuery(intent) {
  const terms = [
    intent.product === "shirt"
      ? "men's shirt"
      : intent.product,

    intent.colour,

    intent.occasion?.includes("business") ||
    intent.occasion === "office" ||
    intent.occasion === "interview"
      ? "formal"
      : null,

    "India"
  ].filter(Boolean);

  return terms.join(" ");
}
