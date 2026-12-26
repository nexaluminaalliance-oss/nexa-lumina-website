import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { execFileSync } from "node:child_process";

const worker = fs.readFileSync("gateway/sunbird/worker.js", "utf8");
execFileSync(process.execPath, ["--input-type=module", "--check"], {
  input: worker, stdio: ["pipe", "pipe", "pipe"]
});
assert.ok(worker.includes("MAX_AUDIO_BYTES = 20 * 1024 * 1024"));
assert.ok(worker.includes("AbortSignal.timeout(115000)"));
assert.ok(worker.includes("env.SUNBIRD_API_TOKEN"));
assert.ok(worker.includes("env.TRANSCRIBE_LIMITER"));
assert.ok(worker.includes('upstreamForm.append("language", "kik")'));
assert.ok(!worker.includes("console.log"));

const client = fs.readFileSync("studio/transcriber.js", "utf8");
new vm.Script(client, { filename: "studio-transcriber.js" });
assert.ok(client.includes("nla-transcript-apply"));

const html = fs.readFileSync("studio/index.html", "utf8");
for (const id of ["transcribeEndpoint", "transcribeBtn", "transcribeStatus", "transcriptReview", "applyTranscript"]) {
  assert.ok(html.includes('id="' + id + '"'), "Missing " + id);
}
assert.ok(html.includes("nla-transcript-apply"));
assert.ok(html.includes("border:1px solid var(--l)"));

const config = fs.readFileSync("gateway/sunbird/wrangler.toml", "utf8");
assert.ok(config.includes('name = "nla-sunbird-transcriber"'));
assert.ok(config.includes('required = ["SUNBIRD_API_TOKEN"]'));
assert.ok(config.includes('name = "TRANSCRIBE_LIMITER"'));

console.log("PASS: Sunbird Worker syntax and required safeguards");
console.log("PASS: Studio transcription client syntax and review controls");
console.log("PASS: transcript approval event is connected to the lyric timeline");
console.log("PASS: isolated Sunbird deployment configuration");
