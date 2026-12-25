import fs from "node:fs";
import vm from "node:vm";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";

const html = fs.readFileSync("studio/index.html", "utf8");
const worker = fs.readFileSync("gateway/worker.js", "utf8");
const transcriptionWorker = fs.readFileSync("gateway/transcription-worker.js", "utf8");
const transcriber = fs.readFileSync("studio/transcriber.js", "utf8");
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/gi)].map(m => m[1]);
assert.equal(scripts.length, 1, "Studio must contain exactly one inline application script");
new vm.Script(scripts[0], { filename: "studio-inline.js" });
execFileSync(process.execPath, ["--input-type=module", "--check"], { input: worker, stdio: ["pipe", "pipe", "pipe"] });
execFileSync(process.execPath, ["--input-type=module", "--check"], { input: transcriptionWorker, stdio: ["pipe", "pipe", "pipe"] });
execFileSync(process.execPath, ["--check"], { input: transcriber, stdio: ["pipe", "pipe", "pipe"] });
execFileSync(process.execPath, ["scripts/test-transcription-worker.mjs"], { stdio: "inherit" });

for (const id of ["c", "play", "stop", "scrub", "imageBtn", "textBtn", "save", "open", "export", "hekimaTask", "hekimaBrief", "prepareHekima"]) {
  assert.match(html, new RegExp('id="' + id + '"'), "Missing required UI control: " + id);
}
assert.match(html, /nla-hekima-studio-request\.v1/, "Missing versioned Hekima request schema");
assert.match(html, /hekima-creative-request\.json/, "Missing portable request export");
assert.doesNotMatch(html, /api\.deepseek\.com|DEEPSEEK_API_KEY/, "Provider credentials or direct provider calls must not appear in public browser code");
assert.match(worker, /env\.DEEPSEEK_API_KEY/, "Gateway must read the provider key from a server-side secret");
assert.match(worker, /input\.brief\.length > 12000/, "Gateway must enforce a request size limit");
assert.match(html, /id="audioFile"/, "Missing audio import control");
assert.match(html, /id="addLyric"/, "Missing timed lyric editor");
for (const id of ["transcribeEndpoint", "transcribeBtn", "transcriptReview", "applyTranscript", "gatewayUrl", "gatewayToken", "downloadHekima", "hekimaResult"]) assert.match(html, new RegExp(`id="${id}"`), `Missing integrated Studio control: ${id}`);
assert.match(html, /audio:audioData\?/, "Project must persist imported audio");
assert.match(html, /lyrics\}\}/, "Project must persist lyric timing");
assert.match(html, /Synchronised WebM export completed/, "Missing audio/video export completion path");
assert.match(html, /Kikuyu characters are supported/, "Missing Unicode lyric guidance");

console.log("PASS: Studio inline JavaScript syntax");
console.log("PASS: Gateway module syntax");
console.log("PASS: transcription gateway module syntax");
console.log("PASS: Studio transcription client syntax");
console.log("PASS: required Studio and Hekima controls");
console.log("PASS: public client contains no provider key or direct DeepSeek call");
console.log("PASS: gateway reads server-side secret and enforces input length");
assert.match(html, /x-studio-access-token/, "Studio must send the private access token");
assert.ok(worker.includes("env.STUDIO_ACCESS_TOKEN"), "Worker must require the Studio access token");
assert.match(worker, /MAX_BODY_BYTES/, "Worker must enforce a total request-size limit");
assert.ok(worker.includes("AbortSignal.timeout(25000)"), "Provider calls must have a timeout");
assert.match(worker, /access-control-allow-headers.*x-studio-access-token/, "CORS must allow the access-token header");
console.log("PASS: DeepSeek private gateway token and request guardrails");
