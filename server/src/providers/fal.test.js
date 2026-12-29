import test from "node:test";
import assert from "node:assert/strict";
import { generateLookImage } from "./fal.js";

test("image generation requires a configured fal API key", async () => {
  await assert.rejects(
    () => generateLookImage({ brief: "A formal evening look", apiKey: "" }),
    error => error.status === 503 && error.code === "IMAGE_GENERATION_NOT_CONFIGURED"
  );
});

test("invalid reference photos are rejected before external requests", async () => {
  let called = false;
  await assert.rejects(
    () => generateLookImage({
      brief: "A festive look",
      photoDataUrl: "data:text/plain;base64,aGVsbG8=",
      apiKey: "test-key",
      fetchImpl: async () => { called = true; }
    }),
    error => error.status === 400 && error.code === "INVALID_REFERENCE_PHOTO"
  );
  assert.equal(called, false);
});

test("text-only look generation submits one image and returns the provider result", async () => {
  const calls = [];
  const fetchImpl = async (url, options = {}) => {
    calls.push({ url, options });
    if (url === "https://queue.fal.run/fal-ai/nano-banana-2") {
      return { ok: true, json: async () => ({
        request_id: "request-123",
        status_url: "https://queue.fal.run/fal-ai/nano-banana-2/requests/request-123/status",
        response_url: "https://queue.fal.run/fal-ai/nano-banana-2/requests/request-123"
      }) };
    }
    if (url.endsWith("/requests/request-123/status")) {
      return { ok: true, json: async () => ({ status: "COMPLETED" }) };
    }
    if (url.endsWith("/requests/request-123")) {
      return {
        ok: true,
        json: async () => ({
          images: [{ url: "https://v3b.fal.media/files/b/test/look.png" }],
          description: "A coordinated formal look."
        })
      };
    }
    throw new Error("Unexpected URL: " + url);
  };

  const result = await generateLookImage({
    brief: "A navy wedding guest outfit under ₹5,000",
    profile: { fitPreference: "relaxed" },
    apiKey: "test-key",
    fetchImpl,
    pollIntervalMs: 0
  });

  assert.equal(result.imageUrl, "https://v3b.fal.media/files/b/test/look.png");
  assert.equal(result.provider, "fal.ai");
  assert.equal(result.expiresInSeconds, 3600);
  const submittedBody = JSON.parse(calls[0].options.body);
  assert.equal(submittedBody.num_images, 1);
  assert.equal(submittedBody.resolution, "1K");
  assert.match(submittedBody.prompt, /navy wedding guest outfit/);
  assert.match(submittedBody.prompt, /fitPreference: relaxed/);
  assert.equal(calls[0].options.headers["X-Fal-Store-IO"], "0");
});

test("personal reference photos are uploaded with an expiry and sent to the edit model", async () => {
  const calls = [];
  const fetchImpl = async (url, options = {}) => {
    calls.push({ url, options });
    if (url.includes("/storage/upload/initiate")) {
      return {
        ok: true,
        json: async () => ({
          upload_url: "https://storage.googleapis.com/test-upload/reference",
          file_url: "https://v3b.fal.media/files/b/test/reference.jpg"
        })
      };
    }
    if (url === "https://storage.googleapis.com/test-upload/reference") {
      return { ok: true, json: async () => ({}) };
    }
    if (url === "https://queue.fal.run/fal-ai/nano-banana-2/edit") {
      return { ok: true, json: async () => ({
        request_id: "request-456",
        status_url: "https://queue.fal.run/fal-ai/nano-banana-2/requests/request-456/status",
        response_url: "https://queue.fal.run/fal-ai/nano-banana-2/requests/request-456"
      }) };
    }
    if (url.endsWith("/requests/request-456/status")) {
      return { ok: true, json: async () => ({ status: "COMPLETED" }) };
    }
    if (url.endsWith("/requests/request-456")) {
      return {
        ok: true,
        json: async () => ({ images: [{ url: "https://v3b.fal.media/files/b/test/preview.png" }] })
      };
    }
    throw new Error("Unexpected URL: " + url);
  };

  const result = await generateLookImage({
    brief: "A minimal black party outfit",
    photoDataUrl: "data:image/jpeg;base64,aGVsbG8=",
    apiKey: "test-key",
    fetchImpl,
    pollIntervalMs: 0
  });

  assert.equal(result.imageUrl, "https://v3b.fal.media/files/b/test/preview.png");
  assert.equal(calls.some(call => call.url.includes("/storage/upload/initiate")), true);
  const uploadCall = calls.find(call => call.url === "https://storage.googleapis.com/test-upload/reference");
  assert.equal(uploadCall.options.method, "PUT");
  assert.deepEqual(JSON.parse(uploadCall.options.headers["X-Fal-Object-Lifecycle"]), { expiration_duration_seconds: 3600 });
  const submitCall = calls.find(call => call.url === "https://queue.fal.run/fal-ai/nano-banana-2/edit");
  const body = JSON.parse(submitCall.options.body);
  assert.deepEqual(body.image_urls, ["https://v3b.fal.media/files/b/test/reference.jpg"]);
  assert.match(body.prompt, /preserve their natural facial features/);
  assert.equal(submitCall.options.headers["X-Fal-Store-IO"], "0");
});


test("completed fal requests with a provider error are treated as failed", async () => {
  let resultFetched = false;
  const fetchImpl = async (url) => {
    if (url === "https://queue.fal.run/fal-ai/nano-banana-2") {
      return { ok: true, json: async () => ({
        request_id: "request-failed",
        status_url: "https://queue.fal.run/fal-ai/nano-banana-2/requests/request-failed/status",
        response_url: "https://queue.fal.run/fal-ai/nano-banana-2/requests/request-failed"
      }) };
    }
    if (url.endsWith("/requests/request-failed/status")) {
      return { ok: true, json: async () => ({ status: "COMPLETED", error: "Model rejected the prompt." }) };
    }
    resultFetched = true;
    return { ok: true, json: async () => ({ images: [{ url: "https://v3b.fal.media/files/b/test/should-not-exist.png" }] }) };
  };

  await assert.rejects(
    () => generateLookImage({ brief: "A formal look", apiKey: "test-key", fetchImpl, pollIntervalMs: 0 }),
    error => error.code === "IMAGE_PROVIDER_FAILED"
  );
  assert.equal(resultFetched, false);
});
