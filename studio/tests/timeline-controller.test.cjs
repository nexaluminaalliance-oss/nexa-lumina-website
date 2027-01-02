'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const model = require('../project-model.js');
const timeline = require('../timeline-controller.js');

function fixture() {
  const project = model.createProject({ title: 'Timeline test', productionType: 'podcast' });
  project.timeline.duration = 30;
  const audio = model.createAsset({ name: 'voice.wav', type: 'audio/wav', size: 1000 }, 'audio');
  audio.storageKey = audio.id; audio.duration = 20;
  const image = model.createAsset({ name: 'cover.png', type: 'image/png', size: 1000 }, 'image');
  image.storageKey = image.id; image.duration = 30;
  project.assets.push(audio, image);
  const audioTrack = model.createTrack('audio', 'Voice');
  const videoTrack = model.createTrack('video', 'Visuals');
  project.timeline.tracks.push(audioTrack, videoTrack);
  return { project, audio, image, audioTrack, videoTrack };
}
test('adds tracks immutably at a requested order', () => {
  const f = fixture(), result = timeline.addTrack(f.project, 'text', 'Captions', 1);
  assert.equal(f.project.timeline.tracks.length, 2);
  assert.equal(result.project.timeline.tracks[1].name, 'Captions');
  assert.equal(result.project.timeline.tracks[2].id, f.videoTrack.id);
});
test('adds compatible audio and image clips with stable IDs', () => {
  const f = fixture();
  const audio = timeline.addClip(f.project, f.audioTrack.id, f.audio.id, { start: 2, sourceStart: 1, sourceEnd: 9, id: 'voice-a' });
  const visual = timeline.addClip(audio.project, f.videoTrack.id, f.image.id, { start: 0, sourceEnd: 12, id: 'cover-a' });
  assert.equal(visual.project.timeline.tracks[0].clips[0].id, 'voice-a');
  assert.equal(visual.project.timeline.tracks[1].clips[0].assetId, f.image.id);
  assert.equal(timeline.getClipDuration(visual.project.timeline.tracks[0].clips[0]), 8);
});
test('rejects incompatible assets and missing references', () => {
  const f = fixture();
  assert.throws(() => timeline.addClip(f.project, f.audioTrack.id, f.image.id, { sourceEnd: 3 }), /not compatible/);
  assert.throws(() => timeline.addClip(f.project, f.audioTrack.id, 'missing', { sourceEnd: 3 }), /Asset not found/);
});
test('rejects invalid source and project boundaries', () => {
  const f = fixture();
  assert.throws(() => timeline.addClip(f.project, f.audioTrack.id, f.audio.id, { start: 25, sourceEnd: 10 }), /beyond the project/);
  assert.throws(() => timeline.addClip(f.project, f.audioTrack.id, f.audio.id, { sourceStart: 5, sourceEnd: 5 }), /greater than source start/);
  assert.throws(() => timeline.addClip(f.project, f.audioTrack.id, f.audio.id, { sourceEnd: 22 }), /exceeds the media duration/);
});
test('moves clips without mutating the original project', () => {
  const f = fixture(), added = timeline.addClip(f.project, f.audioTrack.id, f.audio.id, { start: 1, sourceEnd: 5 });
  const moved = timeline.moveClip(added.project, f.audioTrack.id, added.clipId, 8);
  assert.equal(added.project.timeline.tracks[0].clips[0].start, 1);
  assert.equal(moved.timeline.tracks[0].clips[0].start, 8);
  assert.throws(() => timeline.moveClip(added.project, f.audioTrack.id, added.clipId, 28), /beyond the project/);
});
test('trims source in/out points and updates clip duration', () => {
  const f = fixture(), added = timeline.addClip(f.project, f.audioTrack.id, f.audio.id, { start: 2, sourceEnd: 10 });
  const trimmed = timeline.trimClip(added.project, f.audioTrack.id, added.clipId, { start: 3, sourceStart: 2, sourceEnd: 7 });
  const clip = trimmed.timeline.tracks[0].clips[0];
  assert.equal(clip.start, 3);
  assert.equal(timeline.getClipDuration(clip), 5);
  assert.equal(added.project.timeline.tracks[0].clips[0].sourceStart, 0);
});
test('splits clips while preserving contiguous source and timeline ranges', () => {
  const f = fixture(), added = timeline.addClip(f.project, f.audioTrack.id, f.audio.id, { start: 4, sourceStart: 2, sourceEnd: 12 });
  const split = timeline.splitClip(added.project, f.audioTrack.id, added.clipId, 9);
  const clips = split.project.timeline.tracks[0].clips;
  assert.equal(clips.length, 2);
  assert.equal(clips[0].sourceEnd, 7);
  assert.equal(clips[1].sourceStart, 7);
  assert.equal(clips[1].start, 9);
  assert.equal(clips[0].start + timeline.getClipDuration(clips[0]), clips[1].start);
});
test('rejects split points outside the clip', () => {
  const f = fixture(), added = timeline.addClip(f.project, f.audioTrack.id, f.audio.id, { start: 4, sourceEnd: 10 });
  assert.throws(() => timeline.splitClip(added.project, f.audioTrack.id, added.clipId, 4), /inside the clip/);
  assert.throws(() => timeline.splitClip(added.project, f.audioTrack.id, added.clipId, 20), /inside the clip/);
});
test('supports intentional overlap between clips on a track', () => {
  const f = fixture();
  let result = timeline.addClip(f.project, f.audioTrack.id, f.audio.id, { start: 0, sourceEnd: 8 });
  result = timeline.addClip(result.project, f.audioTrack.id, f.audio.id, { start: 4, sourceEnd: 8 });
  assert.equal(result.project.timeline.tracks[0].clips.length, 2);
  assert.equal(timeline.validateTimeline(result.project).valid, true);
});
test('reorders tracks and controls mute state', () => {
  const f = fixture(), reordered = timeline.reorderTrack(f.project, f.videoTrack.id, 0);
  const muted = timeline.setTrackMuted(reordered, f.audioTrack.id, true);
  assert.equal(muted.timeline.tracks[0].id, f.videoTrack.id);
  assert.equal(muted.timeline.tracks[1].muted, true);
});
test('removes a clip without affecting other tracks', () => {
  const f = fixture(), added = timeline.addClip(f.project, f.audioTrack.id, f.audio.id, { sourceEnd: 4 });
  const removed = timeline.removeClip(added.project, f.audioTrack.id, added.clipId);
  assert.equal(removed.timeline.tracks[0].clips.length, 0);
  assert.equal(added.project.timeline.tracks[0].clips.length, 1);
});
test('validates duplicate identities, missing media and invalid ranges', () => {
  const f = fixture(), added = timeline.addClip(f.project, f.audioTrack.id, f.audio.id, { sourceEnd: 4, id: 'same' });
  added.project.timeline.tracks[1].clips.push({ id: 'same', assetId: 'missing', start: 0, sourceStart: 0, sourceEnd: 2 });
  const result = timeline.validateTimeline(added.project);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some(error => error.includes('Duplicate clip ID')));
  assert.ok(result.errors.some(error => error.includes('missing asset')));
});
test('rejects invalid track operations and unknown clip IDs', () => {
  const f = fixture();
  assert.throws(() => timeline.addTrack(f.project, 'caption', 'Bad'), /Unsupported track kind/);
  assert.throws(() => timeline.removeClip(f.project, f.audioTrack.id, 'unknown'), /Clip not found/);
  assert.throws(() => timeline.reorderTrack(f.project, f.videoTrack.id, 9), /out of range/);
});


test('uses a supplied stable ID for the second half of a split', () => {
  const f = fixture(), added = timeline.addClip(f.project, f.audioTrack.id, f.audio.id, { start: 2, sourceEnd: 12, id: 'stable-source' });
  const split = timeline.splitClip(added.project, f.audioTrack.id, added.clipId, 7, 'stable-source-split-1');
  assert.equal(split.clipIds[1], 'stable-source-split-1');
  assert.equal(split.project.timeline.tracks[0].clips[1].id, 'stable-source-split-1');
});
