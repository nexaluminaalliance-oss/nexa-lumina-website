import fs from "node:fs";
import vm from "node:vm";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";

const html = fs.readFileSync("studio/index.html", "utf8");
const worker = fs.readFileSync("gateway/worker.js", "utf8");
const scripts = [...html.matchAll(/<script>([\\s\\S]*?)<\\/script>/gi)].map(m => m[1]);
assert.equal(scripts.length, 1, "Studio must contain exactly one inline application script");
new vm.Script(scripts[0], { filename: "studio-inline.js" });
execFileSync(process.execPath, ["--input-type=module", "--check"], { input: worker, stdio: ["pipe", "pipe", "pipe"] });

for (const id of ["c", "play", "stop", "scrub", "imageBtn", "textBtn", "save", "open", "export", "hekimaTask", "hekimaBrief", "hekimaEndpoint", "saveHekimaEndpoint", "prepareHekima", "audioFile", "addLyric"]) {
  assert.match(html, new RegExp('id="' + id + '"'), "Missing required UI control: " + id);
}
assert.match(html, /nla-hekima-studio-request\\.v1/, "Missing versioned gateway request schema");
assert.match(html, /method:\\s*'POST'/, "Studio must POST to the configured gateway");
assert.match(html, /content-type.*application\\/json/, "Studio must send JSON to the gateway");
assert.doesNotMatch(html, /api\\.deepseek\\.com|DEEPSEEK_API_KEY/, "Provider credentials or direct provider calls must not appear in public browser code");
assert.match(worker, /env\\.DEEPSEEK_API_KEY/, "Gateway must read the provider key from a server-side binding");
assert.match(worker, /MAX_BODY_BYTES/, "Gateway must enforce a request body byte limit");
assert.match(worker, /AbortController/, "Gateway must time out upstream requests");
assert.match(worker, /provider_unavailable/, "Gateway must return sanitised provider errors");
assert.match(html, /audio:audioData\\?/, "Project must persist imported audio");
assert.match(html, /lyrics\\}\\}/, "Project must persist lyric timing");
assert.match(html, /Synchronised WebM export completed/, "Missing audio/video export completion path");

console.log("PASS: Studio inline JavaScript syntax");
console.log("PASS: Gateway module syntax");
console.log("PASS: required Studio and Hekima controls");
console.log("PASS: public client contains no provider key or direct DeepSeek call");
console.log("PASS: gateway size cap, timeout and sanitised errors");
console.log("PASS: audio, timed lyrics, project save and WebM export paths");
