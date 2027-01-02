'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const model = require('../project-model.js');
const playback = require('../timeline-playback-controller.js');

function fixture() {
  const project = model.createProject({ title: 'Playback test', productionType: 'podcast' });
  project.timeline.duration = 20;
  const voice = model.createAsset({ name: 'voice.wav', type: 'audio/wav' }, 'audio');
  voice.duration = 12; voice.storageKey = voice.id;
  const music = model.createAsset({ name: 'music.wav', type: 'audio/wav' }, 'audio');
  music.duration = 20; music.storageKey = music.id;
  const image = model.createAsset({ name: 'cover.png', type: 'image/png' }, 'image');
  image.duration = 20; image.storageKey = image.id;
  project.assets.push(voice, music, image);
  const voiceTrack = model.createTrack('audio', 'Voice');
  const musicTrack = model.createTrack('audio', 'Music');
  const visualTrack = model.createTrack('video', 'Visuals');
  voiceTrack.clips.push({ id: 'voice-clip', assetId: voice.id, start: 2, sourceStart: 1, sourceEnd: 7, gain: 1 });
  musicTrack.muted = true;
  musicTrack.clips.push({ id: 'music-clip', assetId: music.id, start: 0, sourceStart: 0, sourceEnd: 10, gain: 0.5 });
  visualTrack.clips.push({ id: 'image-clip', assetId: image.id, start: 3, sourceStart: 0, sourceEnd: 5, gain: 1 });
  project.timeline.tracks.push(voiceTrack, musicTrack, visualTrack);
  return { project, voiceTrack, musicTrack };
}
function fakeClock() {
  let time = 1000, nextId = 0;
  const callbacks = new Map();
  return {
    now: () => time,
    scheduleFrame: callback => { const id = ++nextId; callbacks.set(id, callback); return id; },
    cancelFrame: id => callbacks.delete(id),
    advance(ms) {
      time += ms;
      const pending = Array.from(callbacks.entries());
      callbacks.clear();
      pending.forEach(([, callback]) => callback(time));
    },
    get pending() { return callbacks.size; }
  };
}

test('derives active clips and source positions from the shared playhead', () => {
  const f = fixture(), controller = playback.createPlaybackController(f.project);
  controller.seek(4);
  const state = controller.getState();
  assert.deepEqual(state.activeClips.map(item => item.clip.id), ['voice-clip', 'music-clip', 'image-clip']);
  assert.equal(state.activeClips[0].sourceTime, 3);
});
test('clamps seeks to timeline bounds and rejects non-finite positions', () => {
  const controller = playback.createPlaybackController(fixture().project);
  assert.equal(controller.seek(-4).playhead, 0);
  assert.equal(controller.seek(90).playhead, 20);
  assert.throws(() => controller.seek(NaN), /finite number/);
});
test('starts, advances, pauses and resumes from the shared timeline clock', () => {
  const clock = fakeClock(), controller = playback.createPlaybackController(fixture().project, clock);
  controller.seek(2);
  controller.play();
  clock.advance(1500);
  assert.equal(controller.getState().playhead, 3.5);
  assert.equal(controller.getState().playing, true);
  const paused = controller.pause();
  assert.equal(paused.playhead, 3.5);
  assert.equal(paused.playing, false);
  clock.advance(5000);
  assert.equal(controller.getState().playhead, 3.5);
  controller.play();
  clock.advance(500);
  assert.equal(controller.getState().playhead, 4);
});
test('stops at the project boundary without scheduling another frame', () => {
  const clock = fakeClock(), controller = playback.createPlaybackController(fixture().project, clock);
  controller.seek(19);
  controller.play();
  clock.advance(2000);
  assert.equal(controller.getState().playhead, 20);
  assert.equal(controller.getState().playing, false);
  assert.equal(clock.pending, 0);
});
test('restarts from zero when play is requested at the end', () => {
  const clock = fakeClock(), controller = playback.createPlaybackController(fixture().project, clock);
  controller.seek(20);
  controller.play();
  assert.equal(controller.getState().playhead, 0);
  assert.equal(controller.getState().playing, true);
});
test('synchronises only active, unmuted audio clips and their source times', () => {
  const f = fixture(), calls = [];
  const controller = playback.createPlaybackController(f.project, { audioAdapter: { sync: value => calls.push(value) } });
  controller.seek(4);
  const last = calls[calls.length - 1];
  assert.deepEqual(last.clips.map(item => item.clip.id), ['voice-clip']);
  assert.equal(last.clips[0].sourceTime, 3);
  assert.equal(last.playhead, 4);
});
test('audio adapter receives playing state on play, seek and pause', () => {
  const f = fixture(), clock = fakeClock(), calls = [];
  const controller = playback.createPlaybackController(f.project, {
    ...clock, audioAdapter: { sync: value => calls.push(value) }
  });
  controller.play();
  controller.seek(5);
  controller.pause();
  assert.equal(calls[0].playing, true);
  assert.equal(calls[1].playhead, 5);
  assert.equal(calls[calls.length - 1].playing, false);
});
test('updates duration and clamps playhead when a new project is loaded', () => {
  const f = fixture(), controller = playback.createPlaybackController(f.project);
  controller.seek(18);
  const next = structuredClone(f.project);
  next.timeline.duration = 10;
  controller.setProject(next);
  assert.equal(controller.getState().duration, 10);
  assert.equal(controller.getState().playhead, 10);
});
test('supports subscriptions and unsubscribe', () => {
  const controller = playback.createPlaybackController(fixture().project);
  const states = [], unsubscribe = controller.subscribe(state => states.push(state));
  controller.seek(2);
  unsubscribe();
  controller.seek(3);
  assert.equal(states.length, 1);
  assert.equal(states[0].playhead, 2);
});
test('derives duration from clips when the project duration is unset', () => {
  const f = fixture();
  f.project.timeline.duration = 0;
  assert.equal(playback.projectDuration(f.project), 10);
});
test('destroy cancels playback and rejects later control operations', () => {
  const clock = fakeClock(), controller = playback.createPlaybackController(fixture().project, clock);
  controller.play();
  controller.destroy();
  assert.equal(clock.pending, 0);
  assert.throws(() => controller.seek(1), /destroyed/);
});
