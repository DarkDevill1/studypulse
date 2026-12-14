/**
 * Offline-first IndexedDB persistence layer (StudyPulseDB v1),
 * atomic multi-store transactions, storage persistence API,
 * and hardened JSON backup export/import + schema validation.
 */

export const DB_NAME = 'StudyPulseDB';
export const DB_VERSION = 1;
export const BACKUP_SCHEMA_VERSION = 1;

export const STORES = [
  'courses',
  'timetable',
  'tasks',
  'studySessions',
  'focusLogs',
  'flashcards',
  'notes',
  'attendance',
  'settings',
];

let dbPromise = null;

export function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = (event) => {
      const db = event.target.result;
      const createStore = (name, keyPath = 'id', indexes = []) => {
        if (!db.objectStoreNames.contains(name)) {
          const store = db.createObjectStore(name, { keyPath });
          for (const idx of indexes) {
            store.createIndex(idx.name, idx.keyPath, { unique: Boolean(idx.unique) });
          }
        }
      };

      createStore('courses', 'id', [{ name: 'code', keyPath: 'code' }]);
      createStore('timetable', 'id', [
        { name: 'courseId', keyPath: 'courseId' },
        { name: 'dayOfWeek', keyPath: 'dayOfWeek' },
      ]);
      createStore('tasks', 'id', [
        { name: 'courseId', keyPath: 'courseId' },
        { name: 'dueDate', keyPath: 'dueDate' },
        { name: 'status', keyPath: 'status' },
      ]);
      createStore('studySessions', 'id', [
        { name: 'date', keyPath: 'date' },
        { name: 'taskId', keyPath: 'taskId' },
        { name: 'status', keyPath: 'status' },
      ]);
      createStore('focusLogs', 'id', [
        { name: 'startedAt', keyPath: 'startedAt' },
        { name: 'courseId', keyPath: 'courseId' },
      ]);
      createStore('flashcards', 'id', [
        { name: 'courseId', keyPath: 'courseId' },
        { name: 'nextReviewDate', keyPath: 'nextReviewDate' },
      ]);
      createStore('notes', 'id', [
        { name: 'courseId', keyPath: 'courseId' },
        { name: 'updatedAt', keyPath: 'updatedAt' },
      ]);
      createStore('attendance', 'id', [
        { name: 'courseId', keyPath: 'courseId' },
        { name: 'date', keyPath: 'date' },
      ]);
      createStore('settings', 'key');
    };

    req.onblocked = () => {
      dbPromise = null;
      reject(new Error('Database upgrade blocked by another open tab. Please close other tabs and reload.'));
    };

    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      db.onclose = () => {
        dbPromise = null;
      };
      resolve(db);
    };

    req.onerror = () => {
      dbPromise = null;
      reject(req.error || new Error('Failed to open IndexedDB'));
    };
  });
  return dbPromise;
}

function reqToPromise(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function runTx(storeNames, mode, fn, retried = false) {
  const db = await openDB();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(storeNames, mode);
      let result;
      tx.oncomplete = () => resolve(result);
      tx.onerror = () => reject(tx.error || new Error('IndexedDB transaction failed'));
      tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
      Promise.resolve(fn(tx))
        .then((val) => {
          result = val;
        })
        .catch((err) => {
          try { tx.abort(); } catch (_) { /* ignore */ }
          reject(err);
        });
    });
  } catch (err) {
    if (!retried && (err?.name === 'InvalidStateError' || /closing|closed/i.test(String(err?.message)))) {
      dbPromise = null;
      return runTx(storeNames, mode, fn, true);
    }
    throw err;
  }
}

export async function getAll(storeName) {
  return runTx(storeName, 'readonly', (tx) => reqToPromise(tx.objectStore(storeName).getAll()));
}

export async function getByKey(storeName, key) {
  return runTx(storeName, 'readonly', (tx) => reqToPromise(tx.objectStore(storeName).get(key)));
}

export async function putItem(storeName, item) {
  return runTx(storeName, 'readwrite', (tx) => {
    tx.objectStore(storeName).put(item);
    return item;
  });
}

export async function putMany(storeName, items = []) {
  if (!items.length) return [];
  return runTx(storeName, 'readwrite', (tx) => {
    const store = tx.objectStore(storeName);
    for (const item of items) {
      store.put(item);
    }
    return items;
  });
}

export async function deleteItem(storeName, key) {
  return runTx(storeName, 'readwrite', (tx) => {
    tx.objectStore(storeName).delete(key);
    return true;
  });
}

export async function replaceStore(storeName, items = []) {
  return runTx(storeName, 'readwrite', (tx) => {
    const store = tx.objectStore(storeName);
    store.clear();
    for (const item of items) {
      store.put(item);
    }
    return items;
  });
}

export async function getSetting(key, fallback = null) {
  const row = await getByKey('settings', key);
  return row ? row.value : fallback;
}

export async function setSetting(key, value) {
  await putItem('settings', { key, value });
  return value;
}

export async function loadAllData() {
  return runTx(STORES, 'readonly', async (tx) => {
    const data = {};
    await Promise.all(
      STORES.map(async (name) => {
        data[name] = await reqToPromise(tx.objectStore(name).getAll());
      })
    );
    const settingsObj = {};
    for (const row of data.settings || []) {
      settingsObj[row.key] = row.value;
    }
    data.settingsMap = settingsObj;
    return data;
  });
}

export async function clearAllData(preserveSettings = {}) {
  return runTx(STORES, 'readwrite', (tx) => {
    for (const name of STORES) {
      tx.objectStore(name).clear();
    }
    const settingsStore = tx.objectStore('settings');
    for (const [key, value] of Object.entries(preserveSettings)) {
      if (value !== undefined) settingsStore.put({ key, value });
    }
    return true;
  });
}

/**
 * Atomic full dataset replacement (used for Sample Semester loading).
 */
export async function replaceAllData(dataset) {
  return runTx(STORES, 'readwrite', (tx) => {
    for (const name of STORES) {
      const store = tx.objectStore(name);
      if (name === 'settings') {
        for (const item of dataset.settings || []) {
          store.put(item);
        }
      } else {
        store.clear();
        for (const item of dataset[name] || []) {
          store.put(item);
        }
      }
    }
    return true;
  });
}

/**
 * Atomic course deletion:
 * - Removes the course, its timetable slots, its attendance records, and its planned study sessions.
 * - Detaches courseId to '' on tasks, notes, flashcards, focusLogs, and historical sessions so no user work is silently lost.
 */
export async function deleteCourseTransaction(courseId) {
  const affected = ['courses', 'timetable', 'tasks', 'studySessions', 'notes', 'flashcards', 'attendance', 'focusLogs'];
  return runTx(affected, 'readwrite', async (tx) => {
    tx.objectStore('courses').delete(courseId);

    const [timetable, attendance, tasks, sessions, notes, flashcards, focusLogs] = await Promise.all([
      reqToPromise(tx.objectStore('timetable').getAll()),
      reqToPromise(tx.objectStore('attendance').getAll()),
      reqToPromise(tx.objectStore('tasks').getAll()),
      reqToPromise(tx.objectStore('studySessions').getAll()),
      reqToPromise(tx.objectStore('notes').getAll()),
      reqToPromise(tx.objectStore('flashcards').getAll()),
      reqToPromise(tx.objectStore('focusLogs').getAll()),
    ]);

    const ttStore = tx.objectStore('timetable');
    for (const tt of timetable) {
      if (tt.courseId === courseId) ttStore.delete(tt.id);
    }

    const attStore = tx.objectStore('attendance');
    for (const a of attendance) {
      if (a.courseId === courseId) attStore.delete(a.id);
    }

    const sessStore = tx.objectStore('studySessions');
    for (const s of sessions) {
      if (s.courseId === courseId) {
        if (s.status === 'planned') sessStore.delete(s.id);
        else sessStore.put({ ...s, courseId: '' });
      }
    }

    const detach = (storeName, list) => {
      const store = tx.objectStore(storeName);
      for (const item of list) {
        if (item.courseId === courseId) store.put({ ...item, courseId: '' });
      }
    };
    detach('tasks', tasks);
    detach('notes', notes);
    detach('flashcards', flashcards);
    detach('focusLogs', focusLogs);

    return true;
  });
}

/**
 * Atomic task deletion: deletes task and its future uncompleted planned sessions.
 */
export async function deleteTaskTransaction(taskId) {
  return runTx(['tasks', 'studySessions'], 'readwrite', async (tx) => {
    tx.objectStore('tasks').delete(taskId);
    const sessions = await reqToPromise(tx.objectStore('studySessions').getAll());
    const sessStore = tx.objectStore('studySessions');
    for (const s of sessions) {
      if (s.taskId === taskId && s.status === 'planned') {
        sessStore.delete(s.id);
      }
    }
    return true;
  });
}

/**
 * Atomic 3-store completion transaction for study sessions & focus timer completions.
 */
export async function completeStudySessionTransaction({ updatedSession = null, updatedTask = null, focusLog = null }) {
  return runTx(['studySessions', 'tasks', 'focusLogs'], 'readwrite', (tx) => {
    if (updatedSession) tx.objectStore('studySessions').put(updatedSession);
    if (updatedTask) tx.objectStore('tasks').put(updatedTask);
    if (focusLog) tx.objectStore('focusLogs').put(focusLog);
    return true;
  });
}

/**
 * Storage durability & quota status helper for Android/mobile browsers.
 */
export async function requestPersistentStorage() {
  try {
    if (navigator.storage && typeof navigator.storage.persist === 'function') {
      const already = typeof navigator.storage.persisted === 'function' ? await navigator.storage.persisted() : false;
      if (already) return true;
      return await navigator.storage.persist();
    }
  } catch (_) {
    // Ignore unsupported environments
  }
  return false;
}

export async function getStorageStatus() {
  const status = { persisted: false, usageBytes: 0, quotaBytes: 0, supported: false };
  try {
    if (navigator.storage) {
      status.supported = true;
      if (typeof navigator.storage.persisted === 'function') {
        status.persisted = await navigator.storage.persisted();
      }
      if (typeof navigator.storage.estimate === 'function') {
        const est = await navigator.storage.estimate();
        status.usageBytes = Number(est.usage) || 0;
        status.quotaBytes = Number(est.quota) || 0;
      }
    }
  } catch (_) {
    // Ignore
  }
  return status;
}

function normalizeRecordForStore(store, item) {
  const copy = { ...item };
  if (store === 'notes' || store === 'flashcards') {
    if (Array.isArray(copy.tags)) {
      copy.tags = copy.tags.map((x) => String(x).trim()).filter(Boolean);
    } else if (typeof copy.tags === 'string') {
      copy.tags = copy.tags.split(',').map((x) => x.trim()).filter(Boolean);
    } else {
      copy.tags = [];
    }
  }
  if (store === 'courses') {
    copy.credits = Math.max(0, Number(copy.credits) || 0);
    copy.difficulty = Math.min(5, Math.max(1, Number(copy.difficulty) || 3));
    copy.targetAttendance = Math.min(100, Math.max(1, Number(copy.targetAttendance) || 75));
  }
  if (store === 'tasks') {
    copy.estimatedHours = Math.max(0, Number(copy.estimatedHours) || 0);
    copy.completedHours = Math.max(0, Number(copy.completedHours) || 0);
  }
  return copy;
}

/**
 * Pure validator & normalizer for JSON backup payloads (unit-testable without IndexedDB).
 */
export function validateBackupPayload(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return { valid: false, error: 'Backup file must be a JSON object.' };
  }
  if (payload.app !== 'StudyPulse') {
    return { valid: false, error: 'Unrecognized backup format (missing StudyPulse signature).' };
  }
  if (!payload.data || typeof payload.data !== 'object' || Array.isArray(payload.data)) {
    return { valid: false, error: 'Backup payload is missing a valid data object.' };
  }

  const schemaVersion = payload.schemaVersion === undefined ? 1 : Number(payload.schemaVersion);
  if (!Number.isFinite(schemaVersion) || schemaVersion < 1 || schemaVersion > BACKUP_SCHEMA_VERSION) {
    return {
      valid: false,
      error: `Unsupported backup schema version (${String(payload.schemaVersion)}).`,
    };
  }

  const presentStoreKeys = STORES.filter((s) => Object.prototype.hasOwnProperty.call(payload.data, s));
  if (presentStoreKeys.length === 0) {
    return { valid: false, error: 'Backup data contains no recognized StudyPulse stores.' };
  }

  const normalized = {};
  const counts = {};
  let skippedCount = 0;

  for (const store of STORES) {
    const arr = payload.data[store];
    if (arr === undefined) {
      normalized[store] = [];
      counts[store] = 0;
      continue;
    }
    if (!Array.isArray(arr)) {
      return { valid: false, error: `Invalid backup data for store "${store}".` };
    }
    const keyField = store === 'settings' ? 'key' : 'id';
    const validItems = [];
    for (const item of arr) {
      if (
        !item ||
        typeof item !== 'object' ||
        Array.isArray(item) ||
        typeof item[keyField] !== 'string' ||
        item[keyField].trim().length === 0
      ) {
        skippedCount += 1;
        continue;
      }
      validItems.push(normalizeRecordForStore(store, item));
    }
    normalized[store] = validItems;
    counts[store] = validItems.length;
  }

  return {
    valid: true,
    schemaVersion,
    exportedAt: payload.exportedAt || null,
    data: normalized,
    counts,
    skippedCount,
    hasSettings: normalized.settings.length > 0,
  };
}

export async function exportBackup() {
  const raw = await runTx(STORES, 'readonly', async (tx) => {
    const out = {};
    await Promise.all(
      STORES.map(async (name) => {
        out[name] = await reqToPromise(tx.objectStore(name).getAll());
      })
    );
    return out;
  });

  const counts = {};
  for (const name of STORES) counts[name] = raw[name].length;

  return {
    app: 'StudyPulse',
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    counts,
    data: raw,
  };
}

/**
 * Atomic import of validated backup data.
 * mode: 'replace' (clears stores first; preserves local settings if backup has none)
 *     | 'merge' (upserts by key; preserves local settings by default)
 */
export async function importBackup(payload, mode = 'replace', { overwriteSettingsInMerge = false } = {}) {
  const check = validateBackupPayload(payload);
  if (!check.valid) {
    throw new Error(check.error);
  }

  await runTx(STORES, 'readwrite', (tx) => {
    for (const storeName of STORES) {
      const store = tx.objectStore(storeName);
      if (storeName === 'settings') {
        if (mode === 'replace') {
          if (check.hasSettings) {
            store.clear();
            for (const item of check.data.settings) store.put(item);
          }
          // If backup has no settings, preserve existing local settings!
        } else if (overwriteSettingsInMerge && check.hasSettings) {
          for (const item of check.data.settings) store.put(item);
        }
        continue;
      }

      if (mode === 'replace') {
        store.clear();
      }
      for (const item of check.data[storeName]) {
        store.put(item);
      }
    }
    return true;
  });

  return { counts: check.counts, skippedCount: check.skippedCount };
}
