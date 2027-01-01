(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.NLAProjectModel = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const FORMAT = 'nla-production-project';
  const LEGACY_FORMAT = 'nla-studio-project';
  const VERSION = 3;
  const TRACK_KINDS = new Set(['audio', 'video', 'text']);
  const ASSET_KINDS = new Set(['audio', 'video', 'image', 'text']);

  function id(prefix) {
    const random = typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12);
    return (prefix ? prefix + '-' : '') + random;
  }
  function isoNow() { return new Date().toISOString(); }
  function cleanString(value, fallback) {
    return typeof value === 'string' && value.trim() ? value.trim() : fallback;
  }
  function createProject(options) {
    const o = options || {};
    const now = isoNow();
    return {
      format: FORMAT,
      version: VERSION,
      id: cleanString(o.id, id('project')),
      metadata: {
        title: cleanString(o.title, 'Untitled production'),
        productionType: cleanString(o.productionType, 'general'),
        createdAt: cleanString(o.createdAt, now),
        updatedAt: now
      },
      settings: {
        frame: { width: 1920, height: 1080 },
        frameRate: 30,
        sampleRate: 48000
      },
      assets: [],
      timeline: { duration: 0, tracks: [] },
      transcript: { segments: [] },
      extensions: {}
    };
  }
  function createTrack(kind, name) {
    if (!TRACK_KINDS.has(kind)) throw new Error('Unsupported track kind: ' + kind);
    return { id: id('track'), kind, name: cleanString(name, kind[0].toUpperCase() + kind.slice(1) + ' 1'), muted: false, clips: [] };
  }
  function createAsset(file, kind) {
    if (!file || typeof file !== 'object') throw new Error('A media file is required.');
    const resolvedKind = kind || (String(file.type || '').startsWith('audio/') ? 'audio' : String(file.type || '').startsWith('video/') ? 'video' : 'image');
    if (!ASSET_KINDS.has(resolvedKind)) throw new Error('Unsupported asset kind: ' + resolvedKind);
    return {
      id: id('asset'), kind: resolvedKind,
      name: cleanString(file.name, 'Untitled media'),
      mimeType: cleanString(file.type, 'application/octet-stream'),
      storageKey: null,
      size: Number.isFinite(file.size) ? file.size : null,
      duration: null
    };
  }
  function createClip(asset, options) {
    const o = options || {};
    const sourceStart = Math.max(0, Number(o.sourceStart) || 0);
    const sourceEnd = Math.max(sourceStart, Number(o.sourceEnd) || 0);
    return {
      id: id('clip'), assetId: asset.id,
      start: Math.max(0, Number(o.start) || 0),
      sourceStart, sourceEnd,
      gain: Number.isFinite(o.gain) ? o.gain : 1,
      fadeIn: Math.max(0, Number(o.fadeIn) || 0),
      fadeOut: Math.max(0, Number(o.fadeOut) || 0)
    };
  }
  function validateProject(project) {
    const errors = [];
    if (!project || typeof project !== 'object') return { valid: false, errors: ['Project must be an object.'] };
    if (project.format !== FORMAT) errors.push('Unsupported project format.');
    if (project.version !== VERSION) errors.push('Unsupported project version.');
    if (!cleanString(project.id, '')) errors.push('Project ID is missing.');
    if (!project.metadata || !cleanString(project.metadata.title, '')) errors.push('Project title is missing.');
    if (!Array.isArray(project.assets)) errors.push('Assets must be an array.');
    if (!project.timeline || !Array.isArray(project.timeline.tracks)) errors.push('Timeline tracks must be an array.');
    const assetIds = new Set();
    (Array.isArray(project.assets) ? project.assets : []).forEach((asset, i) => {
      if (!asset || !cleanString(asset.id, '')) errors.push('Asset ' + i + ' has no ID.');
      else if (assetIds.has(asset.id)) errors.push('Duplicate asset ID: ' + asset.id);
      else assetIds.add(asset.id);
      if (asset && !ASSET_KINDS.has(asset.kind)) errors.push('Asset ' + i + ' has an unsupported kind.');
      if (asset && !cleanString(asset.storageKey, '')) errors.push('Asset ' + i + ' has no storage key.');
    });
    (project.timeline && Array.isArray(project.timeline.tracks) ? project.timeline.tracks : []).forEach((track, ti) => {
      if (!track || !cleanString(track.id, '')) errors.push('Track ' + ti + ' has no ID.');
      if (track && !TRACK_KINDS.has(track.kind)) errors.push('Track ' + ti + ' has an unsupported kind.');
      if (!track || !Array.isArray(track.clips)) { errors.push('Track ' + ti + ' clips must be an array.'); return; }
      track.clips.forEach((clip, ci) => {
        if (!clip || !assetIds.has(clip.assetId)) errors.push('Track ' + ti + ' clip ' + ci + ' references a missing asset.');
        if (clip && (!Number.isFinite(clip.start) || clip.start < 0)) errors.push('Track ' + ti + ' clip ' + ci + ' has an invalid start.');
      });
    });
    return { valid: errors.length === 0, errors };
  }
  function adaptV2(legacy, options) {
    if (!legacy || legacy.format !== LEGACY_FORMAT || legacy.version !== 2 || !Array.isArray(legacy.layers)) {
      throw new Error('Unsupported legacy Studio project.');
    }
    const project = createProject({ title: options && options.title || 'Imported Studio project', productionType: 'music' });
    project.timeline.duration = Math.max(0, Number(legacy.duration) || 0);
    project.settings.frame = legacy.stage && Number.isFinite(legacy.stage.width) && Number.isFinite(legacy.stage.height)
      ? { width: legacy.stage.width, height: legacy.stage.height } : project.settings.frame;
    project.extensions.legacyStudioV2 = {
      layers: legacy.layers,
      lyrics: Array.isArray(legacy.lyrics) ? legacy.lyrics : []
    };
    if (legacy.audio && legacy.audio.dataUrl) {
      const asset = {
        id: id('asset'), kind: 'audio', name: cleanString(legacy.audio.name, 'Imported soundtrack'),
        mimeType: 'application/octet-stream', storageKey: null, size: null, duration: project.timeline.duration
      };
      project.assets.push(asset);
      const track = createTrack('audio', 'Original soundtrack');
      track.clips.push(createClip(asset, { sourceStart: 0, sourceEnd: project.timeline.duration }));
      project.timeline.tracks.push(track);
      project.extensions.legacyAudioDataUrl = legacy.audio.dataUrl;
    }
    project.transcript.segments = (Array.isArray(legacy.lyrics) ? legacy.lyrics : []).map(line => ({
      id: id('segment'), text: String(line.text || ''), start: Math.max(0, Number(line.start) || 0), end: Math.max(0, Number(line.end) || 0)
    }));
    return project;
  }
  return { FORMAT, VERSION, createProject, createTrack, createAsset, createClip, validateProject, adaptV2 };
});
