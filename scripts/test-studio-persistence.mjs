import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const source = fs.readFileSync("studio/project-store.js", "utf8");
new vm.Script(source, { filename: "studio-project-store.js" });
const html = fs.readFileSync("studio/index.html", "utf8");
assert.ok(html.includes('<script src="./project-store.js"></script>'), "Studio must load the persistence module");
assert.ok(html.includes("audioBlob=f"), "The original imported File must be saved as an audio Blob");
assert.ok(html.includes("await window.NlaProjectStore.loadActiveProject()"), "Startup must restore the active project");
assert.ok(html.includes("workspace.inert=true") && html.includes("workspace.inert=false"), "Editing must stay locked during startup restoration");
assert.ok(html.includes("window.addEventListener('pagehide',flushProjectSave)"), "Page hide must flush pending project saves");
assert.ok(html.includes("document.addEventListener?.('visibilitychange'"), "Backgrounding the page must flush pending project saves");

class FakeRequest {
  result;
  error;
  onsuccess;
  onerror;
}

class FakeDatabase {
  constructor() {
    this.stores = new Map();
    this.nextTransactionFailure = null;
    this.objectStoreNames = {
      contains: name => this.stores.has(name),
    };
    this.closed = false;
  }

  createObjectStore(name, { keyPath }) {
    this.stores.set(name, { keyPath, values: new Map() });
  }

  close() {
    this.closed = true;
  }

  transaction(names, mode) {
    if (this.closed) throw new Error("Database connection is closed.");
    return new FakeTransaction(this, names, mode);
  }
}

class FakeTransaction {
  constructor(database, names, mode) {
    this.database = database;
    this.names = names;
    this.mode = mode;
    this.operations = [];
    this.error = null;
    this.oncomplete = null;
    this.onerror = null;
    this.onabort = null;
    this.failure = mode === "readwrite" ? database.nextTransactionFailure : null;
    if (mode === "readwrite") database.nextTransactionFailure = null;
    setTimeout(() => this.finish(), 0);
  }

  objectStore(name) {
    assert.ok(this.names.includes(name), `Transaction does not include ${name}`);
    const store = this.database.stores.get(name);
    assert.ok(store, `Missing object store ${name}`);
    return {
      put: value => {
        this.operations.push({ store, key: value[store.keyPath], value: structuredClone(value) });
      },
      get: key => {
        const request = new FakeRequest();
        queueMicrotask(() => {
          request.result = structuredClone(store.values.get(key));
          request.onsuccess?.({ target: request });
        });
        return request;
      },
    };
  }

  finish() {
    if (this.failure) {
      this.error = new Error(`Injected transaction ${this.failure}.`);
      if (this.failure === "error") this.onerror?.({ target: this });
      this.onabort?.({ target: this });
      return;
    }
    if (this.mode === "readwrite") {
      for (const operation of this.operations) {
        operation.store.values.set(operation.key, operation.value);
      }
    }
    this.oncomplete?.({ target: this });
  }
}

class FakeIndexedDB {
  constructor() {
    this.database = new FakeDatabase();
  }

  open() {
    const request = new FakeRequest();
    queueMicrotask(() => {
      request.result = this.database;
      request.onupgradeneeded?.({ target: request });
      setTimeout(() => request.onsuccess?.({ target: request }), 0);
    });
    return request;
  }
}

const indexedDB = new FakeIndexedDB();
const sandbox = {
  window: { indexedDB },
  structuredClone,
  setTimeout,
  queueMicrotask,
};
vm.runInNewContext(source, sandbox, { filename: "studio-project-store.js" });
const store = sandbox.window.NlaProjectStore;

const audioBlob = new Blob(["complete soundtrack bytes"], { type: "audio/mpeg" });
const recordA = {
  id: "project-a",
  revision: 1,
  project: {
    format: "nla-studio-project",
    version: 2,
    duration: 253,
    layers: [{
      id: "scene-title",
      type: "text",
      text: "Chorus",
      src: "data:image/png;base64,aW1hZ2U=",
      k: [{ t: 0, x: 100, y: 150 }, { t: 45, x: 480, y: 270 }],
    }],
    lyrics: [{ text: "Sing together", start: 230, end: 240 }],
  },
  audioBlob,
  audioName: "song.mp3",
};

await store.saveProject(recordA);
const restoredA = await store.loadProject("project-a");
assert.equal(restoredA.id, "project-a");
assert.equal(restoredA.audioName, "song.mp3");
assert.equal(restoredA.audioBlob.type, "audio/mpeg");
assert.equal(await restoredA.audioBlob.text(), "complete soundtrack bytes");
assert.equal(restoredA.project.duration, 253);
assert.deepEqual(JSON.parse(JSON.stringify(restoredA.project.lyrics)), [
  { text: "Sing together", start: 230, end: 240 },
]);
assert.equal(restoredA.project.layers[0].src, "data:image/png;base64,aW1hZ2U=", "Image assets must survive project storage");
assert.deepEqual(JSON.parse(JSON.stringify(restoredA.project.layers[0].k)), [
  { t: 0, x: 100, y: 150 },
  { t: 45, x: 480, y: 270 },
]);

const recordB = { ...recordA, id: "project-b", revision: 2, audioBlob: new Blob(["new audio"]) };
await store.saveProject(recordB);
assert.equal((await store.loadActiveProject()).id, "project-b", "Active pointer must follow the committed project");
assert.equal((await store.loadProject("project-a")).id, "project-a", "Saving a new project must not overwrite an older record");

indexedDB.database.nextTransactionFailure = "error";
await assert.rejects(store.saveProject({ ...recordA, id: "project-failed" }), /Injected transaction error/);
assert.equal((await store.loadActiveProject()).id, "project-b", "A failed transaction must not change the active pointer");
assert.equal(await store.loadProject("project-failed"), null, "A failed transaction must not leave a partial project");

indexedDB.database.nextTransactionFailure = "abort";
await assert.rejects(store.saveProject({ ...recordA, id: "project-interrupted" }), /Injected transaction abort/);
assert.equal((await store.loadActiveProject()).id, "project-b", "An interrupted transaction must preserve the active pointer");
assert.equal(await store.loadProject("project-interrupted"), null, "An interrupted transaction must not leave a partial project");

console.log("PASS: project and soundtrack Blob save/load");
console.log("PASS: active-project pointer stays consistent and previous projects remain stored");
console.log("PASS: failed and interrupted transactions leave no partial project");
