const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const key = 'ap_equip_planner_v1';
const first = 'tushan_xiaoyu';
const second = 'yuan_qiandai';
const save = (boxChars = [], version = 4) =>
  JSON.stringify({ version, boxChars, selectedChars: [], charState: {}, compareItems: [] });
const settle = () => new Promise((resolve) => setImmediate(resolve));

// 文件内容、浏览器存储、已记住的文件句柄和防抖定时器均在内存中模拟。
async function boot({
  text = save(), storage = {}, permission = 'granted', bound = true,
  scripts = ['data.js', 'store.js', 'engine.js']
} = {}) {
  const disk = { text, writes: 0 };
  const handle = {
    name: 'save.json',
    queryPermission: async () => permission,
    requestPermission: async () => 'granted',
    getFile: async () => ({ text: async () => disk.text }),
    createWritable: async () => {
      let pending;
      return {
        write: async (json) => { pending = json; },
        close: async () => {
          if (disk.beforeClose) await disk.beforeClose();
          disk.text = pending;
          disk.writes++;
        }
      };
    }
  };
  function request(result) {
    const req = { result };
    queueMicrotask(() => req.onsuccess());
    return req;
  }
  const db = {
    transaction() {
      const store = {
        get: () => request(bound ? handle : null),
        put: () => queueMicrotask(() => tx.oncomplete()),
        delete: () => queueMicrotask(() => tx.oncomplete())
      };
      const tx = { objectStore: () => store };
      return tx;
    }
  };
  const window = { isSecureContext: true, showOpenFilePicker: async () => [handle], showSaveFilePicker: async () => handle };
  const timers = new Set();
  const context = vm.createContext({
    window,
    indexedDB: { open: () => request(db) },
    localStorage: { getItem: (k) => storage[k], setItem: (k, v) => { storage[k] = v; } },
    setTimeout(fn) { timers.add(fn); return fn; },
    clearTimeout(fn) { timers.delete(fn); }
  });
  for (const name of scripts) {
    const code = fs.readFileSync(path.join(__dirname, '..', 'js', name), 'utf8');
    vm.runInContext(code, context, { filename: name });
  }
  await settle();
  async function tick() {
    for (const fn of [...timers]) {
      timers.delete(fn);
      fn();
    }
    await settle();
  }
  return { store: window.AP_STORE, engine: window.AP_ENGINE, disk, storage, tick };
}

module.exports = { boot, save, key, first, second };
