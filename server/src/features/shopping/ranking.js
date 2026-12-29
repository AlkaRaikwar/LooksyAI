
const containsAny = (value, words) =>
  words.some(word => value.includes(word));

function scoreProduct(product, intent) {
  const text = (
    `${product.name} ${product.description || ""}`
  ).toLowerCase();

  const reasons = [];
  let score = 0;

  if (intent.colour && text.includes(intent.colour)) {
    score += 25;
    reasons.push(`${intent.colour} colour match`);
  }

  if (intent.product && text.includes(intent.product)) {
    score += 15;
    reasons.push(`${intent.product} match`);
  }

  if (
    ["business summit", "business meeting", "office", "interview"]
      .includes(intent.occasion)
  ) {
    if (
      containsAny(text, [
        "formal",
        "office",
        "business",
        "solid",
        "slim fit",
        "regular fit"
      ])
    ) {
      score += 20;
      reasons.push("Suitable formal styling signals");
    }

  } else if (
    intent.occasion &&
    text.includes(intent.occasion)
  ) {
    score += 20;
    reasons.push(`${intent.occasion} occasion match`);
  }

  if (intent.budget && product.price !== null) {
    if (product.price <= intent.budget) {
      score += 15;
      reasons.push("Within budget");
    }
  }

  if (product.rating !== null) {
    score += Math.min(
      10,
      Math.max(0, product.rating / 5 * 10)
    );

    if (product.rating >= 4) {
      reasons.push("Strong listed rating");
    }
  }

  if (product.description || product.material) {
    score += 5;
  }

  return {
    ...product,
    recommendationScore: Math.round(score),
    matchReasons: reasons
  };
}

export function rankProducts(products, intent, limit = 5) {
  const excludedNames = (Array.isArray(intent.excludedProductNames) ? intent.excludedProductNames : [])
    .map(name => String(name).trim().toLowerCase())
    .filter(Boolean);

  return products
    .filter(product => product?.link && product?.name)

    .filter(product => !excludedNames.some(name =>
      product.name.toLowerCase().includes(name) || name.includes(product.name.toLowerCase())
    ))

    .filter(product =>
      !intent.budget ||
      (
        product.price !== null &&
        product.price <= intent.budget
      )
    )

    .map(product => scoreProduct(product, intent))

    .sort((a, b) =>
      b.recommendationScore - a.recommendationScore ||
      (a.price ?? Infinity) - (b.price ?? Infinity)
    )

    .slice(0, Math.min(10, Math.max(1, limit)));
}
