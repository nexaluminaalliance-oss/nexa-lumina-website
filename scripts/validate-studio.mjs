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

for (const id of ["c", "play", "stop", "scrub", "imageBtn", "textBtn", "save", "open", "export", "hekimaTask", "hekimaBrief", "prepareHekima"]) {
  assert.match(html, new RegExp('id="' + id + '"'), "Missing required UI control: " + id);
}
assert.match(html, /nla-hekima-studio-request\.v1/, "Missing versioned Hekima request schema");
assert.match(html, /hekima-creative-request\.json/, "Missing portable request export");
assert.doesNotMatch(html, /api\.deepseek\.com|DEEPSEEK_API_KEY/, "Provider credentials or direct provider calls must not appear in public browser code");
assert.match(worker, /env\.DEEPSEEK_API_KEY/, "Gateway must read the provider key from a server-side secret");
assert.match(worker, /MAX_BRIEF_CHARS = 12000/, "Gateway must enforce a brief size limit");
assert.match(worker, /MAX_BODY_BYTES = 16 \\* 1024/, "Gateway must enforce a body size limit");
assert.match(worker, /TURNSTILE_SECRET_KEY/, "Gateway must require server-side challenge verification");
assert.match(worker, /verifyTurnstile\\(/, "Gateway must verify challenge tokens server-side");
assert.match(worker, /AbortController/, "Gateway must bound network requests with timeouts");
assert.match(worker, /max_tokens:1200/, "Gateway must cap response tokens");
console.log("PASS: Studio inline JavaScript syntax");
console.log("PASS: Gateway module syntax");
console.log("PASS: required Studio and Hekima controls");
console.log("PASS: public client contains no provider key or direct DeepSeek call");
console.log("PASS: gateway reads server-side secret and enforces input length");
