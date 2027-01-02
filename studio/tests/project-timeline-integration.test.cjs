'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const model = require('../project-model.js');
global.NLATimelineController = require('../timeline-controller.js');
const integration = require('../project-timeline-integration.js');

function fixture() {
  const project = model.createProject({ title: 'Podcast integration', productionType: 'podcast' });
  project.timeline.duration = 30;
  const image = model.createAsset({ name: 'cover.png', type: 'image/png', size: 100 }, 'image');
  image.id = 'asset-cover'; image.storageKey = image.id; image.duration = 30;
  const audio = model.createAsset({ name: 'voice.wav', type: 'audio/wav', size: 100 }, 'audio');
  audio.id = 'asset-voice'; audio.storageKey = audio.id; audio.duration = 20;
  project.assets.push(image, audio);
  const track = model.createTrack('audio', 'Voice');
  track.id = 'track-audio-main';
  track.clips.push(model.createClip(audio, { start: 0, sourceStart: 0, sourceEnd: 20 }));
  track.clips[0].id = 'clip-audio-main';
  project.timeline.tracks.push(track);
  return project;
}

test('adds image assets as validated visual timeline clips', () => {
  const original = fixture();
  const next = integration.addVisualTrack(original, ['asset-cover'], 30);
  assert.equal(original.timeline.tracks.length, 1);
  const visual = next.timeline.tracks.find(track => track.id === 'track-video-main');
  assert.equal(visual.clips[0].id, 'clip-video-0');
  assert.equal(visual.clips[0].assetId, 'asset-cover');
  assert.equal(model.validateProject(next).valid, true);
});

test('applies persisted clip timing edits through the timeline controller', () => {
  const original = fixture();
  const next = integration.applyStoredEdits(original, {
    'clip-audio-main': { start: 3, duration: 12 }
  });
  const clip = next.timeline.tracks[0].clips[0];
  assert.equal(clip.start, 3);
  assert.equal(clip.sourceStart, 0);
  assert.equal(clip.sourceEnd, 12);
  assert.equal(original.timeline.tracks[0].clips[0].start, 0);
  assert.equal(model.validateProject(next).valid, true);
});

test('allows a shortened clip to move near the project end', () => {
  const project = fixture();
  const next = integration.applyClipEdit(project, 'track-audio-main', 'clip-audio-main', {
    start: 25, duration: 4
  });
  const clip = next.timeline.tracks[0].clips[0];
  assert.equal(clip.start, 25);
  assert.equal(clip.sourceEnd, 4);
  assert.equal(model.validateProject(next).valid, true);
});

test('rejects edits outside project and source boundaries', () => {
  const project = fixture();
  assert.throws(() => integration.applyClipEdit(project, 'track-audio-main', 'clip-audio-main', {
    start: 25, duration: 12
  }), /beyond the project/);
  assert.throws(() => integration.applyClipEdit(project, 'track-audio-main', 'clip-audio-main', {
    start: 0, duration: 21
  }), /exceeds the media duration/);
});

test('rejects duplicate visual track creation rather than overwriting existing clips', () => {
  const project = integration.addVisualTrack(fixture(), ['asset-cover'], 30);
  assert.throws(() => integration.addVisualTrack(project, ['asset-cover'], 30), /already exists/);
});


test('replays stored split points with stable clip IDs', () => {
  const project = fixture();
  const next = integration.applyStoredSplits(project, { 'clip-audio-main': [5, 12] });
  const track = next.timeline.tracks.find(item => item.id === 'track-audio-main');
  assert.deepEqual(track.clips.map(clip => clip.id), [
    'clip-audio-main', 'clip-audio-main-split-1', 'clip-audio-main-split-2'
  ]);
  assert.deepEqual(track.clips.map(clip => clip.start), [0, 5, 12]);
  assert.equal(model.validateProject(next).valid, true);
});


test('replays ordered move, split and trim operations with stable identities', () => {
  const project = fixture();
  const next = integration.applyStoredOperations(project, [
    { type: 'move', trackId: 'track-audio-main', clipId: 'clip-audio-main', start: 2 },
    { type: 'split', trackId: 'track-audio-main', clipId: 'clip-audio-main', time: 8, secondClipId: 'clip-audio-main-split-1' },
    { type: 'trim', trackId: 'track-audio-main', clipId: 'clip-audio-main-split-1', start: 8, sourceStart: 8, sourceEnd: 14 }
  ]);
  const track = next.timeline.tracks.find(item => item.id === 'track-audio-main');
  assert.equal(track.clips.length, 2);
  assert.equal(track.clips[0].start, 2);
  assert.equal(track.clips[1].id, 'clip-audio-main-split-1');
  assert.equal(track.clips[1].sourceStart, 8);
  assert.equal(track.clips[1].sourceEnd, 14);
  assert.equal(model.validateProject(next).valid, true);
});


test('applies inspector duration relative to a split clip source start', () => {
  const project = fixture();
  const track = project.timeline.tracks.find(item => item.id === 'track-audio-main');
  track.clips[0].sourceStart = 4;
  track.clips[0].sourceEnd = 16;
  const next = integration.applyClipEdit(project, track.id, 'clip-audio-main', {
    start: 8,
    duration: 2
  });
  const clip = next.timeline.tracks[0].clips[0];
  assert.equal(clip.start, 8);
  assert.equal(clip.sourceStart, 4);
  assert.equal(clip.sourceEnd, 6);
  assert.equal(model.validateProject(next).valid, true);
});
