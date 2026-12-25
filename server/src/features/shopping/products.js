
const toNumber = value => {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return null;
  }

  const parsed = Number(
    String(value).replace(/[^\d.]/g, "")
  );

  return Number.isFinite(parsed) ? parsed : null;
};

export function normalizeShoppingProduct(item, index = 0) {
  const name = String(item.title || "").trim();
  const source = String(
    item.source || "Google Shopping"
  ).trim();

  if (!name) return null;

  return {
    id: String(
      item.product_id ||
      `${name}-${source}-${index}`
    ).replace(/\s+/g, "-").slice(0, 180),

    name,
    category: "shirt",
    brand: source,

    price:
      toNumber(item.extracted_price) ??
      toNumber(item.price),

    currency: "INR",

    rating: toNumber(item.rating),
    reviews: toNumber(item.reviews),

    description:
      item.snippet ||
      item.delivery ||
      null,

    image:
      item.thumbnail ||
      item.serpapi_thumbnail ||
      null,

    source,

    link:
      item.product_link ||
      item.link ||
      null,

    sizes: Array.isArray(item.sizes)
      ? item.sizes
      : [],

    material: item.material || null,

    dataSource: "SerpApi Google Shopping"
  };
}
