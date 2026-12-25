// 页面继续使用同步的业务接口。持久化和文件同步由存档模块负责。
window.AP_STORE = (function () {
  const { schema, createSession, createSync } = window.AP_SAVE;
  const { createDefaultState, getBaseSlotEquip, parseSave } = schema;
  const listeners = new Set(), syncListeners = new Set();
  let state = createDefaultState();

  function emit() {
    listeners.forEach((fn) => fn(state));
  }

  const session = createSession({
    getState: () => state,
    replace(next) { state = next; emit(); },
    notifySync() {
      const info = sync.getSyncStatus();
      syncListeners.forEach((fn) => fn(info));
    }
  });
  const sync = createSync(session);

  function subscribeSync(fn) {
    syncListeners.add(fn);
    return () => syncListeners.delete(fn);
  }

  function notify(reason, original, review, recover) {
    session.save(reason, original, review, recover);
    emit();
  }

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

  function importJSON(jsonText) {
    const res = parseSave(jsonText);
    state = res.state;
    notify('导入前', res.migrated ? jsonText : null, 'import', true);
    return { ok: true, migrated: res.migrated };
  }

  function resetProgressOnly() {
    if (!session.writable || session.head.readError) return false;
    for (const cs of Object.values(state.charState)) cs.graduatedEquips = [];
    state.selectedChars = [];
    notify('清空进度前');
    return true;
  }

  function resetAll() {
    state = createDefaultState();
    notify('恢复默认前', null, false, true);
  }

  return {
    ...sync,
    getState,
    ensureCharState,
    subscribe,
    subscribeSync,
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
