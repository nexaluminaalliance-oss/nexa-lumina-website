(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.NLATimelineProjectIntegration = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function requireDependencies() {
    if (typeof NLATimelineController === 'undefined') {
      throw new Error('Timeline controller did not load.');
    }
    return NLATimelineController;
  }

  function addVisualTrack(project, assetIds, duration) {
    const timeline = requireDependencies();
    if (!Array.isArray(assetIds)) throw new Error('Visual asset IDs must be an array.');
    if (project.timeline.tracks.some(track => track.id === 'track-video-main')) {
      throw new Error('The main visual track already exists.');
    }
    const created = timeline.addTrack(project, 'video', 'Visuals');
    let next = created.project;
    const track = next.timeline.tracks.find(item => item.id === created.trackId);
    track.id = 'track-video-main';
    assetIds.forEach((assetId, index) => {
      const result = timeline.addClip(next, track.id, assetId, {
        id: 'clip-video-' + index,
        start: 0,
        sourceStart: 0,
        sourceEnd: duration
      });
      next = result.project;
    });
    return next;
  }

  function applyClipEdit(project, trackId, clipId, edit) {
    const timeline = requireDependencies();
    const track = project.timeline.tracks.find(item => item.id === trackId);
    const clip = track && track.clips.find(item => item.id === clipId);
    if (!clip) throw new Error('Clip not found: ' + clipId);
    const start = Number(edit && edit.start);
    const duration = Number(edit && edit.duration);
    if (!Number.isFinite(duration) || duration <= 0) {
      throw new Error('Clip duration must be a positive number.');
    }
    let next = timeline.trimClip(project, trackId, clipId, {
      sourceStart: clip.sourceStart,
      sourceEnd: clip.sourceStart + duration
    });
    next = timeline.moveClip(next, trackId, clipId, start);
    return next;
  }

  function applyStoredOperations(project, operations) {
    const timeline = requireDependencies();
    let next = project;
    for (const operation of operations || []) {
      if (operation.type === 'move') {
        next = timeline.moveClip(next, operation.trackId, operation.clipId, operation.start);
      } else if (operation.type === 'trim') {
        next = timeline.trimClip(next, operation.trackId, operation.clipId, {
          start: operation.start,
          sourceStart: operation.sourceStart,
          sourceEnd: operation.sourceEnd
        });
      } else if (operation.type === 'edit') {
        next = applyClipEdit(next, operation.trackId, operation.clipId, {
          start: operation.start,
          duration: operation.duration
        });
      } else if (operation.type === 'split') {
        next = timeline.splitClip(next, operation.trackId, operation.clipId, operation.time, operation.secondClipId).project;
      } else {
        throw new Error('Unsupported stored timeline operation: ' + operation.type);
      }
    }
    return next;
  }

  function applyStoredSplits(project, splits) {
    const timeline = requireDependencies();
    let next = project;
    for (const [rootClipId, splitTimes] of Object.entries(splits || {})) {
      if (!Array.isArray(splitTimes)) throw new Error('Stored split points must be arrays.');
      const initialTrack = next.timeline.tracks.find(item => item.clips.some(clip => clip.id === rootClipId));
      if (!initialTrack) throw new Error('Stored split clip was not found: ' + rootClipId);
      splitTimes.forEach((time, index) => {
        const track = next.timeline.tracks.find(item => item.id === initialTrack.id);
        const target = track.clips.find(clip => {
          const end = clip.start + timeline.getClipDuration(clip);
          return time > clip.start + 1e-6 && time < end - 1e-6;
        });
        if (!target) throw new Error('Stored split point is outside its clip: ' + time);
        next = timeline.splitClip(next, track.id, target.id, time, rootClipId + '-split-' + (index + 1)).project;
      });
    }
    return next;
  }

  function applyStoredEdits(project, edits) {
    let next = project;
    const targets = [];
    for (const track of project.timeline.tracks || []) {
      for (const clip of track.clips || []) {
        if (edits && edits[clip.id]) targets.push({ trackId: track.id, clipId: clip.id, edit: edits[clip.id] });
      }
    }
    for (const target of targets) {
      next = applyClipEdit(next, target.trackId, target.clipId, target.edit);
    }
    return next;
  }

  return { addVisualTrack, applyClipEdit, applyStoredOperations, applyStoredSplits, applyStoredEdits };
});
