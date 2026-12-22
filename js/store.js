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
  const CURRENT_VERSION = 2;

  function createDefaultState() {
    return {
      version: CURRENT_VERSION,
      theme: 'light', // 'light' | 'dark'
      difficulty: 'lv80', // 'lv80' | 'lv70'
      activeTab: 'planner', // 'planner' | 'compare' | 'characters' | 'archive'
      plannerSubTab: 'cover', // 'cover' | 'ranking'
      archiveSubTab: 'equip', // 'equip' | 'dungeon' | 'sets'
      starMode: false, // 是否开启升星同名缺口权重模式
      boxOnlyByproduct: false, // 副产物是否仅显示我的Box角色
      include4StarInByproduct: false, // 副产物默认聚焦金色，可展开紫装
      showGraduatedInByproduct: false, // 副产物是否显示已毕业角色（显示时置灰，不计入推荐人数）
      boxChars: [], // 初始 Box 为空，按需自行勾选
      selectedChars: [], // 初始待刷清单为空
      // 每个角色的配装选择、已毕业部位、自定义替换、当前/目标星级
      // charState[charId] = {
      //   buildId: 'official',
      //   customSlots: { weapon?: eqId, ... },
      //   owned: { weapon: false, top: false, bottom: false, earring: false, ring: false },
      //   stars: { weapon: { cur: 0, target: 0 }, ... } // cur=-1 代表未拥有本体，0~6 为当前星级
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
      starMode: Boolean(s.starMode),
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

  let state = loadState();
  let backupMeta = loadBackupMeta();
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
  let isWritingFile = false;
  let pendingWriteAfterCurrent = false;

  const syncInfo = {
    supported: fsSupported,
    bound: false,
    fileName: '',
    permission: 'none', // 'none' | 'prompt' | 'granted'
    status: 'unbound', // 'unbound' | 'need-permission' | 'syncing' | 'synced' | 'error'
    lastError: ''
  };

  function isDirty() {
    if (!hasUserData(state) && !backupMeta.lastSnapshot) return false;
    return getDataSnapshot(state) !== backupMeta.lastSnapshot;
  }

  function getSyncStatus() {
    return {
      supported: syncInfo.supported,
      bound: syncInfo.bound,
      fileName: syncInfo.fileName,
      permission: syncInfo.permission,
      status: syncInfo.status,
      lastError: syncInfo.lastError,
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

  function markBackedUp(method) {
    backupMeta.lastSnapshot = getDataSnapshot(state);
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
    if (backupMeta.lastMethod === 'file-sync') {
      backupMeta.lastSnapshot = '';
      saveBackupMeta();
    }
    await idbClearHandle();
    notifySync();
    return syncInfo.lastError;
  }

  async function writeStateToHandle(handle) {
    if (!handle) return false;
    if (isWritingFile) {
      pendingWriteAfterCurrent = true;
      return true;
    }
    isWritingFile = true;
    syncInfo.status = 'syncing';
    syncInfo.lastError = '';
    notifySync();

    try {
      const writable = await handle.createWritable();
      await writable.write(exportJSON());
      await writable.close();
      syncInfo.permission = 'granted';
      syncInfo.status = 'synced';
      syncInfo.lastError = '';
      markBackedUp('file-sync');
      return true;
    } catch (err) {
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
    } finally {
      isWritingFile = false;
      if (pendingWriteAfterCurrent) {
        pendingWriteAfterCurrent = false;
        if (fileHandle && syncInfo.permission === 'granted') {
          writeStateToHandle(fileHandle);
        }
      }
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

  async function initFileSync() {
    if (!fsSupported) {
      notifySync();
      return;
    }
    const savedHandle = await idbGetHandle();
    if (!savedHandle) {
      notifySync();
      return;
    }
    fileHandle = savedHandle;
    syncInfo.bound = true;
    syncInfo.fileName = savedHandle.name || '本地存档.json';
    try {
      const perm = await savedHandle.queryPermission({ mode: 'readwrite' });
      let diskNeedsUpgrade = false;
      if (perm === 'granted') {
        // 已持有权限时立即探测文件是否仍存在，并检查是否需要从旧版 JSON 升级
        try {
          const file = await savedHandle.getFile();
          const text = (await file.text()).trim();
          diskNeedsUpgrade = needsFileUpgrade(text);
        } catch (fileErr) {
          if (fileErr && fileErr.name === 'NotFoundError') {
            await handleMissingBoundFile(savedHandle.name);
            return;
          }
        }
      }
      syncInfo.permission = perm === 'granted' ? 'granted' : 'prompt';
      syncInfo.status = perm === 'granted' ? 'synced' : 'need-permission';
      syncInfo.lastError = '';
      notifySync();
      if (perm === 'granted' && (isDirty() || diskNeedsUpgrade)) {
        writeStateToHandle(savedHandle);
      }
    } catch (e) {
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
    let migrated = false;
    if (text) {
      const imp = importJSON(text, { skipAutoSync: true });
      migrated = Boolean(imp && imp.migrated);
    }

    let perm = 'prompt';
    try {
      perm = await handle.requestPermission({ mode: 'readwrite' });
    } catch (e) {
      perm = 'prompt';
    }

    fileHandle = handle;
    syncInfo.bound = true;
    syncInfo.fileName = handle.name || '本地存档.json';
    syncInfo.permission = perm === 'granted' ? 'granted' : 'prompt';
    syncInfo.status = perm === 'granted' ? 'synced' : 'need-permission';
    syncInfo.lastError = '';
    await idbSetHandle(handle);

    if ((!text || migrated) && perm === 'granted') {
      await writeStateToHandle(handle);
    } else if (!migrated) {
      markBackedUp('file-sync');
    } else {
      notifySync();
    }
    return { status: getSyncStatus(), loadedFromFile: Boolean(text), migrated };
  }

  async function reauthorizeLocalFile() {
    if (!fileHandle) throw new Error('尚未绑定本地存档文件');
    const perm = await fileHandle.requestPermission({ mode: 'readwrite' });
    if (perm !== 'granted') {
      syncInfo.permission = 'prompt';
      syncInfo.status = 'need-permission';
      notifySync();
      throw new Error('未获得写入权限');
    }
    syncInfo.permission = 'granted';
    syncInfo.lastError = '';

    // 立即验证磁盘上的原文件是否仍存在
    let fileText = '';
    try {
      const file = await fileHandle.getFile();
      fileText = (await file.text()).trim();
    } catch (err) {
      if (err && err.name === 'NotFoundError') {
        const msg = await handleMissingBoundFile(fileHandle.name);
        throw new Error(msg);
      }
      throw err;
    }

    // 安全保护：若当前浏览器数据为空（例如刚清理过缓存），而本地文件有存档，则自动恢复而不覆盖本地文件
    if (!hasUserData(state) && fileText) {
      try {
        const parsed = JSON.parse(fileText);
        if (parsed && typeof parsed === 'object' && hasUserData(parsed)) {
          const imp = importJSON(fileText, { skipAutoSync: true });
          const migrated = Boolean(imp && imp.migrated);
          if (migrated) {
            const ok = await writeStateToHandle(fileHandle);
            if (!ok) throw new Error(syncInfo.lastError || '写入本地文件失败');
          } else {
            syncInfo.status = 'synced';
            markBackedUp('file-sync');
          }
          return { action: 'restored', migrated, status: getSyncStatus() };
        }
      } catch (e) {
        // 解析失败则继续按常规同步
      }
    }

    const diskNeedsUpgrade = needsFileUpgrade(fileText);
    if (isDirty() || diskNeedsUpgrade) {
      const ok = await writeStateToHandle(fileHandle);
      if (!ok) throw new Error(syncInfo.lastError || '写入本地文件失败');
      return { action: 'written', migrated: diskNeedsUpgrade, status: getSyncStatus() };
    }
    syncInfo.status = 'synced';
    notifySync();
    return { action: 'ready', migrated: false, status: getSyncStatus() };
  }

  async function loadFromBoundFile() {
    if (!fileHandle) throw new Error('尚未绑定本地存档文件');
    let perm = await fileHandle.queryPermission({ mode: 'read' });
    if (perm !== 'granted') {
      perm = await fileHandle.requestPermission({ mode: 'readwrite' });
    }
    if (perm !== 'granted') throw new Error('未获得文件读取权限');
    let text = '';
    try {
      const file = await fileHandle.getFile();
      text = (await file.text()).trim();
    } catch (err) {
      if (err && err.name === 'NotFoundError') {
        const msg = await handleMissingBoundFile(fileHandle.name);
        throw new Error(msg);
      }
      throw err;
    }
    if (!text) throw new Error('本地存档文件为空');
    const imp = importJSON(text, { skipAutoSync: true });
    const migrated = Boolean(imp && imp.migrated);
    const rwPerm = await fileHandle.queryPermission({ mode: 'readwrite' });
    syncInfo.permission = rwPerm === 'granted' ? 'granted' : 'prompt';
    syncInfo.lastError = '';
    if (migrated && rwPerm === 'granted') {
      await writeStateToHandle(fileHandle);
    } else {
      syncInfo.status = rwPerm === 'granted' ? 'synced' : 'need-permission';
      if (!migrated) markBackedUp('file-sync');
      else notifySync();
    }
    return Object.assign(getSyncStatus(), { migrated });
  }

  async function syncNowToBoundFile() {
    if (!fileHandle) throw new Error('尚未绑定本地存档文件');
    if (syncInfo.permission !== 'granted') {
      const perm = await fileHandle.requestPermission({ mode: 'readwrite' });
      if (perm !== 'granted') throw new Error('未获得写入权限');
      syncInfo.permission = 'granted';
    }
    const ok = await writeStateToHandle(fileHandle);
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
        owned: { weapon: false, top: false, bottom: false, earring: false, ring: false },
        stars: {
          weapon: { cur: -1, target: 0 },
          top: { cur: -1, target: 0 },
          bottom: { cur: -1, target: 0 },
          earring: { cur: -1, target: 0 },
          ring: { cur: -1, target: 0 }
        }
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

  function normalizeLoadedState(parsed) {
    let migrated = false;
    const merged = Object.assign(createDefaultState(), parsed);
    if (parsed.version !== CURRENT_VERSION) {
      migrated = true;
    }
    merged.version = CURRENT_VERSION;

    if (Object.prototype.hasOwnProperty.call(parsed, 'includeGuideInByproduct')) {
      migrated = true;
    }
    delete merged.includeGuideInByproduct;

    if (!merged.charState || typeof merged.charState !== 'object') {
      merged.charState = {};
      migrated = true;
    } else {
      const D = window.AP_DATA;
      const slots = ['weapon', 'top', 'bottom', 'earring', 'ring'];
      Object.entries(merged.charState).forEach(([charId, cs]) => {
        if (!cs || typeof cs !== 'object') return;
        const ch = D && D.CHAR_MAP && D.CHAR_MAP[charId];
        const validBuildIds = ch && ch.builds ? ch.builds.map((b) => b.id) : ['official', 'mid4'];
        if (!cs.buildId || !validBuildIds.includes(cs.buildId)) {
          cs.buildId = 'official';
          migrated = true;
        }
        if (!cs.customSlots || typeof cs.customSlots !== 'object') {
          cs.customSlots = {};
          migrated = true;
        } else {
          Object.keys(cs.customSlots).forEach((slot) => {
            if (cs.customSlots[slot] === getBaseSlotEquip(charId, cs.buildId, slot)) {
              delete cs.customSlots[slot];
              migrated = true;
            }
          });
        }
        if (!cs.owned || typeof cs.owned !== 'object') {
          cs.owned = { weapon: false, top: false, bottom: false, earring: false, ring: false };
          migrated = true;
        } else {
          slots.forEach((slot) => {
            if (typeof cs.owned[slot] !== 'boolean') {
              cs.owned[slot] = Boolean(cs.owned[slot]);
              migrated = true;
            }
          });
        }
        if (!cs.stars || typeof cs.stars !== 'object') {
          cs.stars = {};
          migrated = true;
        }
        slots.forEach((slot) => {
          if (!cs.stars[slot] || typeof cs.stars[slot] !== 'object') {
            cs.stars[slot] = { cur: cs.owned[slot] ? 0 : -1, target: 0 };
            migrated = true;
          }
        });
      });
    }
    return { state: merged, migrated };
  }

  function needsFileUpgrade(rawText) {
    if (!rawText) return false;
    try {
      const parsed = JSON.parse(rawText);
      if (!parsed || typeof parsed !== 'object') return false;
      return normalizeLoadedState(parsed).migrated;
    } catch (e) {
      return false;
    }
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultState();
      const parsed = JSON.parse(raw);
      const res = normalizeLoadedState(parsed);
      if (res.migrated) {
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(res.state));
        } catch (e) {
          // ignore quota/private mode errors
        }
      }
      return res.state;
    } catch (e) {
      return createDefaultState();
    }
  }

  function saveState() {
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

  function toggleSlotOwned(charId, slot) {
    const cs = ensureCharState(charId);
    cs.owned[slot] = !cs.owned[slot];
    if (cs.owned[slot] && cs.stars[slot].cur < 0) {
      cs.stars[slot].cur = cs.stars[slot].target;
    } else if (!cs.owned[slot] && cs.stars[slot].cur >= cs.stars[slot].target) {
      cs.stars[slot].cur = -1;
    }
    notify();
  }

  function setSlotOwnedBulk(charId, ownedBool) {
    const cs = ensureCharState(charId);
    ['weapon', 'top', 'bottom', 'earring', 'ring'].forEach((slot) => {
      cs.owned[slot] = ownedBool;
      if (ownedBool && cs.stars[slot].cur < cs.stars[slot].target) {
        cs.stars[slot].cur = cs.stars[slot].target;
      } else if (!ownedBool) {
        cs.stars[slot].cur = -1;
      }
    });
    notify();
  }

  function setSlotStar(charId, slot, field, val) {
    const cs = ensureCharState(charId);
    const num = Number(val);
    cs.stars[slot][field] = num;
    if (field === 'cur' && num > cs.stars[slot].target) {
      cs.stars[slot].target = Math.max(0, num);
    }
    if (field === 'target' && num < cs.stars[slot].cur) {
      cs.stars[slot].cur = num;
    }
    cs.owned[slot] = cs.stars[slot].cur >= cs.stars[slot].target;
    notify();
  }

  function markEquipObtained(charId, slot) {
    const cs = ensureCharState(charId);
    if (!state.starMode) {
      cs.owned[slot] = true;
      if (cs.stars[slot].cur < 0) cs.stars[slot].cur = 0;
    } else {
      const nextCur = Math.min(cs.stars[slot].target, cs.stars[slot].cur + 1);
      cs.stars[slot].cur = nextCur;
      cs.owned[slot] = cs.stars[slot].cur >= cs.stars[slot].target;
    }
    notify();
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
    const parsed = JSON.parse(jsonText);
    if (!parsed || typeof parsed !== 'object') throw new Error('无效的 JSON 数据');
    const res = normalizeLoadedState(parsed);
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
    setSlotStar,
    markEquipObtained,
    setCompareItems,
    toggleCompareItem,
    exportJSON,
    importJSON,
    resetProgressOnly,
    resetAll
  };
})();
