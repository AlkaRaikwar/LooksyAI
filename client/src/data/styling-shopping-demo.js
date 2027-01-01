const retailerSearchUrl = (platform, query) => {
  const q = encodeURIComponent(query);
  const urls = {
    Amazon: `https://www.amazon.in/s?k=${q}`,
    Myntra: `https://www.myntra.com/${q.replace(/%20/g, "-")}`,
    Flipkart: `https://www.flipkart.com/search?q=${q}`,
    Meesho: `https://www.meesho.com/search?q=${q}`
  };
  return urls[platform];
};

const catalogue = [
  {
    key: "jacket", name: "Black biker jacket", budgetAllocation: 1800,
    products: [
      ["Myntra", "Roadster Women Black Faux Leather Biker Jacket", 1699, 4.2, "Good", 96, "Clean biker silhouette; strong colour and style match"],
      ["Amazon", "Ketch Women Black PU Leather Moto Jacket", 1899, 4.1, "Good", 94, "Similar lapel, zip and fitted shape"],
      ["Flipkart", "Tokyo Talkies Black Solid Biker Jacket", 1499, 3.9, "Value", 89, "Budget-friendly alternative; check fabric finish"],
      ["Meesho", "Women Black Faux Leather Zip Jacket", 899, 3.7, "Entry", 82, "Lowest-cost lookalike; material quality may vary"]
    ]
  },
  {
    key: "top", name: "Black-and-white striped top", budgetAllocation: 650,
    products: [
      ["Myntra", "DressBerry Black & White Striped Slim Fit Top", 599, 4.3, "Good", 97, "Closest stripe pattern and neckline"],
      ["Amazon", "Symbol Women Striped Crew Neck T-Shirt", 699, 4.2, "Good", 93, "Soft everyday knit; similar monochrome palette"],
      ["Flipkart", "SASSAFRAS Striped Casual Top", 549, 4.0, "Value", 91, "Good colour match and fitted profile"],
      ["Meesho", "Women Black White Striped Ribbed Top", 299, 3.8, "Entry", 84, "Low-cost basic; inspect size chart"]
    ]
  },
  {
    key: "shorts", name: "Light-wash distressed denim shorts", budgetAllocation: 900,
    products: [
      ["Myntra", "Tokyo Talkies Light Blue High-Rise Denim Shorts", 799, 4.2, "Good", 97, "Light wash and high-rise proportion match"],
      ["Amazon", "Miss Chase Women Distressed Denim Shorts", 999, 4.1, "Good", 95, "Distressed hem and light blue denim"],
      ["Flipkart", "SASSAFRAS Women High-Rise Denim Shorts", 749, 4.0, "Value", 91, "Similar silhouette at a lower price"],
      ["Meesho", "Women Light Blue Ripped Denim Shorts", 449, 3.7, "Entry", 83, "Budget alternative; verify denim weight"]
    ]
  },
  {
    key: "boots", name: "Black knee-high boots", budgetAllocation: 1600,
    products: [
      ["Myntra", "DressBerry Women Black Knee-High Boots", 1599, 4.2, "Good", 98, "Best shaft height and sleek black finish"],
      ["Amazon", "Shoetopia Women Black Long Boots", 1799, 4.1, "Good", 95, "Similar tall profile; slightly above budget share"],
      ["Flipkart", "Kraasa Women Black Long Boots", 1399, 3.9, "Value", 90, "Similar silhouette and price"],
      ["Meesho", "Women Black Knee Length Fashion Boots", 799, 3.7, "Entry", 82, "Lower-cost option; comfort and sole quality may vary"]
    ]
  },
  {
    key: "jewellery", name: "Subtle silver jewellery", budgetAllocation: 500,
    products: [
      ["Myntra", "Accessorize Silver-Toned Minimal Hoop Earrings", 399, 4.4, "Good", 98, "Minimal silver finish matches the reference accessories"],
      ["Amazon", "Shining Diva Silver Plated Layered Necklace", 449, 4.2, "Good", 95, "Delicate layered styling"],
      ["Flipkart", "Yellow Chimes Silver-Toned Hoop & Chain Set", 349, 4.0, "Value", 91, "Coordinated accessory set"],
      ["Meesho", "Minimal Silver-Tone Hoop Earrings Set", 149, 3.8, "Entry", 84, "Affordable accent; plating durability varies"]
    ]
  }
];

export function buildStylingShoppingDemo(totalBudget = 5000) {
  const budget = Math.max(1, Number(totalBudget) || 5000);
  const components = catalogue.map((component) => ({
    key: component.key,
    name: component.name,
    budgetAllocation: component.budgetAllocation,
    status: "found",
    resultCount: component.products.length,
    products: component.products.map(([source, name, price, rating, qualityLabel, matchScore, reason], index) => ({
      id: `demo-${component.key}-${index + 1}`,
      name,
      category: component.key,
      brand: source,
      source,
      price,
      currency: "INR",
      rating,
      reviews: 120 + index * 73,
      qualityLabel,
      matchScore,
      recommended: index === 0,
      matchReasons: [reason],
      description: "Illustrative demo catalogue item; not a verified live retailer listing.",
      image: null,
      link: retailerSearchUrl(source, name),
      dataSource: "LooksyAI demo catalogue"
    }))
  }));

  const selected = components.map((component) => component.products
    .slice()
    .sort((a, b) => (b.matchScore * 0.55 + (a.price / 2000) * -10) - (a.matchScore * 0.55 + (b.price / 2000) * -10))[0]);
  const selectedTotal = selected.reduce((sum, product) => sum + product.price, 0);
  const withinBudget = selectedTotal <= budget;

  return {
    status: "completed",
    demo: true,
    provider: "LooksyAI sample multi-platform catalogue",
    currency: "INR",
    totalBudget: budget,
    matchedComponents: components.length,
    componentCount: components.length,
    recommendedTotal: selectedTotal,
    withinBudget,
    recommendationNote: withinBudget
      ? "Best-balance sample combination based on visual match, indicative quality and price."
      : "The closest-match sample combination exceeds the entered budget. Compare lower-cost platform alternatives below.",
    disclaimer: "All products, prices, ratings, quality labels and match scores are fictional illustrative demo data. Retailer search links open platform search pages; availability has not been checked.",
    components
  };
}


const reportOrder = ["jacket", "top", "shorts", "jewellery", "boots"];
const qualityScore = (label) => ({ Premium: 100, Good: 88, Value: 76, Entry: 60 }[label] || 70);
const productScore = (product) =>
  product.matchScore * 0.55 +
  qualityScore(product.qualityLabel) * 0.25 +
  (Number(product.rating) / 5) * 100 * 0.20;

export function buildFinalOutfitReport(shopping) {
  if (!shopping?.components?.length) return [];
  const ordered = reportOrder
    .map((key) => shopping.components.find((item) => item.key === key))
    .filter((item) => item?.products?.length);

  if (!ordered.length) return [];
  let combinations = [{ products: [], scoreTotal: 0, total: 0 }];
  for (const component of ordered) {
    const next = [];
    for (const combo of combinations) {
      for (const product of component.products) {
        if (product.price == null) continue;
        next.push({
          products: [...combo.products, { ...product, componentName: component.name }],
          scoreTotal: combo.scoreTotal + productScore(product),
          total: combo.total + Number(product.price)
        });
      }
    }
    combinations = next;
  }
  return combinations
    .map((combo) => ({
      ...combo,
      score: Math.round(combo.scoreTotal / combo.products.length),
      withinBudget: combo.total <= Number(shopping.totalBudget)
    }))
    .sort((a, b) =>
      Number(b.withinBudget) - Number(a.withinBudget) ||
      b.score - a.score ||
      a.total - b.total
    )
    .slice(0, 3)
    .map((combo, index) => ({
      ...combo,
      rank: index + 1,
      title: ["Most Accurate", "2nd Most Accurate", "3rd Most Accurate"][index],
      remaining: Number(shopping.totalBudget) - combo.total
    }));
}
