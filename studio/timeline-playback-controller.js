(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.NLATimelinePlaybackController = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function validateProject(project) {
    if (!project || !project.timeline || !Array.isArray(project.timeline.tracks)) {
      throw new Error('A production project with timeline tracks is required.');
    }
  }
  function clipDuration(clip) {
    return Math.max(0, Number(clip.sourceEnd) - Number(clip.sourceStart));
  }
  function clipEnd(clip) {
    return Number(clip.start) + clipDuration(clip);
  }
  function projectDuration(project) {
    const declared = Number(project.timeline.duration) || 0;
    if (declared > 0) return declared;
    return project.timeline.tracks.reduce((end, track) =>
      Math.max(end, ...(track.clips || []).map(clipEnd), 0), 0);
  }
  function defaultSchedule(callback) {
    if (typeof requestAnimationFrame === 'function') return requestAnimationFrame(callback);
    return setTimeout(() => callback(typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now()), 16);
  }
  function defaultCancel(handle) {
    if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(handle);
    else clearTimeout(handle);
  }

  function createPlaybackController(initialProject, options) {
    validateProject(initialProject);
    const config = options || {};
    const now = typeof config.now === 'function' ? config.now : () => (typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now());
    const schedule = typeof config.scheduleFrame === 'function' ? config.scheduleFrame : defaultSchedule;
    const cancel = typeof config.cancelFrame === 'function' ? config.cancelFrame : defaultCancel;
    const audio = config.audioAdapter || null;
    const listeners = new Set();
    let project = initialProject;
    let duration = projectDuration(project);
    let playhead = 0;
    let playing = false;
    let anchorTime = 0;
    let anchorPlayhead = 0;
    let frameHandle = null;
    let destroyed = false;

    function clamp(value) {
      const number = Number(value);
      if (!Number.isFinite(number)) throw new Error('Playhead must be a finite number.');
      return Math.min(duration, Math.max(0, number));
    }
    function activeClips(at) {
      const active = [];
      for (const track of project.timeline.tracks) {
        for (const clip of track.clips || []) {
          const start = Number(clip.start), end = clipEnd(clip);
          if (at + 1e-9 >= start && at < end - 1e-9) {
            const asset = (project.assets || []).find(item => item.id === clip.assetId) || null;
            active.push({
              trackId: track.id, trackKind: track.kind, trackMuted: track.muted === true,
              clip, asset, timelineTime: at, sourceTime: Number(clip.sourceStart) + (at - start)
            });
          }
        }
      }
      return active;
    }
    function snapshot() {
      return { playhead, duration, playing, activeClips: activeClips(playhead) };
    }
    function emit() {
      const state = snapshot();
      listeners.forEach(listener => listener(state));
      return state;
    }
    function syncAudio() {
      if (!audio || typeof audio.sync !== 'function') return;
      const clips = activeClips(playhead).filter(item =>
        item.trackKind === 'audio' && !item.trackMuted && item.asset && item.asset.kind === 'audio');
      audio.sync({ playhead, clips, playing });
    }
    function clearFrame() {
      if (frameHandle !== null) {
        cancel(frameHandle);
        frameHandle = null;
      }
    }
    function updateFromClock(timestamp) {
      if (!playing) return;
      const current = Number.isFinite(timestamp) ? timestamp : now();
      playhead = clamp(anchorPlayhead + Math.max(0, current - anchorTime) / 1000);
      if (playhead >= duration) {
        playhead = duration;
        playing = false;
        frameHandle = null;
        syncAudio();
        emit();
        return;
      }
      syncAudio();
      emit();
      frameHandle = schedule(updateFromClock);
    }
    function ensureAlive() {
      if (destroyed) throw new Error('Playback controller has been destroyed.');
    }

    return {
      getState: snapshot,
      getActiveClips: activeClips,
      subscribe(listener) {
        ensureAlive();
        if (typeof listener !== 'function') throw new Error('A playback listener is required.');
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
      setProject(nextProject) {
        ensureAlive();
        validateProject(nextProject);
        const nextDuration = projectDuration(nextProject);
        project = nextProject;
        duration = nextDuration;
        playhead = clamp(playhead);
        if (playing) {
          anchorTime = now();
          anchorPlayhead = playhead;
        }
        syncAudio();
        return emit();
      },
      seek(time) {
        ensureAlive();
        playhead = clamp(time);
        if (playing) {
          anchorTime = now();
          anchorPlayhead = playhead;
        }
        syncAudio();
        return emit();
      },
      play() {
        ensureAlive();
        if (playing || duration <= 0) return snapshot();
        if (playhead >= duration) playhead = 0;
        playing = true;
        anchorTime = now();
        anchorPlayhead = playhead;
        syncAudio();
        emit();
        frameHandle = schedule(updateFromClock);
        return snapshot();
      },
      pause() {
        ensureAlive();
        if (!playing) return snapshot();
        playhead = clamp(anchorPlayhead + Math.max(0, now() - anchorTime) / 1000);
        playing = false;
        clearFrame();
        syncAudio();
        return emit();
      },
      stop() {
        ensureAlive();
        playing = false;
        clearFrame();
        playhead = 0;
        syncAudio();
        return emit();
      },
      destroy() {
        if (destroyed) return;
        playing = false;
        clearFrame();
        if (audio && typeof audio.stop === 'function') audio.stop();
        listeners.clear();
        destroyed = true;
      }
    };
  }

  return { createPlaybackController, projectDuration };
});
