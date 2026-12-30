import test from "node:test";
import assert from "node:assert/strict";
import { normalizeDesigner, searchLocalDesigners } from "../../providers/serpapi-designers.js";

test("normalizes public business contact fields without inventing missing data", () => {
  const designer = normalizeDesigner({
    title: "Studio A",
    address: "MI Road, Jaipur",
    phone: "+91 98765 43210",
    website: "https://studio.example",
    rating: 4.4,
    reviews: 35,
    place_id: "place-1"
  });
  assert.equal(designer.name, "Studio A");
  assert.equal(designer.phone, "+91 98765 43210");
  assert.equal(designer.rating, 4.4);
  assert.equal(designer.website, "https://studio.example");
  assert.equal(normalizeDesigner({ title: "No address" }), null);
  assert.equal(normalizeDesigner({ title: "No contact", address: "Jaipur" }).phone, null);
});

test("searches Google Maps results and deduplicates by place ID", async () => {
  let requestedUrl;
  const result = await searchLocalDesigners({
    query: "custom clothing designer",
    location: "Jaipur",
    apiKey: "serp_test",
    fetchImpl: async url => {
      requestedUrl = new URL(url);
      return { ok: true, json: async () => ({ local_results: [
        { title: "Studio A", address: "Jaipur", place_id: "p1", phone: "123" },
        { title: "Studio A duplicate", address: "Jaipur", place_id: "p1", phone: "123" },
        { title: "No address" }
      ] }) };
    }
  });
  assert.equal(requestedUrl.searchParams.get("engine"), "google_maps");
  assert.equal(result.designers.length, 1);
  assert.equal(result.designers[0].phone, "123");
});

test("requires SerpApi key for live designer discovery", async () => {
  await assert.rejects(
    () => searchLocalDesigners({ query: "designer", location: "Jaipur", apiKey: "" }),
    error => error.code === "DESIGNER_SEARCH_NOT_CONFIGURED"
  );
});
