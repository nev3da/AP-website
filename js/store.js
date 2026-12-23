/**
 * 本地持久化状态管理（localStorage + 本地文件自动同步 + 未备份状态追踪 + JSON 导入/导出）
 * 独立单机运行，刷新不丢失，支持绑定本地 .json 文件自动写入与换设备备份。
 */

window.AP_STORE = (function () {
  const STORAGE_KEY = 'ap_equip_planner_v1';
  const BACKUP_META_KEY = 'ap_equip_planner_backup_meta_v1';
  const IDB_NAME = 'ap_equip_planner_fs_v1';
  const IDB_STORE = 'handles';
  const IDB_KEY = 'saveFile';
  const CURRENT_VERSION = 4;

  function createDefaultState() {
    return {
      version: CURRENT_VERSION,
      theme: 'light', // 'light' | 'dark'
      difficulty: 'lv80', // 'lv80' | 'lv70'
      activeTab: 'planner', // 'planner' | 'compare' | 'characters' | 'archive'
      plannerSubTab: 'cover', // 'cover' | 'ranking'
      archiveSubTab: 'equip', // 'equip' | 'dungeon' | 'sets'
      boxOnlyByproduct: false, // 副产物是否仅显示我的Box角色
      include4StarInByproduct: false, // 副产物默认聚焦金色，可展开紫装
      showGraduatedInByproduct: false, // 副产物是否显示已毕业角色（显示时置灰，不计入推荐人数）
      boxChars: [], // 初始 Box 为空，按需自行勾选
      selectedChars: [], // 初始待刷清单为空
      // 每个角色的配装选择、自定义替换和已毕业装备（切换配装时保留）
      // charState[charId] = {
      //   buildId: 'official',
      //   customSlots: { weapon?: eqId, ... },
      //   graduatedEquips: []
      // }
      charState: {},
      // 单目标比对工作台的当前选择（初始为空）
      compareItems: [],
      compareCharId: ''
    };
  }

  // 仅序列化“用户存档数据”（排除 tab 切换与主题，避免切换页面触发未备份提示）
  function getDataSnapshot(s) {
    return JSON.stringify({
      version: s.version || CURRENT_VERSION,
      boxChars: s.boxChars || [],
      selectedChars: s.selectedChars || [],
      charState: s.charState || {},
      compareItems: s.compareItems || [],
      compareCharId: s.compareCharId || '',
      difficulty: s.difficulty || 'lv80',
      boxOnlyByproduct: Boolean(s.boxOnlyByproduct),
      include4StarInByproduct: Boolean(s.include4StarInByproduct),
      showGraduatedInByproduct: Boolean(s.showGraduatedInByproduct)
    });
  }

  function hasUserData(s) {
    if (!s) return false;
    return (
      (s.boxChars && s.boxChars.length > 0) ||
      (s.selectedChars && s.selectedChars.length > 0) ||
      (s.charState && Object.keys(s.charState).length > 0) ||
      (s.compareItems && s.compareItems.length > 0)
    );
  }

  function loadBackupMeta() {
    try {
      const raw = localStorage.getItem(BACKUP_META_KEY);
      if (!raw) return { lastSnapshot: '', lastBackupAt: null, lastMethod: '' };
      const parsed = JSON.parse(raw);
      return Object.assign({ lastSnapshot: '', lastBackupAt: null, lastMethod: '' }, parsed);
    } catch (e) {
      return { lastSnapshot: '', lastBackupAt: null, lastMethod: '' };
    }
  }

  function saveBackupMeta() {
    try {
      localStorage.setItem(BACKUP_META_KEY, JSON.stringify(backupMeta));
    } catch (e) {
      // ignore quota/private mode errors
    }
  }

  let localSaveError = '';
  let state = loadState();
  let backupMeta = loadBackupMeta();
  window.AP_SAVE_MIGRATION?.migrateBackupMeta(backupMeta);
  const listeners = new Set();
  const syncListeners = new Set();

  // =========================================================================
  // 本地文件自动同步（File System Access API + IndexedDB 句柄持久化）
  // =========================================================================

  const fsSupported =
    typeof window !== 'undefined' &&
    Boolean(window.isSecureContext) &&
    typeof window.showSaveFilePicker === 'function' &&
    typeof window.showOpenFilePicker === 'function';

  let fileHandle = null;
  let autoWriteTimer = null;
  let activeWrite = null;

  const syncInfo = {
    supported: fsSupported,
    bound: false,
    fileName: '',
    permission: 'none', // 'none' | 'prompt' | 'granted'
    status: 'unbound', // 'unbound' | 'need-permission' | 'syncing' | 'synced' | 'error'
    lastError: ''
  };

  function isDirty() {
    const snapshot = fileHandle ? backupMeta.fileSnapshot : backupMeta.lastSnapshot;
    if (!hasUserData(state) && !snapshot) return false;
    return getDataSnapshot(state) !== snapshot;
  }

  function getSyncStatus() {
    return {
      supported: syncInfo.supported,
      bound: syncInfo.bound,
      fileName: syncInfo.fileName,
      permission: syncInfo.permission,
      status: syncInfo.status,
      lastError: syncInfo.lastError,
      localSaveError,
      dirty: isDirty(),
      hasData: hasUserData(state),
      lastBackupAt: backupMeta.lastBackupAt,
      lastMethod: backupMeta.lastMethod
    };
  }

  function notifySync() {
    const info = getSyncStatus();
    syncListeners.forEach((fn) => fn(info));
  }

  function subscribeSync(fn) {
    syncListeners.add(fn);
    return () => syncListeners.delete(fn);
  }

  function markBackedUp(method, snapshot = getDataSnapshot(state)) {
    if (method === 'file-sync') backupMeta.fileSnapshot = snapshot;
    backupMeta.lastSnapshot = snapshot;
    backupMeta.lastBackupAt = Date.now();
    backupMeta.lastMethod = method || 'manual';
    saveBackupMeta();
    notifySync();
  }

  function openHandleDB() {
    return new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('IndexedDB 不可用'));
        return;
      }
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('打开 IndexedDB 失败'));
    });
  }

  async function idbGetHandle() {
    try {
      const db = await openHandleDB();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
    } catch (e) {
      return null;
    }
  }

  async function idbSetHandle(handle) {
    try {
      const db = await openHandleDB();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(handle, IDB_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch (e) {
      // ignore IndexedDB persistence error
    }
  }

  async function idbClearHandle() {
    try {
      const db = await openHandleDB();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).delete(IDB_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch (e) {
      // ignore
    }
  }

  async function handleMissingBoundFile(oldName) {
    if (autoWriteTimer) {
      clearTimeout(autoWriteTimer);
      autoWriteTimer = null;
    }
    const nameLabel = oldName || syncInfo.fileName || '本地存档文件';
    fileHandle = null;
    syncInfo.bound = false;
    syncInfo.fileName = '';
    syncInfo.permission = 'none';
    syncInfo.status = 'unbound';
    syncInfo.lastError = `原本地存档文件「${nameLabel}」已被删除或移动，已自动解除绑定，请重新绑定保存`;
    backupMeta.fileSnapshot = '';
    if (backupMeta.lastMethod === 'file-sync') backupMeta.lastSnapshot = '';
    saveBackupMeta();
    await idbClearHandle();
    notifySync();
    return syncInfo.lastError;
  }

  async function writeStateToHandle(handle) {
    if (!handle || handle !== fileHandle) return false;
    if (activeWrite) {
      if (activeWrite.handle === handle) return activeWrite.promise;
      await activeWrite.promise;
      return writeStateToHandle(handle);
    }
    const job = { handle, promise: null };
    activeWrite = job;
    job.promise = flushFile(handle).finally(() => {
      if (activeWrite === job) activeWrite = null;
    });
    return job.promise;
  }

  async function flushFile(handle) {
    syncInfo.status = 'syncing';
    syncInfo.lastError = '';
    notifySync();

    try {
      // 快照与实际写出的内容必须属于同一时刻。写入期间的修改由下一轮补写。
      do {
        const json = exportJSON();
        const snapshot = getDataSnapshot(state);
        const writable = await handle.createWritable();
        await writable.write(json);
        await writable.close();
        if (handle !== fileHandle) return false;
        syncInfo.permission = 'granted';
        syncInfo.status = getDataSnapshot(state) === snapshot ? 'synced' : 'syncing';
        markBackedUp('file-sync', snapshot);
      } while (handle === fileHandle && isDirty());
      return true;
    } catch (err) {
      if (handle !== fileHandle) return false;
      if (err && err.name === 'NotFoundError') {
        await handleMissingBoundFile(handle.name);
        return false;
      }
      if (err && (err.name === 'NotAllowedError' || err.name === 'SecurityError')) {
        syncInfo.permission = 'prompt';
        syncInfo.status = 'need-permission';
        syncInfo.lastError = '需要重新授权本地文件写入权限';
      } else {
        syncInfo.status = 'error';
        syncInfo.lastError = (err && err.message) || '写入本地文件失败';
      }
      notifySync();
      return false;
    }
  }

  function scheduleAutoSync() {
    if (!fileHandle || syncInfo.permission !== 'granted') return;
    if (!isDirty()) return;
    if (autoWriteTimer) clearTimeout(autoWriteTimer);
    autoWriteTimer = setTimeout(() => {
      autoWriteTimer = null;
      if (fileHandle && syncInfo.permission === 'granted' && isDirty()) {
        writeStateToHandle(fileHandle);
      }
    }, 350);
  }

  // 启动和重新授权共用恢复流程。读盘完成前，禁止定时器回写浏览器数据。
  async function readBoundSave(handle) {
    syncInfo.permission = 'none';
    try {
      const file = await handle.getFile();
      const text = (await file.text()).trim();
      if (handle !== fileHandle) throw new Error('文件绑定已更改');
      return text ? parseSave(text) : null;
    } catch (err) {
      if (handle !== fileHandle) throw err;
      if (err.name === 'NotFoundError') {
        throw new Error(await handleMissingBoundFile(handle.name));
      }
      syncInfo.status = 'error';
      syncInfo.lastError = '文件读取或校验失败，已暂停自动写入。请检查存档后重新读取。';
      notifySync();
      throw new Error(syncInfo.lastError);
    }
  }

  async function resumeFileSync(handle) {
    const disk = await readBoundSave(handle);
    if (handle !== fileHandle) throw new Error('文件绑定已更改');
    const diskSnapshot = disk && getDataSnapshot(disk.state);
    const localSnapshot = getDataSnapshot(state);
    const restored = disk && !hasUserData(state) && (hasUserData(disk.state) ||
      (localSnapshot === getDataSnapshot(createDefaultState()) && diskSnapshot !== localSnapshot));
    if (restored) {
      state = disk.state;
      notify({ skipAutoSync: true });
    } else if (disk && hasUserData(disk.state) && diskSnapshot !== localSnapshot &&
               diskSnapshot !== backupMeta.fileSnapshot) {
      // 无法确认哪一份较新时，保留双方数据，由用户选择读取文件或立即写入。
      syncInfo.status = 'error';
      syncInfo.lastError = '文件与浏览器存档不一致，已暂停自动写入。保留文件请选择「从本地文件重新读取」，保留浏览器数据请选择「立即写入一次」。';
      notifySync();
      throw new Error(syncInfo.lastError);
    }

    syncInfo.permission = 'granted';
    syncInfo.lastError = '';
    const migrated = Boolean(disk && disk.migrated);
    const write = migrated || diskSnapshot !== getDataSnapshot(state);
    if (write) {
      const ok = await writeStateToHandle(handle);
      if (!ok) throw new Error(syncInfo.lastError || '写入本地文件失败');
    } else {
      syncInfo.status = 'synced';
      if (restored || backupMeta.fileSnapshot !== diskSnapshot) markBackedUp('file-sync', diskSnapshot);
      else notifySync();
    }
    return { action: restored ? 'restored' : write ? 'written' : 'ready', migrated, status: getSyncStatus() };
  }

  async function initFileSync() {
    if (!fsSupported) return;
    const savedHandle = await idbGetHandle();
    if (!savedHandle || fileHandle) return;
    fileHandle = savedHandle;
    syncInfo.bound = true;
    syncInfo.fileName = savedHandle.name || '本地存档.json';
    let perm;
    try {
      perm = await savedHandle.queryPermission({ mode: 'readwrite' });
    } catch (e) {
      perm = 'prompt';
    }
    if (fileHandle !== savedHandle) return;
    if (perm === 'granted') {
      try {
        await resumeFileSync(savedHandle);
      } catch (e) {
        // 读写失败与冲突均已通过同步状态提示，禁止退回到直接覆盖。
      }
    } else {
      syncInfo.permission = 'prompt';
      syncInfo.status = 'need-permission';
      notifySync();
    }
  }

  async function bindNewLocalFile() {
    if (!fsSupported) {
      throw new Error('当前浏览器或打开方式不支持自动写入本地文件（请使用桌面端 Chrome / Edge 访问 HTTPS 或本地服务页面）');
    }
    const handle = await window.showSaveFilePicker({
      suggestedName: 'ap-gear-archive-save.json',
      types: [
        {
          description: 'JSON 存档文件',
          accept: { 'application/json': ['.json'] }
        }
      ]
    });
    fileHandle = handle;
    syncInfo.bound = true;
    syncInfo.fileName = handle.name || 'ap-gear-archive-save.json';
    backupMeta.fileSnapshot = '';
    saveBackupMeta();
    syncInfo.permission = 'granted';
    await idbSetHandle(handle);
    const ok = await writeStateToHandle(handle);
    if (!ok) throw new Error(syncInfo.lastError || '写入本地文件失败');
    return getSyncStatus();
  }

  async function bindExistingLocalFile() {
    if (!fsSupported) {
      throw new Error('当前浏览器或打开方式不支持绑定本地文件（请使用桌面端 Chrome / Edge 访问 HTTPS 或本地服务页面）');
    }
    const handles = await window.showOpenFilePicker({
      multiple: false,
      types: [
        {
          description: 'JSON 存档文件',
          accept: { 'application/json': ['.json'] }
        }
      ]
    });
    const handle = handles && handles[0];
    if (!handle) return null;

    const file = await handle.getFile();
    const text = (await file.text()).trim();
    const disk = text ? parseSave(text) : null;
    let perm;
    try {
      perm = await handle.requestPermission({ mode: 'readwrite' });
    } catch (e) {
      perm = 'prompt';
    }

    fileHandle = handle;
    syncInfo.bound = true;
    syncInfo.fileName = handle.name || '本地存档.json';
    const migrated = await applyBoundSave(handle, disk, perm);
    await idbSetHandle(handle);
    return { status: getSyncStatus(), loadedFromFile: Boolean(disk), migrated };
  }

  async function applyBoundSave(handle, disk, perm) {
    const migrated = Boolean(disk && disk.migrated);
    const canWrite = perm === 'granted';
    syncInfo.permission = canWrite ? 'granted' : 'prompt';
    syncInfo.status = canWrite ? 'synced' : 'need-permission';
    syncInfo.lastError = '';
    backupMeta.fileSnapshot = disk ? getDataSnapshot(disk.state) : '';
    if (disk) {
      localSaveError = '';
      state = disk.state;
      notify({ skipAutoSync: true });
    }
    if ((!disk || migrated) && canWrite) {
      const ok = await writeStateToHandle(handle);
      if (!ok) throw new Error(syncInfo.lastError || '写入本地文件失败');
    } else if (disk && !migrated) {
      markBackedUp('file-sync', backupMeta.fileSnapshot);
    } else {
      saveBackupMeta();
      notifySync();
    }
    return migrated;
  }

  async function reauthorizeLocalFile() {
    const handle = fileHandle;
    if (!handle) throw new Error('尚未绑定本地存档文件');
    const perm = await handle.requestPermission({ mode: 'readwrite' });
    if (fileHandle !== handle) throw new Error('文件绑定已更改');
    if (perm !== 'granted') {
      syncInfo.permission = 'prompt';
      syncInfo.status = 'need-permission';
      notifySync();
      throw new Error('未获得写入权限');
    }
    return resumeFileSync(handle);
  }

  async function loadFromBoundFile() {
    const handle = fileHandle;
    if (!handle) throw new Error('尚未绑定本地存档文件');
    let perm = await handle.queryPermission({ mode: 'read' });
    if (perm !== 'granted') {
      perm = await handle.requestPermission({ mode: 'readwrite' });
    }
    if (perm !== 'granted') throw new Error('未获得文件读取权限');
    const rwPerm = await handle.queryPermission({ mode: 'readwrite' });
    if (activeWrite) await activeWrite.promise;
    if (fileHandle !== handle) throw new Error('文件绑定已更改');
    const disk = await readBoundSave(handle);
    if (!disk) {
      syncInfo.status = 'error';
      syncInfo.lastError = '本地存档文件为空';
      notifySync();
      throw new Error(syncInfo.lastError);
    }
    const migrated = await applyBoundSave(handle, disk, rwPerm);
    return Object.assign(getSyncStatus(), { migrated });
  }

  async function syncNowToBoundFile() {
    const handle = fileHandle;
    if (!handle) throw new Error('尚未绑定本地存档文件');
    if (syncInfo.permission !== 'granted') {
      const perm = await handle.requestPermission({ mode: 'readwrite' });
      if (perm !== 'granted') throw new Error('未获得写入权限');
      if (fileHandle !== handle) throw new Error('文件绑定已更改');
      // 手动解决冲突时允许选择浏览器版本，但仍需保护无效或无法读取的文件。
      await readBoundSave(handle);
      syncInfo.permission = 'granted';
    }
    const ok = await writeStateToHandle(handle);
    if (!ok) throw new Error(syncInfo.lastError || '写入失败');
    return getSyncStatus();
  }

  async function unbindLocalFile() {
    if (autoWriteTimer) {
      clearTimeout(autoWriteTimer);
      autoWriteTimer = null;
    }
    fileHandle = null;
    syncInfo.bound = false;
    syncInfo.fileName = '';
    syncInfo.permission = 'none';
    syncInfo.status = 'unbound';
    syncInfo.lastError = '';
    await idbClearHandle();
    notifySync();
  }

  // =========================================================================
  // 核心状态读写
  // =========================================================================

  function ensureCharState(charId) {
    if (!state.charState[charId]) {
      state.charState[charId] = {
        buildId: 'official',
        customSlots: {},
        graduatedEquips: []
      };
    }
    return state.charState[charId];
  }

  function getBaseSlotEquip(charId, buildId, slot) {
    const D = window.AP_DATA;
    const ch = D && D.CHAR_MAP && D.CHAR_MAP[charId];
    if (!ch || !ch.builds || !ch.builds.length) return null;
    const baseBuild = ch.builds.find((b) => b.id === (buildId || 'official')) || ch.builds[0];
    return (baseBuild && baseBuild.slots && baseBuild.slots[slot]) || null;
  }

  function check(ok, field) {
    if (!ok) throw new Error(`无效的装备规划器存档：${field}`);
  }

  function isRecord(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  }

  function knownId(map, id) {
    return typeof id === 'string' && Object.prototype.hasOwnProperty.call(map, id);
  }

  // 所有读取入口只在这里接入可选迁移模块。没有模块时仍可正常读写当前版本。
  function parseSave(text) {
    const parsed = JSON.parse(text);
    check(isRecord(parsed), '需要 JSON 对象');
    const migrated = window.AP_SAVE_MIGRATION?.migrateSave(parsed) ?? false;
    check(parsed.version === CURRENT_VERSION, '缺少版本号或版本不受支持');
    const { state, normalized } = validateSave(parsed);
    return { state, migrated: migrated || normalized };
  }

  // 只校验当前版本，补齐可选配置并清理与预设相同的自选装备。
  function validateSave(parsed) {
    const D = window.AP_DATA;
    const merged = createDefaultState();
    let normalized = false;
    const options = {
      theme: ['light', 'dark'],
      difficulty: ['lv70', 'lv80'],
      activeTab: ['planner', 'compare', 'characters', 'archive'],
      plannerSubTab: ['cover', 'ranking'],
      archiveSubTab: ['equip', 'dungeon', 'sets']
    };
    for (const [key, value] of Object.entries(parsed)) {
      check(knownId(merged, key), key);
      if (options[key]) check(options[key].includes(value), key);
      if (typeof merged[key] === 'boolean') check(typeof value === 'boolean', key);
      merged[key] = value;
    }

    const lists = { boxChars: D.CHAR_MAP, selectedChars: D.CHAR_MAP, compareItems: D.EQUIP_MAP };
    for (const [key, map] of Object.entries(lists)) {
      const ids = merged[key];
      check(Array.isArray(ids) && ids.every((id) => knownId(map, id)), key);
      check(new Set(ids).size === ids.length, key + ' 包含重复项');
    }
    check(merged.compareCharId === '' || knownId(D.CHAR_MAP, merged.compareCharId), 'compareCharId');
    check(isRecord(merged.charState), 'charState');
    check(hasUserData(merged) || ('boxChars' in parsed && 'selectedChars' in parsed && 'charState' in parsed),
      '缺少角色和进度数据');

    for (const [charId, cs] of Object.entries(merged.charState)) {
      check(knownId(D.CHAR_MAP, charId) && isRecord(cs), 'charState.' + charId);
      const fields = ['buildId', 'customSlots', 'graduatedEquips'];
      check(Object.keys(cs).every((k) => fields.includes(k)), 'charState.' + charId);
      if (cs.buildId === undefined) {
        cs.buildId = 'official';
        normalized = true;
      }
      check(D.CHAR_MAP[charId].builds.some((b) => b.id === cs.buildId), charId + '.buildId');
      if (cs.customSlots === undefined) {
        cs.customSlots = {};
        normalized = true;
      }
      check(isRecord(cs.customSlots), charId + '.customSlots');
      for (const [slot, eqId] of Object.entries(cs.customSlots)) {
        check(D.SLOT_ORDER.includes(slot) && knownId(D.EQUIP_MAP, eqId) && D.EQUIP_MAP[eqId].slot === slot,
          charId + '.customSlots.' + slot);
        if (eqId === getBaseSlotEquip(charId, cs.buildId, slot)) {
          delete cs.customSlots[slot];
          normalized = true;
        }
      }
      const ids = cs.graduatedEquips;
      check(Array.isArray(ids) && ids.every((id) => knownId(D.EQUIP_MAP, id)) && new Set(ids).size === ids.length,
        charId + '.graduatedEquips');
      ids.sort();
    }
    return { state: merged, normalized };
  }

  function loadState() {
    let raw;
    try {
      raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultState();
      const res = parseSave(raw);
      if (res.migrated) {
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(res.state));
        } catch (e) {
          // ignore quota/private mode errors
        }
      }
      return res.state;
    } catch (e) {
      if (raw) {
        localSaveError = '浏览器存档无法读取，已保留原数据并暂停写入浏览器。请导入有效存档或恢复初始默认后再保存。';
      }
      return createDefaultState();
    }
  }

  function saveState() {
    // 解析失败后的默认值不能覆盖原存档。仅用户主动导入、读取或重置后解除保护。
    if (localSaveError) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      // ignore quota/private mode errors
    }
  }

  function notify(opts) {
    const o = opts || {};
    saveState();
    listeners.forEach((fn) => fn(state));
    notifySync();
    if (!o.skipAutoSync) {
      scheduleAutoSync();
    }
  }

  function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  function getState() {
    return state;
  }

  function setField(key, value) {
    state[key] = value;
    notify();
  }

  function toggleBoxChar(charId) {
    const idx = state.boxChars.indexOf(charId);
    if (idx >= 0) state.boxChars.splice(idx, 1);
    else state.boxChars.push(charId);
    notify();
  }

  function toggleSelectedChar(charId) {
    const idx = state.selectedChars.indexOf(charId);
    if (idx >= 0) {
      state.selectedChars.splice(idx, 1);
    } else {
      state.selectedChars.push(charId);
      ensureCharState(charId);
    }
    notify();
  }

  function setSelectedChars(list) {
    state.selectedChars = [...new Set(list)];
    state.selectedChars.forEach(ensureCharState);
    notify();
  }

  function setCharBuild(charId, buildId) {
    const cs = ensureCharState(charId);
    cs.buildId = buildId;
    if (buildId !== 'custom') {
      cs.customSlots = {};
    }
    notify();
  }

  function setCustomSlot(charId, slot, eqId) {
    const cs = ensureCharState(charId);
    const baseEqId = getBaseSlotEquip(charId, cs.buildId, slot);
    const isCustom = eqId !== baseEqId;
    if (!isCustom) {
      delete cs.customSlots[slot];
    } else {
      cs.customSlots[slot] = eqId;
    }
    notify();
    return isCustom;
  }

  function clearCustomSlot(charId, slot) {
    const cs = ensureCharState(charId);
    delete cs.customSlots[slot];
    notify();
  }

  // 批量操作也只更新当前配装，其他配装的毕业记录保留。
  function updateGraduation(charId, slots, graduated) {
    const cs = ensureCharState(charId);
    const equipped = window.AP_DATA.getEffectiveCharSlots(charId, cs);
    const done = new Set(cs.graduatedEquips);
    for (const slot of slots) {
      const id = equipped[slot];
      if (!id) continue;
      if (graduated ?? !done.has(id)) done.add(id);
      else done.delete(id);
    }
    cs.graduatedEquips = [...done].sort();
    notify();
  }

  function toggleSlotOwned(charId, slot) {
    updateGraduation(charId, [slot]);
  }

  function setSlotOwnedBulk(charId, ownedBool) {
    updateGraduation(charId, window.AP_DATA.SLOT_ORDER, ownedBool);
  }

  function markSlotGraduated(charId, slot) {
    updateGraduation(charId, [slot], true);
  }

  function setCompareItems(items) {
    state.compareItems = [...new Set(items)].filter((id) => Boolean(window.AP_DATA.EQUIP_MAP[id]));
    notify();
  }

  function toggleCompareItem(eqId) {
    const idx = state.compareItems.indexOf(eqId);
    if (idx >= 0) state.compareItems.splice(idx, 1);
    else state.compareItems.push(eqId);
    notify();
  }

  function exportJSON() {
    return JSON.stringify(state, null, 2);
  }

  function importJSON(jsonText, opts) {
    const res = parseSave(jsonText);
    localSaveError = '';
    state = res.state;
    notify(opts);
    return { ok: true, migrated: res.migrated };
  }

  function resetProgressOnly() {
    state.charState = {};
    state.selectedChars = [];
    notify();
  }

  function resetAll() {
    localSaveError = '';
    state = createDefaultState();
    notify();
  }

  // 启动时异步恢复上次绑定的本地文件句柄
  initFileSync();

  return {
    getState,
    ensureCharState,
    subscribe,
    subscribeSync,
    getSyncStatus,
    markBackedUp,
    bindNewLocalFile,
    bindExistingLocalFile,
    reauthorizeLocalFile,
    loadFromBoundFile,
    syncNowToBoundFile,
    unbindLocalFile,
    setField,
    toggleBoxChar,
    toggleSelectedChar,
    setSelectedChars,
    setCharBuild,
    setCustomSlot,
    clearCustomSlot,
    toggleSlotOwned,
    setSlotOwnedBulk,
    markSlotGraduated,
    setCompareItems,
    toggleCompareItem,
    exportJSON,
    importJSON,
    resetProgressOnly,
    resetAll
  };
})();
