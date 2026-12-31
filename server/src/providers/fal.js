const DEFAULT_IMAGE_MODEL = "fal-ai/nano-banana-2";
const FAL_QUEUE_BASE = "https://queue.fal.run";
const FAL_STORAGE_INIT = "https://rest.fal.ai/storage/upload/initiate?storage_type=fal-cdn-v3";
const MAX_REFERENCE_BYTES = 2 * 1024 * 1024;
const MEDIA_TTL_SECONDS = 60 * 60;

function httpError(message, status = 502, code = "IMAGE_PROVIDER_FAILED") {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  return error;
}

function parseImageDataUrl(dataUrl) {
  if (typeof dataUrl !== "string") {
    throw httpError("The reference photo is invalid.", 400, "INVALID_REFERENCE_PHOTO");
  }

  const match = dataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    throw httpError("Use a JPG, PNG or WEBP reference photo.", 400, "INVALID_REFERENCE_PHOTO");
  }

  const buffer = Buffer.from(match[2], "base64");
  if (!buffer.length || buffer.length > MAX_REFERENCE_BYTES) {
    throw httpError("The reference photo must be 2 MB or smaller.", 400, "INVALID_REFERENCE_PHOTO");
  }

  return {
    buffer,
    contentType: match[1],
    extension: match[1].split("/")[1].replace("jpeg", "jpg")
  };
}

function buildPrompt({ brief, profile = {}, refinement = "", hasReferencePhoto }) {
  const profileLines = Object.entries(profile)
    .filter(([, value]) => typeof value === "string" && value.trim())
    .map(([key, value]) => key + ": " + value.trim().slice(0, 180));

  return [
    "Create one premium, photorealistic, full-body fashion styling concept image.",
    "User's styling brief: " + brief.trim().slice(0, 2000),
    profileLines.length ? "Optional user-provided preferences:\n" + profileLines.join("\n") : "",
    refinement.trim() ? "Requested refinement to the previous concept: " + refinement.trim().slice(0, 600) + ". Keep every other approved preference unchanged." : "",
    hasReferencePhoto
      ? "Use the supplied person photo as the identity reference. Keep the same person recognisable and preserve their natural facial features, hairstyle, skin tone, body proportions and general appearance. Change the outfit and styling only. Do not infer measurements or alter the person's body."
      : "Show the proposed outfit on one realistic fashion model. Do not imply that this model is the user.",
    "Style the complete head-to-toe look: main outfit, coordinated footwear, bag and suitable accessories or jewellery where appropriate to the occasion. Make the outfit coherent, wearable and faithful to the stated budget and preferences.",
    "Use a natural full-length pose, realistic garment construction and fabric texture, tasteful editorial lighting and a clean uncluttered background.",
    "Return exactly one image. No collage, split panels, moodboard, text, captions, watermarks, logos, extra people or product grids.",
    "This is a visual styling concept, not a guarantee of exact garment fit, body measurements or purchasable product availability."
  ].filter(Boolean).join("\n\n");
}

async function readJson(response) {
  return response.json().catch(() => ({}));
}

function providerErrorSummary(payload) {
  if (typeof payload === "string") return payload.slice(0, 500);
  if (!payload || typeof payload !== "object") return "No provider error details returned.";
  const summary = {
    detail: payload.detail,
    error: payload.error,
    message: payload.message,
    code: payload.code,
    type: payload.type
  };
  return Object.fromEntries(Object.entries(summary).filter(([, value]) =>
    typeof value === "string" || typeof value === "number"
  ));
}

function trustedQueueUrl(candidate, fallback) {
  if (!candidate) return fallback;
  try {
    const parsed = new URL(candidate);
    const expected = new URL(fallback);
    if (
      parsed.origin !== FAL_QUEUE_BASE ||
      parsed.pathname !== expected.pathname ||
      parsed.username ||
      parsed.password ||
      parsed.search ||
      parsed.hash
    ) {
      throw httpError("The image provider returned an invalid queue URL.");
    }
    return parsed.toString();
  } catch (error) {
    if (error.status) throw error;
    throw httpError("The image provider returned an invalid queue URL.");
  }
}

function trustedUploadUrl(candidate) {
  try {
    const parsed = new URL(candidate);
    const allowedHosts = ["storage.googleapis.com", "amazonaws.com", "r2.cloudflarestorage.com", "fal.media"];
    const allowed = allowedHosts.some(host => parsed.hostname === host || parsed.hostname.endsWith("." + host));
    if (parsed.protocol !== "https:" || !allowed || parsed.username || parsed.password || parsed.port) {
      throw httpError("The image provider returned an invalid upload URL.");
    }
    return parsed.toString();
  } catch (error) {
    if (error.status) throw error;
    throw httpError("The image provider returned an invalid upload URL.");
  }
}

function trustedMediaUrl(candidate) {
  try {
    const parsed = new URL(candidate);
    const allowed = parsed.hostname === "storage.googleapis.com" ||
      parsed.hostname === "fal.media" ||
      parsed.hostname.endsWith(".fal.media");
    if (parsed.protocol !== "https:" || !allowed || parsed.username || parsed.password || parsed.port) {
      throw httpError("The image provider returned an invalid media URL.");
    }
    return parsed.toString();
  } catch (error) {
    if (error.status) throw error;
    throw httpError("The image provider returned an invalid media URL.");
  }
}

async function uploadReferencePhoto({ apiKey, photoDataUrl, fetchImpl }) {
  const photo = parseImageDataUrl(photoDataUrl);
  const fileName = "looksy-reference-" + Date.now() + "." + photo.extension;
  const lifecycle = JSON.stringify({ expiration_duration_seconds: MEDIA_TTL_SECONDS });

  let initiateResponse;
  try {
    initiateResponse = await fetchImpl(FAL_STORAGE_INIT, {
      method: "POST",
      headers: {
        Authorization: "Key " + apiKey,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        content_type: photo.contentType,
        file_name: fileName
      }),
      signal: AbortSignal.timeout(20000)
    });
  } catch {
    throw httpError("The image provider could not accept the reference photo.");
  }

  const uploadInfo = await readJson(initiateResponse);
  if (!initiateResponse.ok || !uploadInfo.upload_url || !uploadInfo.file_url) {
    console.error("[fal] reference upload initialization rejected", {
      status: initiateResponse.status,
      details: providerErrorSummary(uploadInfo)
    });
    throw httpError("The reference photo could not be uploaded to the image provider.");
  }
  const uploadUrl = trustedUploadUrl(uploadInfo.upload_url);
  const fileUrl = trustedMediaUrl(uploadInfo.file_url);

  let uploadResponse;
  try {
    uploadResponse = await fetchImpl(uploadUrl, {
      method: "PUT",
      headers: {
        "Content-Type": photo.contentType,
        "X-Fal-Object-Lifecycle": lifecycle
      },
      body: photo.buffer,
      redirect: "error",
      signal: AbortSignal.timeout(20000)
    });
  } catch {
    throw httpError("The reference photo upload failed. Please try again.");
  }

  if (!uploadResponse.ok) {
    console.error("[fal] reference photo PUT failed", {
      status: uploadResponse.status,
      statusText: uploadResponse.statusText
    });
    throw httpError("The reference photo upload failed. Please try again.");
  }

  return fileUrl;
}

export async function generateLookImage({
  brief,
  profile = {},
  refinement = "",
  photoDataUrl = null,
  apiKey = process.env.FAL_KEY,
  model = process.env.FAL_IMAGE_MODEL || DEFAULT_IMAGE_MODEL,
  fetchImpl = fetch,
  pollIntervalMs = 2000,
  maxPolls = 60
}) {
  if (!apiKey) {
    throw httpError(
      "Image generation is not configured yet. Add FAL_KEY to the backend environment.",
      503,
      "IMAGE_GENERATION_NOT_CONFIGURED"
    );
  }

  const baseModel = String(model || DEFAULT_IMAGE_MODEL).trim().replace(/\/edit$/, "");
  if (!/^[a-z0-9][a-z0-9./_-]{2,120}$/i.test(baseModel)) {
    throw httpError("The configured image model is invalid.", 500, "IMAGE_MODEL_CONFIGURATION_INVALID");
  }

  const referenceUrl = photoDataUrl
    ? await uploadReferencePhoto({ apiKey, photoDataUrl, fetchImpl })
    : null;
  const endpoint = referenceUrl ? baseModel + "/edit" : baseModel;
  const lifecycle = JSON.stringify({ expiration_duration_seconds: MEDIA_TTL_SECONDS });
  const input = {
    prompt: buildPrompt({ brief, profile, refinement, hasReferencePhoto: Boolean(referenceUrl) }),
    num_images: 1,
    aspect_ratio: "3:4",
    resolution: "1K",
    output_format: "png",
    limit_generations: true
  };
  if (referenceUrl) input.image_urls = [referenceUrl];

  let submitResponse;
  try {
    submitResponse = await fetchImpl(FAL_QUEUE_BASE + "/" + endpoint, {
      method: "POST",
      headers: {
        Authorization: "Key " + apiKey,
        "Content-Type": "application/json",
        "X-Fal-Store-IO": "0",
        "X-Fal-Object-Lifecycle-Preference": lifecycle
      },
      body: JSON.stringify(input),
      signal: AbortSignal.timeout(30000)
    });
  } catch {
    throw httpError("The image generation service could not be reached. Please try again.");
  }

  const submitted = await readJson(submitResponse);
  if (!submitResponse.ok || !submitted.request_id) {
    console.error("[fal] image generation submission rejected", {
      model: endpoint,
      status: submitResponse.status,
      details: providerErrorSummary(submitted)
    });
    throw httpError("The image generation request could not be started.");
  }

  const requestPath = "/" + endpoint + "/requests/" + encodeURIComponent(submitted.request_id);
  let statusUrl = trustedQueueUrl(
    submitted.status_url,
    FAL_QUEUE_BASE + requestPath + "/status"
  );
  let responseUrl = trustedQueueUrl(
    submitted.response_url,
    FAL_QUEUE_BASE + requestPath
  );

  let completed = false;
  for (let attempt = 0; attempt < maxPolls; attempt += 1) {
    let statusResponse;
    try {
      statusResponse = await fetchImpl(statusUrl, {
        headers: { Authorization: "Key " + apiKey },
        redirect: "error",
        signal: AbortSignal.timeout(15000)
      });
    } catch {
      throw httpError("Could not check image generation progress. Please try again.");
    }

    const status = await readJson(statusResponse);
    if (!statusResponse.ok) {
      throw httpError("Could not check image generation progress. Please try again.");
    }
    if (status.error) {
      throw httpError("The image model could not create this look. Try adjusting the brief.");
    }
    if (status.response_url) {
      responseUrl = trustedQueueUrl(status.response_url, responseUrl);
    }
    if (status.status === "COMPLETED") {
      completed = true;
      break;
    }
    if (attempt < maxPolls - 1) {
      await new Promise(resolve => setTimeout(resolve, pollIntervalMs));
    }
  }

  if (!completed) {
    throw httpError("Image generation is taking longer than expected. Please try again.");
  }

  let resultResponse;
  try {
    resultResponse = await fetchImpl(responseUrl, {
      headers: {
        Authorization: "Key " + apiKey,
        "X-Fal-Store-IO": "0"
      },
      redirect: "error",
      signal: AbortSignal.timeout(20000)
    });
  } catch {
    throw httpError("The generated look could not be retrieved. Please try again.");
  }

  const result = await readJson(resultResponse);
  const rawImageUrl = result.images?.[0]?.url;
  if (!resultResponse.ok || typeof rawImageUrl !== "string") {
    throw httpError("The image model did not return a usable preview. Please try again.");
  }
  const imageUrl = trustedMediaUrl(rawImageUrl);

  return {
    imageUrl,
    description: typeof result.description === "string" ? result.description.slice(0, 600) : "",
    provider: "fal.ai",
    model: baseModel,
    requestId: submitted.request_id,
    expiresInSeconds: MEDIA_TTL_SECONDS
  };
}
