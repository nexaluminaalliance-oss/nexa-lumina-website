/**
 * NLA Studio -> Sunbird AI Gikuyu transcription proxy.
 * Deploy as a separate Cloudflare Worker.
 * Required secret: SUNBIRD_API_TOKEN
 * Required variable: ALLOWED_ORIGIN=https://nexaluminaalliance-oss.github.io
 * Optional Cloudflare Rate Limiting binding: TRANSCRIBE_LIMITER
 */
const DEFAULT_ORIGIN = "https://nexaluminaalliance-oss.github.io";
const MAX_AUDIO_BYTES = 20 * 1024 * 1024;
const MAX_REQUEST_BYTES = MAX_AUDIO_BYTES + 128 * 1024;
const UPSTREAM = "https://api.sunbird.ai/tasks/audio/transcriptions";

async function readBodyLimited(request, maxBytes) {
  if (!request.body) return new Uint8Array();
  const reader = request.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) { await reader.cancel(); throw new Error('request_too_large'); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const body = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { body.set(chunk, offset); offset += chunk.byteLength; }
  return body;
}
function json(body, status, origin) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "access-control-allow-origin": origin,
      "access-control-allow-methods": "POST, OPTIONS",
      "access-control-allow-headers": "content-type",
      "vary": "Origin",
      "x-content-type-options": "nosniff"
    }
  });
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const allowed = env.ALLOWED_ORIGIN || DEFAULT_ORIGIN;
    if (origin !== allowed) return new Response("Origin not allowed", { status: 403 });
    if (new URL(request.url).pathname !== "/transcribe") return json({ error: "not_found" }, 404, allowed);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: {
        "access-control-allow-origin": allowed,
        "access-control-allow-methods": "POST, OPTIONS",
        "access-control-allow-headers": "content-type",
        "access-control-max-age": "86400",
        "vary": "Origin"
      }});
    }
    if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405, allowed);
    if (!env.SUNBIRD_API_TOKEN) return json({ error: "provider_not_configured", message: "Transcription provider is not configured." }, 503, allowed);

    const length = Number(request.headers.get("Content-Length") || 0);
    if (length && length > MAX_REQUEST_BYTES) return json({ error: "request_too_large", message: "Audio must be 20 MB or smaller." }, 413, allowed);

    if (env.TRANSCRIBE_LIMITER) {
      const ip = request.headers.get("CF-Connecting-IP") || "unknown";
      const limit = await env.TRANSCRIBE_LIMITER.limit({ key: ip });
      if (!limit.success) return json({ error: "rate_limited", message: "Too many transcription requests. Please wait and try again." }, 429, allowed);
    }

    let form;
    try {
      const body = await readBodyLimited(request, MAX_REQUEST_BYTES);
      const forwardedHeaders = new Headers(request.headers);
      forwardedHeaders.delete('content-length');
      const boundedRequest = new Request(request.url, { method: 'POST', headers: forwardedHeaders, body });
      form = await boundedRequest.formData();
    } catch (error) {
      if (error?.message === 'request_too_large') return json({ error: 'request_too_large', message: 'Audio must be 20 MB or smaller.' }, 413, allowed);
      return json({ error: 'invalid_multipart', message: 'Send an audio file as multipart form data.' }, 400, allowed);
    }

    const audio = form.get("audio");
    if (!(audio instanceof File) || audio.size < 1) return json({ error: "audio_required", message: "Choose an audio file." }, 400, allowed);
    if (audio.size > MAX_AUDIO_BYTES) return json({ error: "audio_too_large", message: "Audio must be 20 MB or smaller." }, 413, allowed);

    const name = (audio.name || "").toLowerCase();
    const type = (audio.type || "").toLowerCase();
    const validType = ["audio/mpeg", "audio/mp3", "audio/wav", "audio/x-wav", "audio/wave", "audio/mp4", "audio/ogg", "audio/webm"].includes(type);
    const validExt = /\.(mp3|wav|m4a|ogg|webm)$/i.test(name);
    if (!validType && !validExt) return json({ error: "unsupported_audio", message: "Use an MP3, WAV, M4A, OGG or WebM audio file." }, 415, allowed);

    const upstreamForm = new FormData();
    upstreamForm.append("audio", audio, audio.name || "recording");
    upstreamForm.append("language", "kik");
    upstreamForm.append("timestamps", "true");

    let upstream;
    try {
      upstream = await fetch(UPSTREAM, {
        method: "POST",
        headers: { "Authorization": "Bearer " + env.SUNBIRD_API_TOKEN, "Accept": "application/json" },
        body: upstreamForm,
        signal: AbortSignal.timeout(115000)
      });
    } catch {
      return json({ error: "provider_unavailable", message: "Transcription timed out or the provider could not be reached. Check status before retrying." }, 504, allowed);
    }

    if (!upstream.ok) {
      const status = upstream.status;
      if (status === 401 || status === 403) return json({ error: "provider_auth_failed", message: "The server's Sunbird credential was rejected. Check the Worker secret." }, 502, allowed);
      if (status === 429) return json({ error: "provider_busy", message: "The transcription provider is busy. Please wait before retrying." }, 429, allowed);
      return json({ error: "provider_error", message: "Sunbird AI could not complete this transcription (HTTP " + status + ")." }, 502, allowed);
    }

    let result;
    try { result = await upstream.json(); }
    catch { return json({ error: "invalid_provider_response", message: "The transcription provider returned unreadable data." }, 502, allowed); }

    const transcript = typeof result.audio_transcription === "string" ? result.audio_transcription.normalize("NFC") : "";
    const segments = Array.isArray(result.segments) ? result.segments.map(s => ({
      start: Number(s.start),
      end: Number(s.end),
      text: typeof s.text === "string" ? s.text.normalize("NFC") : ""
    })).filter(s => s.text.trim() && Number.isFinite(s.start) && Number.isFinite(s.end) && s.start >= 0 && s.end > s.start) : null;

    if (!transcript && !segments?.length) return json({ error: "empty_transcript", message: "No transcript was returned. Try a clearer recording." }, 502, allowed);
    return json({
      ok: true,
      language: "kik",
      audio_transcription: transcript,
      duration_seconds: Number(result.duration_seconds) || null,
      segments
    }, 200, allowed);
  }
};
