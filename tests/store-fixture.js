const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const key = 'ap_equip_planner_v1';
const first = 'tushan_xiaoyu';
const second = 'yuan_qiandai';
const save = (boxChars = [], version = 4) =>
  JSON.stringify({ version, boxChars, selectedChars: [], charState: {}, compareItems: [] });
const settle = () => new Promise((resolve) => setImmediate(resolve));

const databases = new WeakMap();
const primary = (storage) => JSON.stringify(databases.get(storage).head.state);
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const scriptsOnPage = [...html.matchAll(/<script src="\.\/js\/([^"?]+\.js)/g)]
  .map((match) => match[1]).filter((name) => name !== 'app.js');

// 只模拟项目所用的 idb 接口。事务提交前的修改保存在副本中，允许注入失败。
function memoryDB(data) {
  return {
    get: async (store, key) => store === 'records' ? data.head : data.entries.find((e) => e.id === key),
    getAll: async () => data.entries.slice(),
    transaction() {
      let head = data.head, legacy = data.legacy;
      const entries = data.entries.slice();
      const stores = {
        handles: { get: async () => legacy, delete: async () => { legacy = null; } },
        records: { get: async () => head, put: async (value) => { head = value; } },
        history: {
          add: async (item) => entries.push({ ...item, id: ++data.sequence }),
          index: () => ({ getAllKeys: async (value) => entries.filter((e) => e.automatic === value).map((e) => e.id) }),
          delete: async (id) => entries.splice(entries.findIndex((e) => e.id === id), 1)
        }
      };
      let aborted = false;
      return {
        objectStore: (name) => stores[name],
        abort() { aborted = true; },
        get done() {
          if (data.blocked || aborted) return Promise.reject(new Error('QuotaExceededError'));
          Object.assign(data, { head, entries, legacy });
          return Promise.resolve();
        }
      };
    }
  };
}

// 文件内容、浏览器存储、已记住的文件句柄和防抖定时器均在内存中模拟。
async function boot({
  text = save(), storage = {}, permission = 'granted', bound = true, storageManager,
  scripts = scriptsOnPage.filter((name) => name !== 'save-migration.js')
} = {}) {
  const disk = { text, writes: 0 };
  const handle = {
    name: 'save.json',
    queryPermission: async () => permission,
    requestPermission: async () => (permission = 'granted'),
    getFile: async () => ({ text: async () => disk.text }),
    createWritable: async () => {
      let pending;
      return {
        write: async (json) => {
          pending = json;
          if (disk.beforeCommit) await disk.beforeCommit();
        },
        abort: async () => { disk.aborted = true; },
        close: async () => {
          if (disk.beforeClose) await disk.beforeClose();
          disk.text = pending;
          disk.writes++;
        }
      };
    }
  };
  if (!databases.has(storage)) {
    databases.set(storage, { entries: [], sequence: 0, legacy: bound ? handle : null, tail: Promise.resolve() });
  }
  const db = databases.get(storage);
  if (db.head?.binding) db.head = { ...db.head, binding: { ...db.head.binding, handle } };
  const locks = { request(name, job) {
    const run = db.tail.then(job);
    db.tail = run.catch(() => {});
    return run;
  } };
  const window = { isSecureContext: true, showOpenFilePicker: async () => [handle], showSaveFilePicker: async () => handle,
    idb: { openDB: async () => memoryDB(db) }, addEventListener() {} };
  const timers = new Set();
  let time = Date.now();
  class Clock extends Date { static now() { return time; } }
  const context = vm.createContext({
    window,
    Date: Clock, navigator: { locks, storage: storageManager }, crypto: require('node:crypto').webcrypto,
    localStorage: { getItem: (k) => storage[k], setItem: (k, v) => { storage[k] = v; } },
    setTimeout(fn) { timers.add(fn); return fn; },
    clearTimeout(fn) { timers.delete(fn); }
  });
  for (const name of scripts) {
    if (name === 'vendor/idb.js') continue;
    const code = fs.readFileSync(path.join(__dirname, '..', 'js', name), 'utf8');
    vm.runInContext(code, context, { filename: name });
  }
  const store = window.AP_STORE;
  await store.ready;
  async function tick() {
    await store.whenIdle();
    for (const fn of [...timers]) {
      timers.delete(fn);
      fn();
    }
    await settle();
  }
  const advance = (ms) => { time += ms; };
  return { db, handle, advance, store, engine: window.AP_ENGINE, data: window.AP_DATA, disk, storage, tick };
}

module.exports = { primary, boot, save, key, first, second };
