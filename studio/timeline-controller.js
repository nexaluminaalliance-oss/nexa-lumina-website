(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.NLATimelineController = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function clone(value) {
    if (typeof structuredClone === 'function') return structuredClone(value);
    return JSON.parse(JSON.stringify(value));
  }
  function makeId(prefix) {
    const token = typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
    return prefix + '-' + token;
  }
  function requireProject(project) {
    if (!project || !project.timeline || !Array.isArray(project.timeline.tracks) || !Array.isArray(project.assets)) {
      throw new Error('A valid production project is required.');
    }
  }
  function findTrack(project, trackId) {
    const track = project.timeline.tracks.find(item => item.id === trackId);
    if (!track) throw new Error('Track not found: ' + trackId);
    return track;
  }
  function findClip(track, clipId) {
    const clip = track.clips.find(item => item.id === clipId);
    if (!clip) throw new Error('Clip not found: ' + clipId);
    return clip;
  }
  function getClipDuration(clip) {
    return Math.max(0, Number(clip.sourceEnd) - Number(clip.sourceStart));
  }
  function compatible(trackKind, assetKind) {
    return trackKind === assetKind || (trackKind === 'video' && assetKind === 'image');
  }
  function assertFiniteNonNegative(value, label) {
    if (!Number.isFinite(value) || value < 0) throw new Error(label + ' must be a finite non-negative number.');
  }
  function assertFits(project, clip, asset) {
    const duration = getClipDuration(clip);
    if (!(duration > 0)) throw new Error('Clip source range must have a positive duration.');
    if (Number.isFinite(asset.duration) && asset.duration >= 0 && clip.sourceEnd > asset.duration + 1e-6) {
      throw new Error('Clip source range exceeds the media duration.');
    }
    const projectDuration = Number(project.timeline.duration) || 0;
    if (projectDuration > 0 && clip.start + duration > projectDuration + 1e-6) {
      throw new Error('Clip extends beyond the project duration.');
    }
  }
  function addTrack(project, kind, name, index) {
    requireProject(project);
    if (!['audio', 'video', 'text'].includes(kind)) throw new Error('Unsupported track kind: ' + kind);
    const next = clone(project);
    const track = { id: makeId('track'), kind, name: String(name || (kind[0].toUpperCase() + kind.slice(1))), muted: false, clips: [] };
    const position = index === undefined ? next.timeline.tracks.length : index;
    if (!Number.isInteger(position) || position < 0 || position > next.timeline.tracks.length) throw new Error('Track position is out of range.');
    next.timeline.tracks.splice(position, 0, track);
    return { project: next, trackId: track.id };
  }
  function addClip(project, trackId, assetId, options) {
    requireProject(project);
    const track = findTrack(project, trackId);
    const asset = project.assets.find(item => item.id === assetId);
    if (!asset) throw new Error('Asset not found: ' + assetId);
    if (!compatible(track.kind, asset.kind)) throw new Error('Asset kind is not compatible with this track.');
    const o = options || {};
    const start = o.start === undefined ? 0 : Number(o.start);
    const sourceStart = o.sourceStart === undefined ? 0 : Number(o.sourceStart);
    const sourceEnd = o.sourceEnd === undefined ? Number(asset.duration) : Number(o.sourceEnd);
    assertFiniteNonNegative(start, 'Clip start');
    assertFiniteNonNegative(sourceStart, 'Source start');
    if (!Number.isFinite(sourceEnd) || sourceEnd <= sourceStart) throw new Error('Source end must be greater than source start.');
    const clip = {
      id: o.id || makeId('clip'), assetId, start, sourceStart, sourceEnd,
      gain: Number.isFinite(o.gain) ? o.gain : 1,
      fadeIn: Math.max(0, Number(o.fadeIn) || 0),
      fadeOut: Math.max(0, Number(o.fadeOut) || 0)
    };
    assertFits(project, clip, asset);
    const next = clone(project);
    findTrack(next, trackId).clips.push(clip);
    return { project: next, clipId: clip.id };
  }
  function moveClip(project, trackId, clipId, start) {
    requireProject(project);
    start = Number(start);
    assertFiniteNonNegative(start, 'Clip start');
    const next = clone(project), track = findTrack(next, trackId), clip = findClip(track, clipId);
    const asset = next.assets.find(item => item.id === clip.assetId);
    clip.start = start;
    assertFits(next, clip, asset);
    return next;
  }
  function trimClip(project, trackId, clipId, range) {
    requireProject(project);
    const next = clone(project), track = findTrack(next, trackId), clip = findClip(track, clipId);
    const asset = next.assets.find(item => item.id === clip.assetId);
    const start = range && range.start !== undefined ? Number(range.start) : clip.start;
    const sourceStart = range && range.sourceStart !== undefined ? Number(range.sourceStart) : clip.sourceStart;
    const sourceEnd = range && range.sourceEnd !== undefined ? Number(range.sourceEnd) : clip.sourceEnd;
    assertFiniteNonNegative(start, 'Clip start');
    assertFiniteNonNegative(sourceStart, 'Source start');
    if (!Number.isFinite(sourceEnd) || sourceEnd <= sourceStart) throw new Error('Trimmed source range must have a positive duration.');
    clip.start = start; clip.sourceStart = sourceStart; clip.sourceEnd = sourceEnd;
    clip.fadeIn = Math.min(clip.fadeIn || 0, getClipDuration(clip));
    clip.fadeOut = Math.min(clip.fadeOut || 0, getClipDuration(clip));
    assertFits(next, clip, asset);
    return next;
  }
  function splitClip(project, trackId, clipId, timelineTime, secondClipId) {
    requireProject(project);
    timelineTime = Number(timelineTime);
    if (!Number.isFinite(timelineTime)) throw new Error('Split time must be finite.');
    const next = clone(project), track = findTrack(next, trackId), clip = findClip(track, clipId);
    const duration = getClipDuration(clip), offset = timelineTime - clip.start;
    if (!(offset > 0 && offset < duration)) throw new Error('Split point must be inside the clip.');
    const sourceSplit = clip.sourceStart + offset;
    const second = Object.assign({}, clip, {
      id: secondClipId || makeId('clip'), start: timelineTime, sourceStart: sourceSplit,
      fadeIn: 0
    });
    clip.sourceEnd = sourceSplit;
    clip.fadeOut = 0;
    track.clips.splice(track.clips.findIndex(item => item.id === clipId) + 1, 0, second);
    return { project: next, clipIds: [clipId, second.id] };
  }
  function removeClip(project, trackId, clipId) {
    requireProject(project);
    const next = clone(project), track = findTrack(next, trackId);
    const index = track.clips.findIndex(item => item.id === clipId);
    if (index < 0) throw new Error('Clip not found: ' + clipId);
    track.clips.splice(index, 1);
    return next;
  }
  function reorderTrack(project, trackId, toIndex) {
    requireProject(project);
    const next = clone(project), tracks = next.timeline.tracks;
    if (!Number.isInteger(toIndex) || toIndex < 0 || toIndex >= tracks.length) throw new Error('Track position is out of range.');
    const fromIndex = tracks.findIndex(item => item.id === trackId);
    if (fromIndex < 0) throw new Error('Track not found: ' + trackId);
    const moved = tracks.splice(fromIndex, 1)[0];
    tracks.splice(toIndex, 0, moved);
    return next;
  }
  function setTrackMuted(project, trackId, muted) {
    requireProject(project);
    if (typeof muted !== 'boolean') throw new Error('Track mute state must be boolean.');
    const next = clone(project);
    findTrack(next, trackId).muted = muted;
    return next;
  }
  function validateTimeline(project) {
    const errors = [];
    try { requireProject(project); } catch (error) { return { valid: false, errors: [error.message] }; }
    const trackIds = new Set(), clipIds = new Set(), assetIds = new Set(project.assets.map(asset => asset.id));
    project.timeline.tracks.forEach((track, ti) => {
      if (!track || typeof track.id !== 'string' || !track.id) errors.push('Track ' + ti + ' has no ID.');
      else if (trackIds.has(track.id)) errors.push('Duplicate track ID: ' + track.id);
      else trackIds.add(track.id);
      if (!track || !['audio', 'video', 'text'].includes(track.kind)) errors.push('Track ' + ti + ' has an unsupported kind.');
      if (!track || !Array.isArray(track.clips)) { errors.push('Track ' + ti + ' clips must be an array.'); return; }
      track.clips.forEach((clip, ci) => {
        const label = 'Track ' + ti + ' clip ' + ci;
        if (!clip || typeof clip.id !== 'string' || !clip.id) { errors.push(label + ' has no ID.'); return; }
        if (clipIds.has(clip.id)) errors.push('Duplicate clip ID: ' + clip.id);
        clipIds.add(clip.id);
        const asset = project.assets.find(item => item.id === clip.assetId);
        if (!asset || !assetIds.has(clip.assetId)) { errors.push(label + ' references a missing asset.'); return; }
        if (!compatible(track.kind, asset.kind)) errors.push(label + ' uses an incompatible asset kind.');
        try { assertFits(project, clip, asset); } catch (error) { errors.push(label + ': ' + error.message); }
      });
    });
    return { valid: errors.length === 0, errors };
  }
  return { getClipDuration, addTrack, addClip, moveClip, trimClip, splitClip, removeClip, reorderTrack, setTrackMuted, validateTimeline };
});
