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
    let next = timeline.moveClip(project, trackId, clipId, start);
    const current = next.timeline.tracks.find(item => item.id === trackId).clips.find(item => item.id === clipId);
    next = timeline.trimClip(next, trackId, clipId, {
      start,
      sourceStart: current.sourceStart,
      sourceEnd: current.sourceStart + duration
    });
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

  return { addVisualTrack, applyClipEdit, applyStoredEdits };
});
