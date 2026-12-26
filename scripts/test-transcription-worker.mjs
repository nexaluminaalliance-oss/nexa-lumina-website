import assert from "node:assert/strict";
import fs from "node:fs";

const source = fs.readFileSync("gateway/transcription-worker.js", "utf8");
const worker = (await import("data:text/javascript;base64," + Buffer.from(source).toString("base64"))).default;
const origin = "https://nexaluminaalliance-oss.github.io";
const env = { ALLOWED_ORIGIN: origin, SUNBIRD_API_TOKEN: "test-token" };
const request = (method = "POST", body, headers = {}) => new Request("https://worker.test/transcribe", {
  method, body, headers: { Origin: origin, ...headers }
});
const formWith = (file) => { const f = new FormData(); if (file) f.append("audio", file, file.name || "sample.wav"); return f; };
const originalFetch = globalThis.fetch;
let upstreamCalls = 0;
let upstreamMode = "success";
globalThis.fetch = async (url, init) => {
  upstreamCalls++;
  assert.equal(url, "https://api.sunbird.ai/tasks/audio/transcriptions");
  assert.equal(init.headers.Authorization, "Bearer test-token");
  const sent = init.body;
  assert.equal(sent.get("language"), "kik");
  assert.equal(sent.get("timestamps"), "true");
  if (upstreamMode === "timeout") throw new Error("network timeout");
  if (upstreamMode === "unauthorized") return new Response("secret provider body", { status: 401 });
  if (upstreamMode === "busy") return new Response("busy", { status: 429 });
  if (upstreamMode === "bad-json") return new Response("not json", { status: 200 });
  return Response.json({
    audio_transcription: "Nĩwega",
    duration_seconds: 2.5,
    segments: [{ start: 0, end: 1.25, text: "Nĩwega" }, { start: -1, end: 0, text: "bad" }]
  });
};

try {
  let response = await worker.fetch(request("OPTIONS"), env);
  assert.equal(response.status, 204, "preflight succeeds");
  assert.equal(upstreamCalls, 0);

  response = await worker.fetch(new Request("https://worker.test/transcribe", { method: "POST", headers: { Origin: "https://evil.test" } }), env);
  assert.equal(response.status, 403, "foreign origins are rejected");

  response = await worker.fetch(request("GET"), env);
  assert.equal(response.status, 405, "non-POST methods are rejected");

  response = await worker.fetch(new Request("https://worker.test/not-transcribe", { method: "POST", headers: { Origin: origin } }), env);
  assert.equal(response.status, 404, "unknown paths are rejected");

  response = await worker.fetch(request("POST", new Uint8Array(20 * 1024 * 1024 + 128 * 1024 + 1), { "Content-Type": "application/octet-stream" }), env);
  assert.equal(response.status, 413, "streamed request bodies over the cap are rejected even without Content-Length");

  response = await worker.fetch(request("POST"), { ALLOWED_ORIGIN: origin });
  assert.equal(response.status, 503, "missing provider secret is reported safely");

  response = await worker.fetch(request("POST", formWith(null)), env);
  assert.equal(response.status, 400, "missing audio is rejected");

  response = await worker.fetch(request("POST", formWith(new File(["x"], "notes.txt", { type: "text/plain" }))), env);
  assert.equal(response.status, 415, "unsupported files are rejected");

  response = await worker.fetch(request("POST", formWith(new File(["x"], "sample.wav", { type: "audio/wav" }))), env);
  assert.equal(response.status, 200, "valid audio is transcribed");
  let body = await response.json();
  assert.equal(body.language, "kik");
  assert.equal(body.audio_transcription, "Nĩwega".normalize("NFC"));
  assert.equal(body.segments.length, 1, "invalid provider timestamps are discarded");
  assert.equal(body.segments[0].end, 1.25);

  upstreamMode = "unauthorized";
  response = await worker.fetch(request("POST", formWith(new File(["x"], "sample.wav", { type: "audio/wav" }))), env);
  assert.equal(response.status, 502);
  body = await response.json();
  assert.equal(body.error, "provider_auth_failed");
  assert.doesNotMatch(JSON.stringify(body), /secret provider body/);

  upstreamMode = "busy";
  response = await worker.fetch(request("POST", formWith(new File(["x"], "sample.wav", { type: "audio/wav" }))), env);
  assert.equal(response.status, 429);

  upstreamMode = "bad-json";
  response = await worker.fetch(request("POST", formWith(new File(["x"], "sample.wav", { type: "audio/wav" }))), env);
  assert.equal(response.status, 502);

  upstreamMode = "timeout";
  response = await worker.fetch(request("POST", formWith(new File(["x"], "sample.wav", { type: "audio/wav" }))), env);
  assert.equal(response.status, 504);

  const limitedEnv = { ...env, TRANSCRIBE_LIMITER: { limit: async () => ({ success: false }) } };
  response = await worker.fetch(request("POST", formWith(new File(["x"], "sample.wav", { type: "audio/wav" }))), limitedEnv);
  assert.equal(response.status, 429, "configured rate limiter blocks requests");
  console.log("PASS: transcription Worker mocked contract tests (12 checks)");
} finally {
  globalThis.fetch = originalFetch;
}
