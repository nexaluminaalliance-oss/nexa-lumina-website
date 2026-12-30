import assert from "node:assert/strict";
import {
  PROJECT_VERSION,
  createAudioTimeline,
  projectTimeToSourceTime,
  audioEnvelope,
  migrateProject
} from "../studio/timeline.js";

const full = createAudioTimeline(100);
assert.deepEqual(full, {
  sourceDuration: 100, inPoint: 0, outPoint: 100,
  fadeIn: 0, fadeOut: 0, duration: 100
});

const trimmed = createAudioTimeline(100, {
  inPoint: 12.5, outPoint: 72.5, fadeIn: 3, fadeOut: 5
});
assert.equal(trimmed.duration, 60);
assert.equal(projectTimeToSourceTime(trimmed, 0), 12.5);
assert.equal(projectTimeToSourceTime(trimmed, 30), 42.5);
assert.equal(projectTimeToSourceTime(trimmed, 90), 72.5);

assert.equal(audioEnvelope(trimmed, -0.01), 0);
assert.equal(audioEnvelope(trimmed, 0), 0);
assert.equal(audioEnvelope(trimmed, 1.5), 0.5);
assert.equal(audioEnvelope(trimmed, 3), 1);
assert.equal(audioEnvelope(trimmed, 55), 1);
assert.equal(audioEnvelope(trimmed, 57.5), 0.5);
assert.equal(audioEnvelope(trimmed, 60), 0);

for (const options of [
  { inPoint: -1 },
  { inPoint: 80, outPoint: 70 },
  { outPoint: 101 },
  { fadeIn: -1 },
  { fadeOut: 101 },
  { fadeIn: 6, fadeOut: 5, inPoint: 0, outPoint: 10 },
  { inPoint: NaN }
]) {
  assert.throws(() => createAudioTimeline(100, options));
}

const legacy = {
  format: "nla-studio-project",
  version: 2,
  duration: 45,
  stage: { width: 960, height: 540 },
  layers: [{ id: "layer-1", type: "text", text: "Hello" }],
  audio: { name: "song.mp3", dataUrl: "data:audio/mpeg;base64,AA==" },
  lyrics: [{ text: "Hello", start: 2, end: 4 }]
};
const migrated = migrateProject(legacy);
assert.equal(migrated.version, PROJECT_VERSION);
assert.equal(migrated.duration, 45);
assert.equal(migrated.audio.sourceDuration, null);
assert.equal(migrated.audio.metadataPending, true);
assert.equal(migrated.audio.inPoint, 0);
assert.equal(migrated.audio.outPoint, 45);
assert.equal(migrated.audio.fadeIn, 0);
assert.equal(migrated.audio.fadeOut, 0);
assert.equal(migrated.audio.duration, 45);
assert.equal(migrated.audio.dataUrl, legacy.audio.dataUrl);
assert.deepEqual(migrated.layers, legacy.layers);
assert.deepEqual(migrated.lyrics, legacy.lyrics);
assert.deepEqual(migrated.timebase, { unit: "seconds", fps: 30 });

assert.throws(() => migrateProject({ ...legacy, version: 1 }), /version-2 and version-3/);
assert.throws(() => migrateProject({ ...legacy, duration: 0 }), /positive and finite/);

console.log("PASS: audio timeline bounds and duration");
console.log("PASS: project-time to source-time mapping");
console.log("PASS: fade envelope boundaries");
console.log("PASS: invalid ranges and fades rejected");
console.log("PASS: version-2 project migration preserves content");
