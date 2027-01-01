(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.NLAProjectStore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const DB_NAME = 'nla-smart-production-desk';
  const DB_VERSION = 1;
  const PROJECTS = 'projects';
  const ASSETS = 'assets';

  function requestResult(request) {
    return new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('IndexedDB request failed.'));
    });
  }
  function open(indexedDBApi) {
    const api = indexedDBApi || (typeof indexedDB !== 'undefined' ? indexedDB : null);
    if (!api) return Promise.reject(new Error('IndexedDB is unavailable in this browser.'));
    return new Promise((resolve, reject) => {
      const request = api.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(PROJECTS)) db.createObjectStore(PROJECTS, { keyPath: 'id' });
        if (!db.objectStoreNames.contains(ASSETS)) db.createObjectStore(ASSETS, { keyPath: 'id' });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Could not open the production library.'));
      request.onblocked = () => reject(new Error('Production library upgrade is blocked by another open tab.'));
    });
  }
  async function withDatabase(work) {
    const db = await open();
    try { return await work(db); } finally { db.close(); }
  }
  function saveProject(project) {
    if (!project || typeof project.id !== 'string' || !project.id) return Promise.reject(new Error('A project with an ID is required.'));
    return withDatabase(db => new Promise((resolve, reject) => {
      const tx = db.transaction(PROJECTS, 'readwrite');
      tx.objectStore(PROJECTS).put(project);
      tx.oncomplete = () => resolve(project);
      tx.onerror = () => reject(tx.error || new Error('Project save failed.'));
      tx.onabort = () => reject(tx.error || new Error('Project save was cancelled.'));
    }));
  }
  function saveAsset(id, blob, metadata) {
    if (!id || !(blob instanceof Blob)) return Promise.reject(new Error('An asset ID and Blob are required.'));
    const record = Object.assign({}, metadata || {}, { id, blob, updatedAt: new Date().toISOString() });
    return withDatabase(db => new Promise((resolve, reject) => {
      const tx = db.transaction(ASSETS, 'readwrite');
      tx.objectStore(ASSETS).put(record);
      tx.oncomplete = () => resolve(record);
      tx.onerror = () => reject(tx.error || new Error('Media save failed.'));
      tx.onabort = () => reject(tx.error || new Error('Media save was cancelled.'));
    }));
  }
  function getProject(id) {
    return withDatabase(db => requestResult(db.transaction(PROJECTS, 'readonly').objectStore(PROJECTS).get(id)));
  }
  function getAsset(id) {
    return withDatabase(db => requestResult(db.transaction(ASSETS, 'readonly').objectStore(ASSETS).get(id)));
  }
  function listProjects() {
    return withDatabase(db => requestResult(db.transaction(PROJECTS, 'readonly').objectStore(PROJECTS).getAll()));
  }
  async function deleteProject(id, removeAssets) {
    return withDatabase(db => new Promise((resolve, reject) => {
      const stores = removeAssets ? [PROJECTS, ASSETS] : [PROJECTS];
      const tx = db.transaction(stores, 'readwrite');
      tx.objectStore(PROJECTS).delete(id);
      if (removeAssets) {
        const assets = tx.objectStore(ASSETS);
        const cursor = assets.openCursor();
        cursor.onsuccess = () => {
          const item = cursor.result;
          if (!item) return;
          if (item.value.projectId === id) item.delete();
          item.continue();
        };
      }
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error || new Error('Project deletion failed.'));
      tx.onabort = () => reject(tx.error || new Error('Project deletion was cancelled.'));
    }));
  }
  return { DB_NAME, DB_VERSION, open, saveProject, saveAsset, getProject, getAsset, listProjects, deleteProject };
});
