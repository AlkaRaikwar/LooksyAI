import test from "node:test";
import assert from "node:assert/strict";
import { searchApprovedOutfit } from "./outfit-agent.js";

const planResponse = components => ({
  ok: true,
  json: async () => ({ choices: [{ message: { content: JSON.stringify({ components }) } }] })
});

test("breaks an approved look into bounded components and searches live listings", async () => {
  const calls = [];
  const result = await searchApprovedOutfit({
    brief: "Elegant wedding guest outfit, jewel tones",
    profile: { occasion: "Wedding", colour: "emerald" },
    budget: 5000,
    apiKey: "gsk_test",
    shoppingApiKey: "serp_test",
    fetchImpl: async () => planResponse([
      { key: "dress", name: "Main outfit", searchQuery: "emerald formal dress India", budgetAllocation: 3000 },
      { key: "shoes", name: "Footwear", searchQuery: "gold block heels India", budgetAllocation: 1200 },
      { key: "bag", name: "Bag", searchQuery: "gold clutch bag India", budgetAllocation: 1000 }
    ]),
    searchImpl: async ({ query }) => {
      calls.push(query);
      return { searchId: "test", products: [{ title: query, source: "Seller", extracted_price: 900, product_link: "https://shop.example/item" }] };
    }
  });

  assert.equal(result.componentCount, 3);
  assert.equal(result.matchedComponents, 3);
  assert.equal(result.recommendedTotal, 2700);
  assert.equal(result.withinBudget, true);
  assert.equal(calls.length, 3);
  assert.ok(result.components.reduce((sum, item) => sum + item.budgetAllocation, 0) <= result.totalBudget);
  assert.ok(result.components.every(item => item.products.every(product => product.price <= item.budgetAllocation)));
});

test("rejects invalid budgets before calling providers", async () => {
  await assert.rejects(
    () => searchApprovedOutfit({ brief: "Look", budget: 0, apiKey: "key", shoppingApiKey: "key" }),
    error => error.code === "INVALID_OUTFIT_BUDGET"
  );
});

test("rejects an AI plan with no components", async () => {
  await assert.rejects(
    () => searchApprovedOutfit({
      brief: "Look", budget: 2000, apiKey: "key", shoppingApiKey: "key",
      fetchImpl: async () => planResponse([])
    }),
    error => error.code === "OUTFIT_COMPONENTS_EMPTY"
  );
});

test("uses the approved image only when supplied and accepts only fal media hosts", async () => {
  let request;
  await searchApprovedOutfit({
    brief: "A complete party look",
    budget: 3000,
    imageUrl: "https://fal.media/files/look.png",
    apiKey: "gsk_test",
    shoppingApiKey: "serp_test",
    fetchImpl: async (_url, options) => {
      request = JSON.parse(options.body);
      return planResponse([{ key: "dress", name: "Dress", searchQuery: "party dress India", budgetAllocation: 3000 }]);
    },
    searchImpl: async () => ({ products: [] })
  });
  assert.equal(request.model, "qwen/qwen3.8-27b");
  assert.equal(request.messages[1].content[1].image_url.url, "https://fal.media/files/look.png");

  await assert.rejects(
    () => searchApprovedOutfit({
      brief: "Look", budget: 1000, imageUrl: "https://attacker.example/image.png",
      apiKey: "key", shoppingApiKey: "key",
      fetchImpl: async () => { throw new Error("Must reject before model request"); }
    }),
    error => error.code === "INVALID_OUTFIT_REQUEST"
  );
});
