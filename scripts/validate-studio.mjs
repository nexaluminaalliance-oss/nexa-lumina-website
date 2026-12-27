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

for (const id of ["c", "play", "stop", "scrub", "imageBtn", "textBtn", "save", "open", "newProject", "saveStatus", "export", "exportProgress", "exportStatus", "shareVideo", "hekimaTask", "hekimaBrief", "hekimaEndpoint", "saveHekimaEndpoint", "prepareHekima", "audioFile", "addLyric"]) {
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
assert.ok(html.includes("lyrics,playhead:t,selectedLayer:pick"), "Project must persist lyric timing and editing position");
assert.ok(html.includes("audioBlob=f"), "Imported audio must be retained as a Blob for IndexedDB storage");
assert.ok(html.includes("await window.NlaProjectStore.loadActiveProject()"), "Studio must restore the active project before editing");
assert.ok(html.includes("visibilitychange") && html.includes("pagehide"), "Studio must flush pending saves on browser lifecycle changes");
assert.ok(html.includes("markProjectDirty()"), "Studio project mutations must trigger autosave");
assert.ok(html.includes("Synchronised WebM export completed"), "Missing audio/video export completion path");
assert.ok(html.includes("D=project.duration"), "Project duration must not be capped when restored");
assert.ok(html.includes("if(!Number.isFinite(duration)||duration<=0)"), "Imported audio duration must be finite and positive");
assert.ok(!html.includes("Math.min(120,"), "Studio audio and project durations must not be capped at 120 seconds");
assert.ok(html.includes("f.size>20*1024*1024"), "Audio import must retain the 20 MB limit");
assert.ok(html.includes("!/^audio\\/(mpeg|wav|x-wav)$/.test(f.type)&&!(/\\.(mp3|wav)$/i).test(f.name)"), "Audio import must reject unsupported file types");
assert.ok(html.includes(".btn,.tool,.lyric-row input{min-height:44px}"), "Mobile editing controls must provide touch-sized targets");
assert.ok(html.includes('id="audio" controls preload="metadata" style="width:100%;height:44px"'), "Native audio controls must be touch-sized");
assert.ok(html.includes("const mimeCandidates=['video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm']"), "WebM MIME candidates must be checked in VP9, VP8, generic order");
assert.ok(html.includes("mimeCandidates.find(type=>MediaRecorder.isTypeSupported(type))"), "Export must select a runtime-supported WebM MIME type");
assert.ok(html.includes("if(!mime)return msg('This browser does not support WebM video export.')"), "Export must report when no WebM MIME type is supported");
assert.ok(html.includes("hasAudio?audio.currentTime:(now-startedAt)/1000"), "Soundtrack exports must use audio time while silent exports use elapsed time");
assert.ok(html.includes("exportButton.disabled=true") && html.includes("exportButton.disabled=false"), "Export must disable and restore the export button");
assert.ok(html.includes("exportProgress.value=percent") && html.includes("exportStatus.textContent='Exporting video: '+percent+'%'"), "Export progress must be updated while recording");
const exportHandler = html.slice(html.indexOf("$('export').onclick"), html.indexOf("const TURNSTILE_SITE_KEY"));
assert.ok(exportHandler.includes("recorder.onerror=event=>fail(") && exportHandler.includes("catch(error){fail(error)}"), "Recorder and export failures must reach the shared failure path");
assert.ok(exportHandler.includes("const requestStop=()=>") && exportHandler.includes("try{recorder.stop()}"), "Stopping recording must be separate from finalizing export data");
assert.ok(exportHandler.includes("recorder.onstop=finalize"), "Export data must finalize from the recorder onstop event");
const requestStop = exportHandler.slice(exportHandler.indexOf("const requestStop="), exportHandler.indexOf("const finalize="));
const finalize = exportHandler.slice(exportHandler.indexOf("const finalize="), exportHandler.indexOf("\n try{", exportHandler.indexOf("const finalize=")));
assert.ok(exportHandler.indexOf("recorder.ondataavailable=") < exportHandler.indexOf("recorder.onstop=finalize") && finalize.includes("new Blob(chunks") && !requestStop.includes("new Blob(chunks"), "The final Blob must be created only by the onstop finalizer, not while requesting stop");
assert.ok(exportHandler.includes("if(finalized)return") && exportHandler.includes("recordingStarted=false,stopRequested=false,finalized=false"), "Export finalization and error reporting must be guarded against duplicates");
const cleanup = exportHandler.slice(exportHandler.indexOf("const cleanup="), exportHandler.indexOf("const armStopTimeout="));
assert.ok(exportHandler.includes("setTimeout(()=>{if(!finalized)cleanup(pendingError||new Error('The recorder did not stop in time.'))},5000"), "A missing onstop event must still trigger cleanup");
for (const step of [
  "runCleanupStep(()=>cancelAnimationFrame(frameId))",
  "runCleanupStep(()=>{if(stopTimer!==null)clearTimeout(stopTimer)});",
  "runCleanupStep(()=>{if(stream)stream.getTracks()",
  "runCleanupStep(()=>audio.pause())",
  "runCleanupStep(()=>{exportButton.disabled=false});",
  "runCleanupStep(()=>{exportProgress.hidden=true});",
  "runCleanupStep(()=>at(0))",
]) {
  assert.ok(cleanup.includes(step), "Cleanup must isolate failure of " + step);
}
assert.ok(cleanup.includes("catch(trackError){noteCleanupError(trackError)}"), "A track stop error must not prevent stopping remaining tracks");
assert.ok(cleanup.includes("const runCleanupStep=operation=>{try{operation()}catch(cleanupError){noteCleanupError(cleanupError)}}"), "Cleanup operation failures must be captured without skipping later cleanup");
const shareHandler = html.slice(html.indexOf("$('shareVideo').onclick"), html.indexOf("$('export').onclick"));
assert.ok(shareHandler.includes("navigator.canShare({files})"), "Video sharing must check file-share support");
assert.ok(shareHandler.indexOf("navigator.canShare({files})") < shareHandler.indexOf("navigator.share({files"), "File sharing must be capability-checked before calling share");
assert.ok(shareHandler.includes("dl(exportedVideoBlob,filename)"), "Video download must remain the sharing fallback");
assert.ok(html.includes("dl(new Blob([JSON.stringify(data())]"), "Project downloads must continue using the existing download helper");

console.log("PASS: Studio inline JavaScript syntax");
console.log("PASS: Gateway module syntax");
console.log("PASS: required Studio and Hekima controls");
console.log("PASS: public client contains no provider key or direct DeepSeek call");
console.log("PASS: gateway size cap, timeout and sanitised errors");
console.log("PASS: audio, timed lyrics, project save and WebM export paths");

const transcriber = fs.readFileSync("studio/transcriber.js", "utf8");
new vm.Script(transcriber, { filename: "studio-transcriber.js" });
assert.ok(html.includes("nla-transcript-apply"), "Transcript approval must connect to the lyric timeline");
assert.ok(html.includes('border:1px solid var(--l)'), "Transcriber input CSS must be valid");
const sunbirdWorker = fs.readFileSync("gateway/sunbird/worker.js", "utf8");
execFileSync(process.execPath, ["--input-type=module", "--check"], { input: sunbirdWorker, stdio: ["pipe", "pipe", "pipe"] });
const sunbirdConfig = fs.readFileSync("gateway/sunbird/wrangler.toml", "utf8");
assert.ok(sunbirdConfig.includes('name = "nla-sunbird-transcriber"'));
assert.ok(sunbirdConfig.includes('required = ["SUNBIRD_API_TOKEN"]'));
assert.ok(sunbirdConfig.includes('name = "TRANSCRIBE_LIMITER"'));
console.log("PASS: Sunbird Worker and transcription client syntax");
console.log("PASS: reviewed transcript connects to Studio lyric timeline");
execFileSync(process.execPath, ["scripts/test-studio-playback.mjs"], { stdio: "inherit" });
execFileSync(process.execPath, ["scripts/test-studio-persistence.mjs"], { stdio: "inherit" });
