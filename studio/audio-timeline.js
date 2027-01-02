/* NLA Smart Production Desk — Web Audio timeline engine.
 * Schedules audio clips from the v3 project envelope without mutating project data.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.NLAAudioTimeline = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function finite(value, fallback) {
    return Number.isFinite(Number(value)) ? Number(value) : fallback;
  }

  function clipWindow(clip, playhead) {
    const start = Math.max(0, finite(clip && clip.start, 0));
    const sourceStart = Math.max(0, finite(clip && clip.sourceStart, 0));
    const sourceEnd = Math.max(sourceStart, finite(clip && clip.sourceEnd, sourceStart));
    const duration = sourceEnd - sourceStart;
    const head = Math.max(0, finite(playhead, 0));
    const elapsed = Math.max(0, head - start);
    if (duration <= 0 || elapsed >= duration) return null;
    return {
      delay: Math.max(0, start - head),
      offset: sourceStart + elapsed,
      duration: duration - elapsed,
      clipDuration: duration,
      elapsed,
      start
    };
  }

  function gainAt(clip, elapsed) {
    const base = Math.max(0, finite(clip && clip.gain, 1));
    const duration = Math.max(0, finite(clip && clip.sourceEnd, 0) - finite(clip && clip.sourceStart, 0));
    const fadeIn = Math.max(0, Math.min(duration, finite(clip && clip.fadeIn, 0)));
    const fadeOut = Math.max(0, Math.min(duration, finite(clip && clip.fadeOut, 0)));
    const time = Math.max(0, Math.min(duration, finite(elapsed, 0)));
    let envelope = 1;
    if (fadeIn > 0 && time < fadeIn) envelope = Math.min(envelope, time / fadeIn);
    if (fadeOut > 0 && time > duration - fadeOut) envelope = Math.min(envelope, (duration - time) / fadeOut);
    return Math.max(0, base * envelope);
  }

  function schedule(project, buffers, context, destination, playhead) {
    if (!context || !destination) throw new Error('An AudioContext and destination are required.');
    const head = Math.max(0, finite(playhead, 0));
    const baseTime = context.currentTime;
    const sources = [];
    const tracks = Array.isArray(project && project.timeline && project.timeline.tracks)
      ? project.timeline.tracks : [];

    for (const track of tracks) {
      if (!track || track.kind !== 'audio' || track.muted) continue;
      for (const clip of Array.isArray(track.clips) ? track.clips : []) {
        const buffer = buffers instanceof Map ? buffers.get(clip.assetId) : buffers && buffers[clip.assetId];
        const window = clipWindow(clip, head);
        if (!buffer || !window) continue;
        const source = context.createBufferSource();
        const gain = context.createGain();
        source.buffer = buffer;
        const clipGain = Math.max(0, finite(clip.gain, 1));
        const fadeIn = Math.max(0, Math.min(window.clipDuration, finite(clip.fadeIn, 0)));
        const fadeOut = Math.max(0, Math.min(window.clipDuration, finite(clip.fadeOut, 0)));
        const when = baseTime + window.delay;
        const elapsed = window.elapsed;
        const currentGain = gainAt(clip, elapsed);
        gain.gain.setValueAtTime(currentGain, when);
        if (fadeIn > elapsed && fadeIn > 0) {
          gain.gain.setValueAtTime(clipGain * Math.max(0, elapsed / fadeIn), when);
          gain.gain.linearRampToValueAtTime(clipGain, when + (fadeIn - elapsed));
        }
        const fadeOutStart = window.clipDuration - fadeOut;
        if (fadeOut > 0 && fadeOutStart >= elapsed) {
          gain.gain.setValueAtTime(clipGain, when + Math.max(0, fadeOutStart - elapsed));
          gain.gain.linearRampToValueAtTime(0, when + window.duration);
        } else if (fadeOut > 0) {
          gain.gain.linearRampToValueAtTime(0, when + window.duration);
        }
        source.connect(gain);
        gain.connect(destination);
        source.start(when, window.offset, window.duration);
        sources.push(source);
      }
    }

    let stopped = false;
    return {
      count: sources.length,
      stop() {
        if (stopped) return;
        stopped = true;
        for (const source of sources) {
          try { source.stop(); } catch (_) {}
          try { source.disconnect(); } catch (_) {}
        }
      }
    };
  }

  return { clipWindow, gainAt, schedule };
});
