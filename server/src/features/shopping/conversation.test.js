import test from "node:test";
import assert from "node:assert/strict";
import { runShoppingConversation } from "./conversation.js";

test("fallback conversation extracts basic shopping details without claiming AI is enabled", async () => {
  const result = await runShoppingConversation({
    message: "I want a black dress for office under 3000"
  });

  assert.equal(result.aiEnabled, false);
  assert.equal(result.nextStep, "search_products");
  assert.equal(result.intent.product, "dress");
  assert.equal(result.intent.colour, "black");
  assert.equal(result.intent.budget, 3000);
});

test("AI conversation preserves history and returns structured intent", async () => {
  let requestBody;
  const fetchImpl = async (_url, options) => {
    requestBody = JSON.parse(options.body);
    return {
      ok: true,
      json: async () => ({
        choices: [{
          message: {
            content: JSON.stringify({
              reply: "A tailored black look fits the brief. I will search for options under ₹3,000.",
              nextStep: "search_products",
              question: null,
              intent: {
                product: "dress",
                colour: "black",
                occasion: "business award",
                styleGoals: ["classy", "bold", "structured"],
                budget: 3000,
                currency: "INR",
                searchQuery: "black tailored business award dress India"
              }
            })
          }
        }]
      })
    };
  };

  const result = await runShoppingConversation({
    message: "Make it more structured",
    history: [{ role: "user", content: "I need a black award outfit" }],
    previousIntent: { product: "dress", colour: "black", budget: 3000 },
    apiKey: "test-key",
    fetchImpl
  });

  assert.equal(result.aiEnabled, true);
  assert.equal(result.intent.budget, 3000);
  assert.deepEqual(result.intent.styleGoals, ["classy", "bold", "structured"]);
  assert.equal(requestBody.messages.some(item => item.content.includes("I need a black award outfit")), true);
});

test("empty messages are rejected", async () => {
  await assert.rejects(
    () => runShoppingConversation({ message: "   " }),
    error => error.status === 400 && error.code === "EMPTY_MESSAGE"
  );
});


test("Groq key automatically selects the Groq endpoint and free-tier model", async () => {
  let requestedUrl;
  let requestBody;
  const result = await runShoppingConversation({
    message: "Help me choose a black outfit",
    apiKey: "gsk_test_key",
    fetchImpl: async (url, options) => {
      requestedUrl = url;
      requestBody = JSON.parse(options.body);
      return {
        ok: true,
        json: async () => ({
          choices: [{
            message: {
              content: JSON.stringify({
                reply: "I can help you find a black outfit.",
                nextStep: "search_products",
                question: null,
                intent: { product: "outfit", colour: "black", budget: null }
              })
            }
          }]
        })
      };
    }
  });

  assert.equal(requestedUrl, "https://api.groq.com/openai/v1/chat/completions");
  assert.equal(requestBody.model, "openai/gpt-oss-20b");
  assert.equal(result.aiEnabled, true);
});


test("broad negative feedback excludes previously shown products and preserves shopping intent", async () => {
  const result = await runShoppingConversation({
    message: "I don't like these. Show me something different.",
    previousIntent: {
      product: "dress",
      colour: "black",
      budget: 3000,
      excludedProductNames: ["Previously rejected dress"]
    },
    previousProducts: [
      { name: "Black Satin Evening Dress" },
      { name: "Black Formal Midi Dress" }
    ],
    apiKey: ""
  });

  assert.equal(result.intent.product, "dress");
  assert.equal(result.intent.colour, "black");
  assert.equal(result.intent.budget, 3000);
  assert.deepEqual(result.intent.excludedProductNames, [
    "Previously rejected dress",
    "Black Satin Evening Dress",
    "Black Formal Midi Dress"
  ]);
});

test("AI receives previously shown products and broad rejection exclusions", async () => {
  let requestBody;
  const result = await runShoppingConversation({
    message: "I don't like these",
    previousProducts: [{ name: "Black Satin Evening Dress", brand: "Example" }],
    previousIntent: { product: "dress", budget: 3000 },
    apiKey: "test-key",
    fetchImpl: async (_url, options) => {
      requestBody = JSON.parse(options.body);
      return {
        ok: true,
        json: async () => ({
          choices: [{
            message: {
              content: JSON.stringify({
                reply: "Understood. I will find different options.",
                nextStep: "search_products",
                question: null,
                intent: {
                  product: "dress",
                  budget: 3000,
                  excludedProductNames: []
                }
              })
            }
          }]
        })
      };
    }
  });

  assert.equal(
    requestBody.messages.some(item => item.content.includes("Black Satin Evening Dress")),
    true
  );
  assert.deepEqual(result.intent.excludedProductNames, ["Black Satin Evening Dress"]);
});


test("Groq image attachments use the vision model and multimodal message format", async () => {
  let requestBody;
  const result = await runShoppingConversation({
    message: "Find a similar dress",
    imageAttachments: [{
      type: "image/jpeg",
      dataUrl: "data:image/jpeg;base64,aGVsbG8="
    }],
    apiKey: "gsk_test_key",
    fetchImpl: async (_url, options) => {
      requestBody = JSON.parse(options.body);
      return {
        ok: true,
        json: async () => ({
          choices: [{
            message: {
              content: JSON.stringify({
                reply: "I can use the attached dress as a visual reference.",
                nextStep: "search_products",
                question: null,
                intent: { product: "dress", colour: "black" }
              })
            }
          }]
        })
      };
    }
  });

  const userMessage = requestBody.messages.at(-1);
  assert.equal(requestBody.model, "qwen/qwen3.8-27b");
  assert.equal(Array.isArray(userMessage.content), true);
  assert.equal(userMessage.content[1].type, "image_url");
  assert.equal(userMessage.content[1].image_url.url, "data:image/jpeg;base64,aGVsbG8=");
  assert.equal(result.aiEnabled, true);
});

test("image attachments are rejected for non-Groq providers", async () => {
  await assert.rejects(
    () => runShoppingConversation({
      message: "Find something similar",
      imageAttachments: [{ type: "image/png", dataUrl: "data:image/png;base64,aGVsbG8=" }],
      apiKey: "openai-test-key",
      fetchImpl: async () => { throw new Error("Should not call provider"); }
    }),
    error => error.status === 400 && error.code === "IMAGE_PROVIDER_UNSUPPORTED"
  );
});
