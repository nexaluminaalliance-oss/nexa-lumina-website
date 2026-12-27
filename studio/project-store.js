(() => {
  const DATABASE = 'nla-studio-projects';
  const VERSION = 1;
  const PROJECTS = 'projects';
  const METADATA = 'metadata';
  const ACTIVE_PROJECT = 'active-project';
  let opening;

  function openDatabase() {
    if (!window.indexedDB) return Promise.reject(new Error('IndexedDB is unavailable.'));
    if (opening) return opening;
    opening = new Promise((resolve, reject) => {
      let blocked = false;
      const request = window.indexedDB.open(DATABASE, VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(PROJECTS)) {
          db.createObjectStore(PROJECTS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(METADATA)) {
          db.createObjectStore(METADATA, { keyPath: 'key' });
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        if (blocked) {
          db.close();
          return;
        }
        db.onversionchange = () => {
          db.close();
          opening = null;
        };
        resolve(db);
      };
      request.onerror = () => reject(request.error || new Error('Could not open project storage.'));
      request.onblocked = () => {
        blocked = true;
        reject(new Error('Project storage is blocked by another Studio tab.'));
      };
    }).catch(error => {
      opening = null;
      throw error;
    });
    return opening;
  }

  function saveProject(record) {
    if (!record || typeof record.id !== 'string' || !record.id) {
      return Promise.reject(new Error('Project storage requires a project id.'));
    }
    return openDatabase().then(db => new Promise((resolve, reject) => {
      let settled = false;
      const fail = error => {
        if (settled) return;
        settled = true;
        reject(error || new Error('Could not save the project.'));
      };
      let transaction;
      try {
        transaction = db.transaction([PROJECTS, METADATA], 'readwrite');
        transaction.objectStore(PROJECTS).put(record);
        transaction.objectStore(METADATA).put({ key: ACTIVE_PROJECT, value: record.id });
      } catch (error) {
        fail(error);
        return;
      }
      transaction.oncomplete = () => {
        if (settled) return;
        settled = true;
        resolve();
      };
      transaction.onerror = () => fail(transaction.error);
      transaction.onabort = () => fail(transaction.error || new Error('Project save was interrupted.'));
    }));
  }

  function loadProject(id) {
    if (typeof id !== 'string' || !id) return Promise.resolve(null);
    return openDatabase().then(db => new Promise((resolve, reject) => {
      let result = null;
      let settled = false;
      const transaction = db.transaction([PROJECTS], 'readonly');
      const request = transaction.objectStore(PROJECTS).get(id);
      request.onsuccess = () => { result = request.result || null; };
      request.onerror = () => {
        if (settled) return;
        settled = true;
        reject(request.error || new Error('Could not read the saved project.'));
      };
      transaction.oncomplete = () => {
        if (settled) return;
        settled = true;
        resolve(result);
      };
      transaction.onerror = () => {
        if (settled) return;
        settled = true;
        reject(transaction.error || new Error('Could not read the saved project.'));
      };
      transaction.onabort = () => {
        if (settled) return;
        settled = true;
        reject(transaction.error || new Error('Project recovery was interrupted.'));
      };
    }));
  }

  function loadActiveProject() {
    return openDatabase().then(db => new Promise((resolve, reject) => {
      let activeId = null;
      let result = null;
      let settled = false;
      const transaction = db.transaction([PROJECTS, METADATA], 'readonly');
      const activeRequest = transaction.objectStore(METADATA).get(ACTIVE_PROJECT);
      activeRequest.onsuccess = () => {
        activeId = activeRequest.result?.value || null;
        if (!activeId) return;
        const projectRequest = transaction.objectStore(PROJECTS).get(activeId);
        projectRequest.onsuccess = () => { result = projectRequest.result || null; };
        projectRequest.onerror = () => {
          if (settled) return;
          settled = true;
          reject(projectRequest.error || new Error('Could not restore the last project.'));
        };
      };
      activeRequest.onerror = () => {
        if (settled) return;
        settled = true;
        reject(activeRequest.error || new Error('Could not locate the last project.'));
      };
      transaction.oncomplete = () => {
        if (settled) return;
        settled = true;
        if (activeId && !result) {
          reject(new Error('The last project record is missing from local storage.'));
          return;
        }
        resolve(result);
      };
      transaction.onerror = () => {
        if (settled) return;
        settled = true;
        reject(transaction.error || new Error('Could not restore the last project.'));
      };
      transaction.onabort = () => {
        if (settled) return;
        settled = true;
        reject(transaction.error || new Error('Project recovery was interrupted.'));
      };
    }));
  }

  window.NlaProjectStore = Object.freeze({ saveProject, loadProject, loadActiveProject });
})();
