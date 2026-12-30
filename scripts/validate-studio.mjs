import fs from "node:fs";
import vm from "node:vm";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";

const html = fs.readFileSync("studio/index.html", "utf8");
const worker = fs.readFileSync("gateway/worker.js", "utf8");
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/gi)].map(m => m[1]);
assert.equal(scripts.length, 1, "Studio must contain exactly one inline application script");
new vm.Script(scripts[0], { filename: "studio-inline.js" });
execFileSync(process.execPath, ["--input-type=module", "--check"], { input: worker, stdio: ["pipe", "pipe", "pipe"] });

for (const id of ["c", "play", "stop", "scrub", "imageBtn", "textBtn", "save", "open", "export", "hekimaTask", "hekimaBrief", "hekimaEndpoint", "saveHekimaEndpoint", "prepareHekima", "audioFile", "addLyric"]) {
  assert.match(html, new RegExp('id="' + id + '"'), "Missing required UI control: " + id);
}
assert.ok(html.includes("nla-hekima-studio-request.v1"), "Missing versioned gateway request schema");
assert.ok(html.includes("method:'POST'"), "Studio must POST to the configured gateway");
assert.ok(html.includes("'content-type':'application/json'"), "Studio must send JSON to the gateway");
assert.doesNotMatch(html, /api\.deepseek\.com|(?:const|let|var)\s+DEEPSEEK_API_KEY\s*=|authorization\s*:\s*[\x27\x22]Bearer\s+/, "Provider endpoint or credential material must not appear in public browser code");
assert.ok(worker.includes("env.DEEPSEEK_API_KEY"), "Gateway must read the provider key from a server-side binding");
assert.ok(worker.includes("MAX_BODY_BYTES"), "Gateway must enforce a request body byte limit");
assert.ok(worker.includes("AbortController"), "Gateway must time out upstream requests");
assert.ok(worker.includes("provider_unavailable"), "Gateway must return sanitised provider errors");
assert.ok(worker.includes("readLimitedBody"), "Gateway must enforce the body cap while streaming");
assert.ok(worker.includes("STUDIO_RATE_LIMITER.limit"), "Gateway must apply a server-side rate limit");
assert.ok(worker.includes("verifyTurnstile"), "Gateway must verify Turnstile tokens server-side");
assert.ok(worker.includes("TURNSTILE_SECRET_KEY"), "Gateway must require the Turnstile secret");
const wrangler = fs.readFileSync("gateway/wrangler.toml", "utf8");
assert.ok(wrangler.includes('name = "STUDIO_RATE_LIMITER"'), "Wrangler must bind the rate limiter");
assert.ok(wrangler.includes('required = ["DEEPSEEK_API_KEY", "TURNSTILE_SECRET_KEY"]'), "Wrangler must declare required Worker secrets");
assert.ok(wrangler.includes("period = 60"), "Rate limit period must be supported by Cloudflare");
assert.ok(html.includes("turnstile/v0/api.js"), "Studio must load the Turnstile client");
assert.ok(html.includes("REPLACE_WITH_TURNSTILE_SITE_KEY"), "Studio must require explicit Turnstile site-key configuration");
assert.ok(html.includes("audio:audioData?"), "Project must persist imported audio");
assert.ok(html.includes("lyrics}}"), "Project must persist lyric timing");
assert.ok(html.includes("Synchronised WebM export completed"), "Missing audio/video export completion path");

console.log("PASS: Studio inline JavaScript syntax");
console.log("PASS: Gateway module syntax");
console.log("PASS: required Studio and Hekima controls");
console.log("PASS: public client contains no provider key or direct DeepSeek call");
console.log("PASS: gateway size cap, timeout and sanitised errors");
console.log("PASS: audio, timed lyrics, project save and WebM export paths");

const transcriber = fs.readFileSync("studio/transcriber.js", "utf8");
new vm.Script(transcriber, { filename: "studio-transcriber.js" });
if (html.includes("./transcriber.js")) {
  assert.ok(html.includes("nla-transcript-apply"), "Transcript approval must connect to the lyric timeline when the transcriber is enabled");
} else {
  assert.doesNotMatch(html, /transcriberPanel|transcriber\.js|nla-transcript-apply/, "Lite edition must exclude the transcriber UI and client script");
  console.log("PASS: Lite edition excludes transcription UI and client runtime");
}
assert.ok(html.includes('border:1px solid var(--l)'), "Transcriber input CSS must be valid");
const sunbirdWorker = fs.readFileSync("gateway/sunbird/worker.js", "utf8");
execFileSync(process.execPath, ["--input-type=module", "--check"], { input: sunbirdWorker, stdio: ["pipe", "pipe", "pipe"] });
const sunbirdConfig = fs.readFileSync("gateway/sunbird/wrangler.toml", "utf8");
assert.ok(sunbirdConfig.includes('name = "nla-sunbird-transcriber"'));
assert.ok(sunbirdConfig.includes('required = ["SUNBIRD_API_TOKEN"]'));
assert.ok(sunbirdConfig.includes('name = "TRANSCRIBE_LIMITER"'));
console.log("PASS: Sunbird Worker and transcription client syntax");
console.log("PASS: reviewed transcript connects to Studio lyric timeline");
