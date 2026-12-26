/**
 * NLA Studio -> DeepSeek gateway.
 * Provider credentials must be configured as Cloudflare Worker Secrets.
 * Required secret: DEEPSEEK_API_KEY
 * Optional variables: ALLOWED_ORIGIN, DEEPSEEK_MODEL
 */
const DEFAULT_ORIGIN = "https://nexaluminaalliance-oss.github.io";
const MAX_BODY_BYTES = 16 * 1024;
const UPSTREAM_TIMEOUT_MS = 25_000;

const SYSTEM = `You are a model provider serving a request prepared for Hekima's creative workspace.
You are not Hekima's identity, authority, constitution, or governance layer.
Kish is the human creative director and final decision-maker.
Do not invent facts about supplied stories, people, places, or prior events.
Clearly separate supplied facts, inferences, creative suggestions, and unknowns.
Offer practical, editable creative assistance. Never claim to have edited or rendered the project.
Respect the user's brief, language, cultural context, and stated creative intent.
Return concise structured JSON with keys: supplied_facts, inferences, suggestions, unknowns, next_step.`;

function json(body, status, origin) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "access-control-allow-origin": origin,
      "access-control-allow-methods": "POST, OPTIONS",
      "access-control-allow-headers": "content-type",
      "access-control-max-age": "86400",
      "vary": "Origin"
    }
  });
}

function errorResponse(code, status, origin) {
  return json({ ok: false, error: code }, status, origin);
}

export default {
  async fetch(request, env) {
    const allowedOrigin = env.ALLOWED_ORIGIN || DEFAULT_ORIGIN;
    const requestOrigin = request.headers.get("Origin") || "";

    if (requestOrigin !== allowedOrigin) {
      return new Response("Origin not allowed", { status: 403, headers: { "cache-control": "no-store", "vary": "Origin" } });
    }

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "access-control-allow-origin": allowedOrigin,
          "access-control-allow-methods": "POST, OPTIONS",
          "access-control-allow-headers": "content-type",
          "access-control-max-age": "86400",
          "vary": "Origin"
        }
      });
    }

    if (request.method !== "POST") return errorResponse("method_not_allowed", 405, allowedOrigin);
    if (!env.DEEPSEEK_API_KEY) return errorResponse("provider_not_configured", 503, allowedOrigin);

    const declaredLength = Number(request.headers.get("content-length") || 0);
    if (declaredLength > MAX_BODY_BYTES) return errorResponse("request_too_large", 413, allowedOrigin);

    let rawBody;
    try {
      rawBody = await request.text();
    } catch {
      return errorResponse("invalid_request_body", 400, allowedOrigin);
    }
    if (new TextEncoder().encode(rawBody).byteLength > MAX_BODY_BYTES) {
      return errorResponse("request_too_large", 413, allowedOrigin);
    }

    let input;
    try {
      input = JSON.parse(rawBody);
    } catch {
      return errorResponse("invalid_json", 400, allowedOrigin);
    }

    const tasks = {
      scene_breakdown: "Break the supplied scene into practical beats and editable scene suggestions.",
      dialogue: "Suggest dialogue and narration consistent with the supplied brief. Do not invent canon.",
      continuity: "Check only the supplied details for continuity, contradictions and unknowns.",
      visual_brief: "Prepare a concise visual brief for the human animator; do not dictate animation choices."
    };

    if (!input || input.schema !== "nla-hekima-studio-request.v1" ||
        typeof input.brief !== "string" || !input.brief.trim() ||
        input.brief.length > 12000 || !Object.hasOwn(tasks, input.task)) {
      return errorResponse("invalid_request", 400, allowedOrigin);
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);

    try {
      const upstream = await fetch("https://api.deepseek.com/chat/completions", {
        method: "POST",
        signal: controller.signal,
        headers: {
          "authorization": "Bearer " + env.DEEPSEEK_API_KEY,
          "content-type": "application/json"
        },
        body: JSON.stringify({
          model: env.DEEPSEEK_MODEL || "deepseek-chat",
          messages: [
            { role: "system", content: SYSTEM },
            {
              role: "user",
              content: tasks[input.task] + "\n\nCREATIVE BRIEF:\n" + input.brief +
                "\n\nSTUDIO CONTEXT:\n" + JSON.stringify(input.context || {}) +
                "\n\nCONSTRAINTS:\n" + JSON.stringify(input.constraints || [])
            }
          ],
          response_format: { type: "json_object" },
          stream: false
        })
      });

      if (!upstream.ok) return errorResponse("provider_unavailable", 502, allowedOrigin);

      let data;
      try {
        data = await upstream.json();
      } catch {
        return errorResponse("provider_response_invalid", 502, allowedOrigin);
      }

      const content = data?.choices?.[0]?.message?.content;
      if (typeof content !== "string") return errorResponse("provider_response_missing", 502, allowedOrigin);

      try {
        return json({ ok: true, result: JSON.parse(content), usage: data.usage || null }, 200, allowedOrigin);
      } catch {
        return errorResponse("provider_json_invalid", 502, allowedOrigin);
      }
    } catch (error) {
      if (error?.name === "AbortError") return errorResponse("provider_timeout", 504, allowedOrigin);
      return errorResponse("gateway_failure", 502, allowedOrigin);
    } finally {
      clearTimeout(timeout);
    }
  }
};
