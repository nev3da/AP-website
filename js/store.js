/**
 * 本地持久化状态管理（localStorage + JSON 导入/导出）
 * 独立单机运行，刷新不丢失，支持换设备备份。
 */

window.AP_STORE = (function () {
  const STORAGE_KEY = 'ap_equip_planner_v1';

  function createDefaultState() {
    return {
      version: 1,
      theme: 'light', // 'light' | 'dark'
      difficulty: 'lv80', // 'lv80' | 'lv70'
      activeTab: 'planner', // 'planner' | 'compare' | 'characters' | 'archive'
      plannerSubTab: 'cover', // 'cover' | 'ranking'
      archiveSubTab: 'equip', // 'equip' | 'dungeon' | 'sets'
      starMode: false, // 是否开启追星同名缺口权重模式
      boxOnlyByproduct: false, // 副产物是否仅显示我的Box角色
      includeGuideInByproduct: true, // 副产物是否包含公测攻略配装角色
      include4StarInByproduct: false, // 副产物默认聚焦 5★，可展开 4★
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

  let state = loadState();
  const listeners = new Set();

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

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultState();
      const parsed = JSON.parse(raw);
      return Object.assign(createDefaultState(), parsed);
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

  function notify() {
    saveState();
    listeners.forEach((fn) => fn(state));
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
    cs.customSlots[slot] = eqId;
    notify();
  }

  function clearCustomSlot(charId, slot) {
    const cs = ensureCharState(charId);
    delete cs.customSlots[slot];
    notify();
  }

  function toggleSlotOwned(charId, slot) {
    const cs = ensureCharState(charId);
    cs.owned[slot] = !cs.owned[slot];
    // 同步星级模式的基础本体状态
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

  // 一键在副本结果里点「刚出货！」：在普通模式下标为已拥有，在追星模式下 +1 进度（简化：直接标完成或当前星级提升）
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

  function importJSON(jsonText) {
    const parsed = JSON.parse(jsonText);
    if (!parsed || typeof parsed !== 'object') throw new Error('无效的 JSON 数据');
    state = Object.assign(createDefaultState(), parsed);
    notify();
    return true;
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

  return {
    getState,
    ensureCharState,
    subscribe,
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
