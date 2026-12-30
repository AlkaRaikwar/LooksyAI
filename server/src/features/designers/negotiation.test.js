import test from "node:test";
import assert from "node:assert/strict";
import { analyzeDesignerResponse } from "./negotiation.js";

test("extracts only structured quotation fields and preserves unknowns", async () => {
  const result = await analyzeDesignerResponse({
    message: "The outfit will cost Rs 4,800 and take 18 days.",
    brief: "Custom festive suit",
    budget: 5000,
    occasion: "Festive",
    apiKey: "test-key",
    fetchImpl: async (_url, options) => {
      const body = JSON.parse(options.body);
      assert.equal(body.model, "openai/gpt-oss-20b");
      return {
        ok: true,
        json: async () => ({ choices: [{ message: { content: JSON.stringify({
          summary: "₹4,800, 18 days.",
          quotedPriceINR: 4800,
          deliveryDays: 18,
          advanceINR: null,
          includes: ["Stitching"],
          exclusions: [],
          paymentTerms: null,
          quoteValidity: null,
          missingDetails: ["Advance amount", "Fabric inclusions"],
          concerns: [],
          negotiationDraft: "Could you share an itemised quote?"
        }) } }] })
      };
    }
  });
  assert.equal(result.quotedPriceINR, 4800);
  assert.equal(result.deliveryDays, 18);
  assert.equal(result.advanceINR, null);
  assert.deepEqual(result.missingDetails, ["Advance amount", "Fabric inclusions"]);
  assert.equal(result.reviewedByUser, false);
});

test("rejects empty or oversized designer replies", async () => {
  await assert.rejects(
    () => analyzeDesignerResponse({ message: "short", budget: 1000, apiKey: "key" }),
    error => error.code === "INVALID_DESIGNER_RESPONSE"
  );
});

test("requires configured AI credentials", async () => {
  await assert.rejects(
    () => analyzeDesignerResponse({ message: "The quote is Rs 2000.", budget: 3000, apiKey: "" }),
    error => error.code === "DESIGNER_AI_NOT_CONFIGURED"
  );
});
