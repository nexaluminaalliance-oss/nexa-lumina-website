'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const audio = require('../audio-timeline.js');

test('computes source offset and remaining duration for a playhead inside a clip', () => {
  assert.deepEqual(audio.clipWindow({ start: 5, sourceStart: 2, sourceEnd: 12 }, 8), {
    delay: 0, offset: 5, duration: 7, clipDuration: 10, elapsed: 3, start: 5
  });
});

test('schedules a future clip without advancing its source offset', () => {
  assert.deepEqual(audio.clipWindow({ start: 9, sourceStart: 4, sourceEnd: 14 }, 3), {
    delay: 6, offset: 4, duration: 10, clipDuration: 10, elapsed: 0, start: 9
  });
});

test('ignores clips that have already ended or have no source duration', () => {
  assert.equal(audio.clipWindow({ start: 1, sourceStart: 0, sourceEnd: 4 }, 5), null);
  assert.equal(audio.clipWindow({ start: 1, sourceStart: 3, sourceEnd: 3 }, 1), null);
});

test('calculates gain with fade-in and fade-out envelopes', () => {
  const clip = { sourceStart: 0, sourceEnd: 10, gain: 0.8, fadeIn: 2, fadeOut: 4 };
  assert.equal(audio.gainAt(clip, 0), 0);
  assert.equal(audio.gainAt(clip, 1), 0.4);
  assert.equal(audio.gainAt(clip, 3), 0.8);
  assert.ok(Math.abs(audio.gainAt(clip, 7) - 0.6) < 1e-9);
  assert.equal(audio.gainAt(clip, 8), 0.4);
  assert.equal(audio.gainAt(clip, 10), 0);
});

test('schedules independent audio tracks, respects mute and stops all sources', () => {
  const calls = [];
  const context = {
    currentTime: 20,
    createBufferSource() {
      return {
        connect(target) { calls.push(['connect-source', target]); },
        start(...args) { calls.push(['start', ...args]); },
        stop() { calls.push(['stop']); },
        disconnect() { calls.push(['disconnect']); }
      };
    },
    createGain() {
      return {
        gain: { setValueAtTime(...args) { calls.push(['set', ...args]); }, linearRampToValueAtTime(...args) { calls.push(['ramp', ...args]); } },
        connect(target) { calls.push(['connect-gain', target]); }
      };
    }
  };
  const destination = {};
  const bufferA = {}, bufferB = {};
  const project = { timeline: { tracks: [
    { kind: 'audio', muted: false, clips: [{ assetId: 'a', start: 0, sourceStart: 0, sourceEnd: 5, gain: 1 }] },
    { kind: 'audio', muted: true, clips: [{ assetId: 'b', start: 0, sourceStart: 0, sourceEnd: 5 }] },
    { kind: 'audio', muted: false, clips: [{ assetId: 'b', start: 2, sourceStart: 1, sourceEnd: 4, gain: 0.5 }] }
  ] } };
  const session = audio.schedule(project, new Map([['a', bufferA], ['b', bufferB]]), context, destination, 0);
  assert.equal(session.count, 2);
  const starts = calls.filter(call => call[0] === 'start');
  assert.deepEqual(starts, [['start', 20, 0, 5], ['start', 22, 1, 3]]);
  session.stop();
  assert.equal(calls.filter(call => call[0] === 'stop').length, 2);
});
