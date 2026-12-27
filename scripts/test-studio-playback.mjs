import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const html = fs.readFileSync("studio/index.html", "utf8");
const application = [...html.matchAll(/<script>([\s\S]*?)<\/script>/gi)][0]?.[1];
assert.ok(application, "Studio inline application script must exist");

const drawnText = [];
const context = {
  clearRect() {},
  fillRect() {},
  save() {},
  restore() {},
  beginPath() {},
  moveTo() {},
  lineTo() {},
  stroke() {},
  translate() {},
  rotate() {},
  scale() {},
  setLineDash() {},
  strokeRect() {},
  strokeText() {},
  fillText(text) { drawnText.push(text); },
};

class Element {
  constructor(id = "") {
    this.id = id;
    this.children = [];
    this.style = {};
    this.value = "";
    this.textContent = "";
    this.disabled = false;
    this.hidden = false;
    this.files = [];
    this.currentTime = 0;
    this.duration = 0;
    this.paused = true;
    this.ended = false;
    this.src = "";
    this.listeners = new Map();
    this._className = "";
    this.classList = {
      add: token => this.setClass(token, true),
      remove: token => this.setClass(token, false),
      contains: token => this._className.split(/\s+/).includes(token),
    };
    this.nextSibling = { textContent: "" };
  }

  set className(value) { this._className = value; }
  get className() { return this._className; }
  set innerHTML(value) { this._innerHTML = value; this.children = []; }
  get innerHTML() { return this._innerHTML || ""; }
  setClass(token, enabled) {
    const tokens = new Set(this._className.split(/\s+/).filter(Boolean));
    if (enabled) tokens.add(token);
    else tokens.delete(token);
    this._className = [...tokens].join(" ");
  }
  getContext() { return context; }
  addEventListener(type, listener) {
    const listeners = this.listeners.get(type) || [];
    listeners.push(listener);
    this.listeners.set(type, listeners);
  }
  dispatch(type, event = {}) {
    for (const listener of this.listeners.get(type) || []) listener({ target: this, ...event });
  }
  append(...children) { this.children.push(...children); }
  setAttribute() {}
  removeAttribute(name) { if (name === "src") this.src = ""; }
  setPointerCapture() {}
  getBoundingClientRect() { return { left: 0, top: 0, width: 960, height: 540 }; }
  click() { this.clicked = true; }
  play() {
    this.paused = false;
    this.ended = false;
    this.dispatch("play");
    return Promise.resolve();
  }
  pause() {
    if (this.paused) return;
    this.paused = true;
    this.dispatch("pause");
  }
}

const elements = new Map();
const getElement = id => {
  if (!elements.has(id)) elements.set(id, new Element(id));
  return elements.get(id);
};
const pill = getElement("duration-pill");
const rafCallbacks = new Map();
let nextRaf = 1;
let savedProjectBlob;
let toastTimer = 1;

class FileReaderMock {
  readAsDataURL(file) {
    if (file.readError) {
      this.onerror?.();
      return;
    }
    this.result = file.dataUrl || "data:audio/mpeg;base64,c29uZw==";
    this.onload?.();
  }
}

const document = {
  getElementById: getElement,
  querySelector: selector => selector === ".head .pill" ? pill : null,
  createElement: tag => new Element(tag),
};
const savedRecords = new Map();
const restoredAudioBlob = new Blob(["restored soundtrack"], { type: "audio/mpeg" });
let activeProjectId = "restored-project";
savedRecords.set(activeProjectId, {
  id: activeProjectId,
  revision: 4,
  audioBlob: restoredAudioBlob,
  audioName: "restored.mp3",
  playhead: 12,
  selectedLayer: "restored-title",
  project: {
    format: "nla-studio-project",
    version: 2,
    duration: 77,
    layers: [{
      id: "restored-title",
      type: "text",
      name: "Restored scene",
      text: "Restored scene",
      w: 300,
      h: 90,
      k: [
        { t: 0, x: 100, y: 150, s: 1, r: 0, o: 1 },
        { t: 77, x: 480, y: 270, s: 1, r: 0, o: 1 },
      ],
    }],
    lyrics: [],
  },
});
const window = {
  addEventListener() {},
  dispatchEvent() {},
  NlaProjectStore: {
    async saveProject(record) {
      savedRecords.set(record.id, structuredClone(record));
      activeProjectId = record.id;
    },
    async loadActiveProject() {
      return activeProjectId ? structuredClone(savedRecords.get(activeProjectId)) : null;
    },
  },
};
const sandbox = {
  document,
  window,
  navigator: {},
  localStorage: { getItem: () => null, setItem() {} },
  location: { protocol: "http:" },
  FileReader: FileReaderMock,
  Image: class {},
  Blob,
  atob,
  URL: {
    createObjectURL(blob) {
      if (blob.type === "application/json") savedProjectBlob = blob;
      return "blob:test";
    },
    revokeObjectURL() {},
  },
  requestAnimationFrame(callback) {
    const id = nextRaf++;
    rafCallbacks.set(id, callback);
    return id;
  },
  cancelAnimationFrame(id) { rafCallbacks.delete(id); },
  performance: { now: () => 0 },
  setTimeout: () => toastTimer++,
  clearTimeout() {},
  setInterval: () => 1,
  clearInterval() {},
  prompt: () => null,
  console,
};
vm.runInNewContext(application, sandbox, { filename: "studio-inline.js" });
await new Promise(resolve => setImmediate(resolve));

function advanceFrame(timestamp) {
  const next = rafCallbacks.entries().next().value;
  assert.ok(next, "Playback should schedule a canvas frame");
  const [id, callback] = next;
  rafCallbacks.delete(id);
  callback(timestamp);
}

const audio = getElement("audio");
const audioInput = getElement("audioFile");
assert.equal(Number(getElement("scrub").max), 77, "Startup should restore the saved project duration");
assert.equal(Number(getElement("scrub").value), 12, "Startup should restore the saved playhead");
assert.equal(audio.src, "data:audio/mpeg;base64,c29uZw==", "Startup should restore the soundtrack Blob");
assert.equal(getElement("layers").children.length, 1, "Startup should restore scene layers and keyframes");
assert.equal(getElement("chosen").textContent, "Restored scene", "Startup should restore the selected scene layer");
const shortSong = Object.assign(new Blob(["wav"], { type: "audio/wav" }), {
  name: "short-song.wav",
  dataUrl: "data:audio/wav;base64,d2F2",
});
audio.duration = 91.5;
audioInput.onchange({
  target: {
    files: [shortSong],
    value: "short-song.wav",
  },
});
audio.onloadedmetadata();
assert.equal(Number(getElement("scrub").max), 91.5, "WAV files should import with their decoded duration");

audio.duration = 247.25;
const fullSong = Object.assign(new Blob(["complete mp3"], { type: "audio/mpeg" }), {
  name: "full-song.mp3",
  dataUrl: "data:audio/mpeg;base64,c29uZw==",
});
audioInput.onchange({
  target: {
    files: [fullSong],
    value: "full-song.mp3",
  },
});
audio.onloadedmetadata();
await new Promise(resolve => setImmediate(resolve));
assert.equal(Number(getElement("scrub").max), 247.25, "Imports must retain songs longer than 120 seconds");
assert.match(getElement("audioInfo").textContent, /247\.3 seconds/, "The full duration must be shown");
assert.equal(savedRecords.get(activeProjectId).audioBlob.type, "audio/mpeg", "Autosave should store the imported File as an audio Blob");
const importedSource = audio.src;
audioInput.onchange({
  target: { files: [{ name: "oversize.mp3", type: "audio/mpeg", size: 21_000_000 }], value: "oversize.mp3" },
});
assert.equal(audio.src, importedSource, "Oversized audio must be rejected without replacing the current soundtrack");
audioInput.onchange({
  target: { files: [{ name: "not-audio.txt", type: "text/plain", size: 100 }], value: "not-audio.txt" },
});
assert.equal(audio.src, importedSource, "Files without a supported audio MIME type or extension must be rejected");

getElement("lyricText").value = "Final chorus";
getElement("lyricStart").value = "240";
getElement("lyricEnd").value = "245";
getElement("addLyric").onclick();
assert.equal(getElement("lyricList").children.length, 1, "A lyric near the end of the full song should be editable");

getElement("scrub").value = "242";
getElement("scrub").oninput({ target: getElement("scrub") });
getElement("play").onclick();
await Promise.resolve();
assert.equal(audio.paused, false, "Studio Play should start the soundtrack");
advanceFrame(1000);
assert.equal(Number(getElement("scrub").value), 242, "Canvas playback should follow the soundtrack clock");
assert.equal(getElement("tm").textContent, "242.0", "The displayed playhead should follow the soundtrack");
assert.ok(drawnText.includes("Final chorus"), "The preview should show the lyric active at the soundtrack time");
assert.ok(getElement("lyricList").children[0].classList.contains("lyric-active"), "The lyric row should follow playback");

getElement("play").onclick();
assert.equal(audio.paused, true, "Studio Pause should pause the soundtrack");
assert.equal(getElement("play").textContent, "▶ Play", "The transport should show the paused state");
getElement("play").onclick();
await Promise.resolve();
assert.equal(audio.paused, false, "Studio Resume should resume the soundtrack");
assert.equal(audio.currentTime, 242, "Resume should keep the current position");
advanceFrame(2000);

getElement("play").onclick();
assert.equal(audio.paused, true, "Studio Pause should pause before testing native playback");
audio.play();
audio.currentTime = 243;
advanceFrame(3000);
assert.equal(Number(getElement("scrub").value), 243, "Native audio controls should update the scrubber");
assert.equal(getElement("tm").textContent, "243.0", "Native audio controls should update the playhead");
audio.pause();
assert.equal(getElement("play").textContent, "▶ Play", "Native pause should update the Studio transport");

const scrub = getElement("scrub");
scrub.value = "241";
scrub.oninput({ target: scrub });
assert.equal(audio.currentTime, 241, "Scrubbing should seek the soundtrack");
assert.equal(getElement("tm").textContent, "241.0", "Scrubbing should seek the visible playhead");
assert.equal(getElement("lyricList").children[0].classList.contains("lyric-active"), true, "Seeking into a lyric should highlight it");

audio.currentTime = audio.duration;
audio.paused = true;
audio.ended = true;
audio.dispatch("ended");
assert.equal(Number(scrub.value), 247.25, "End-of-song should leave the playhead at the full duration");
assert.equal(getElement("play").textContent, "▶ Play", "End-of-song should reset the transport state");

getElement("save").onclick();
assert.ok(savedProjectBlob, "Saving should create a project file");
const savedProject = JSON.parse(await savedProjectBlob.text());
assert.equal(savedProject.duration, 247.25, "Saved projects should retain the full song duration");
assert.equal(savedProject.lyrics[0].start, 240, "Saved projects should retain lyric start timing");
assert.equal(savedProject.lyrics[0].end, 245, "Saved projects should retain lyric end timing");

const projectIdsBeforeImport = new Set(savedRecords.keys());
getElement("projectFile").onchange({
  target: {
    files: [{ text: async () => JSON.stringify(savedProject) }],
    value: "project.json",
  },
});
await new Promise(resolve => setImmediate(resolve));
assert.equal(Number(scrub.max), 247.25, "Reopened projects should restore the full duration");
assert.equal(audio.src, "data:audio/mpeg;base64,c29uZw==", "Reopened projects should restore the soundtrack");
assert.equal(getElement("lyricList").children[0].children[0].value, "Final chorus", "Reopened projects should restore lyric text");
assert.equal(Number(getElement("lyricList").children[0].children[1].value), 240, "Reopened projects should restore lyric timing");
assert.ok(savedRecords.size >= projectIdsBeforeImport.size + 1, "Import should create a separately saved project");
assert.ok([...projectIdsBeforeImport].every(id => savedRecords.has(id)), "Import must retain the previously saved project");
assert.ok(!projectIdsBeforeImport.has(activeProjectId), "Import must not overwrite the previously active project");
assert.ok(savedRecords.get(activeProjectId).audioBlob instanceof Blob, "Autosaved projects should store the soundtrack as a Blob");

audio.duration = Number.NaN;
audioInput.onchange({
  target: { files: [{ name: "broken.mp3", type: "audio/mpeg", size: 100 }], value: "broken.mp3" },
});
audio.onloadedmetadata();
assert.equal(audio.src, "", "Audio without a finite decoded duration must be rejected");

console.log("PASS: full-song audio import and duration display");
console.log("PASS: soundtrack-clock playback, pause, resume, native controls, seeking, and end state");
console.log("PASS: lyric preview synchronization and project save/reopen");
