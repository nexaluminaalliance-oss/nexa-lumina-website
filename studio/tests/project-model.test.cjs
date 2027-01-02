'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const model = require('../project-model.js');

test('creates a named version 3 project with stable identity', () => {
  const project = model.createProject({ title: 'Pilot episode', productionType: 'podcast' });
  assert.equal(project.format, 'nla-production-project');
  assert.equal(project.version, 3);
  assert.equal(project.metadata.title, 'Pilot episode');
  assert.equal(project.metadata.productionType, 'podcast');
  assert.ok(project.id);
});

test('models an imported audio asset and its timeline clip', () => {
  const project = model.createProject({ title: 'Podcast pilot' });
  const asset = model.createAsset({ name: 'recording.mp3', type: 'audio/mpeg', size: 4096 }, 'audio');
  asset.storageKey = asset.id;
  project.assets.push(asset);
  const track = model.createTrack('audio', 'Recording');
  track.clips.push(model.createClip(asset, { start: 0, sourceStart: 0, sourceEnd: 42 }));
  project.timeline.tracks.push(track);
  assert.equal(model.validateProject(project).valid, true);
  assert.equal(project.timeline.tracks[0].clips[0].assetId, asset.id);
});

test('detects missing asset references and missing storage keys', () => {
  const project = model.createProject();
  const asset = model.createAsset({ name: 'audio.wav', type: 'audio/wav' }, 'audio');
  project.assets.push(asset);
  const track = model.createTrack('audio');
  track.clips.push(model.createClip(asset));
  project.timeline.tracks.push(track);
  const result = model.validateProject(project);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some(error => error.includes('storage key')));
  project.assets[0].storageKey = asset.id;
  project.timeline.tracks[0].clips[0].assetId = 'missing';
  assert.ok(model.validateProject(project).errors.some(error => error.includes('missing asset')));
});

test('adapts existing Studio v2 content without discarding legacy data', () => {
  const project = model.adaptV2({
    format: 'nla-studio-project', version: 2, duration: 60,
    stage: { width: 960, height: 540 }, layers: [{ type: 'text', text: 'Title' }],
    audio: { name: 'old.wav', dataUrl: 'data:audio/wav;base64,AA==' },
    lyrics: [{ text: 'Hello', start: 1, end: 2 }]
  });
  assert.equal(project.timeline.duration, 60);
  assert.equal(project.extensions.legacyStudioV2.layers[0].text, 'Title');
  assert.equal(project.extensions.legacyAudioDataUrl, 'data:audio/wav;base64,AA==');
  assert.equal(project.transcript.segments[0].text, 'Hello');
});

test('rejects unsupported legacy formats', () => {
  assert.throws(() => model.adaptV2({ format: 'other', version: 2, layers: [] }), /Unsupported legacy/);
});

test('exposes a separate IndexedDB repository for project and media records', () => {
  const store = require('../project-store.js');
  assert.equal(store.DB_NAME, 'nla-smart-production-desk');
  for (const method of ['open', 'saveProject', 'saveAsset', 'getProject', 'getAsset', 'listProjects', 'deleteProject']) {
    assert.equal(typeof store[method], 'function');
  }
});

test('Studio connects new storage and retains the v2 recovery fallback', () => {
  const fs = require('node:fs');
  const html = fs.readFileSync(require('node:path').join(__dirname, '..', 'index.html'), 'utf8');
  assert.match(html, /project-model\.js/);
  assert.match(html, /project-store\.js/);
  assert.match(html, /NLA_CURRENT_PROJECT_ID/);
  assert.match(html, /saveAsset\(/);
  assert.match(html, /saveProject\(/);
  assert.match(html, /getAsset\(/);
  assert.match(html, /getProject\(/);
  assert.match(html, /nlaReadLegacy/);
  assert.match(html, /assetStorageKey/);
});

test('supports a device-local library of independently identified productions', () => {
  const fs = require('node:fs');
  const html = fs.readFileSync(require('node:path').join(__dirname, '..', 'index.html'), 'utf8');
  assert.match(html, /let NLA_CURRENT_PROJECT_ID=/);
  assert.match(html, /nla-active-project-id/);
  assert.match(html, /project\.metadata\.productionType=nlaProductionType/);
  assert.match(html, /NLAStudioProjectAPI/);
  assert.match(html, /async createProject\(title,productionType\)/);
  assert.match(html, /async openProject\(projectId\)/);
  assert.match(html, /NLA_CURRENT_PROJECT_ID\+'-asset-audio-main'/);
  assert.match(html, /NLA_CURRENT_PROJECT_ID\+'-asset-'\+layer\.id/);
  const shell = fs.readFileSync(require('node:path').join(__dirname, '..', 'workspace-shell.js'), 'utf8');
  for (const id of ['libraryProjectTitle','libraryProjectType','libraryProjectSelect','createProductionProject','openProductionProject','saveProductionDetails']) {
    assert.match(shell, new RegExp(id));
  }
});

test('renders visible video, text and audio timeline lanes from the stored project', () => {
  const fs = require('node:fs');
  const html = fs.readFileSync(require('node:path').join(__dirname, '..', 'index.html'), 'utf8');
  for (const id of ['timelineTitle', 'videoLane', 'textLane', 'audioLane', 'timelineAssets']) {
    assert.match(html, new RegExp('id="' + id + '"'));
  }
  assert.match(html, /function nlaRenderTimeline\(project\)/);
  assert.match(html, /nlaRenderTimeline\(savedProject\)/);
  assert.match(html, /nlaRenderTimeline\(project\)/);
});

test('timeline clips are keyboard-accessible controls with seek and selection actions', () => {
  const fs = require('node:fs');
  const html = fs.readFileSync(require('node:path').join(__dirname, '..', 'index.html'), 'utf8');
  assert.match(html, /document\.createElement\('button'\)/);
  assert.match(html, /setAttribute\('aria-label'/);
  assert.match(html, /addEventListener\('click',\(\)=>onSelect\?\.\(\)\)/);
  assert.match(html, /if\(track\.kind==='audio'/);
  assert.match(html, /if\(track\.kind==='video'/);
  assert.match(html, /'text-clip',\(\)=>\{nlaSelectClip/);
});

test('timeline clip editor validates, applies and persists timing edits', () => {
  const fs = require('node:fs');
  const html = fs.readFileSync(require('node:path').join(__dirname, '..', 'index.html'), 'utf8');
  assert.match(html, /id="clipStart"/);
  assert.match(html, /id="clipDuration"/);
  assert.match(html, /id="applyClipEdit"/);
  assert.match(html, /function nlaApplyClipEdit\(\)/);
  assert.match(html, /start\+duration>total/);
  assert.match(html, /extensions\.timelineEdits\[nlaSelectedClip/);
  assert.match(html, /previous\?\.extensions\?\.timelineEdits/);
  assert.match(html, /clip-audio-main/);
  assert.match(html, /segment\.id='segment-'\+index/);
});

test('image media is represented as a selectable video-lane clip', () => {
  const fs = require('node:fs');
  const html = fs.readFileSync(require('node:path').join(__dirname, '..', 'index.html'), 'utf8');
  assert.match(html, /const visualAssets=project\.assets\.filter\(asset=>asset\.kind==='image'\)/);
  assert.match(html, /model\.createTrack\('video','Visuals'\)/);
  assert.match(html, /clip\.id='clip-video-'/);
  assert.match(html, /This clip cannot be longer than its source media/);
});

test('timeline selection survives autosave refresh using stable clip identity', () => {
  const fs = require('node:fs');
  const html = fs.readFileSync(require('node:path').join(__dirname, '..', 'index.html'), 'utf8');
  assert.match(html, /const selectedId=nlaSelectedClip/);
  assert.match(html, /find\(item=>item\.id===selectedId\)/);
  assert.match(html, /else if\(clipMatch\)nlaSelectClip\(clipMatch\)/);
});
