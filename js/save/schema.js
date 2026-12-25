// 存档交换格式固定为 v4。数据库版本、修订和同步记录不写进用户 JSON。
window.AP_SAVE = window.AP_SAVE || {};
window.AP_SAVE.schema = (function () {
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
    const charState = {};
    for (const id of Object.keys(s.charState || {}).sort()) {
      const cs = s.charState[id];
      if (!hasCharStateData(cs)) continue;
      const customSlots = {};
      for (const slot of window.AP_DATA.SLOT_ORDER) {
        if (cs.customSlots?.[slot]) customSlots[slot] = cs.customSlots[slot];
      }
      charState[id] = { buildId: cs.buildId || 'official', customSlots, graduatedEquips: [...(cs.graduatedEquips || [])].sort() };
    }
    return JSON.stringify({
      version: s.version || CURRENT_VERSION,
      boxChars: s.boxChars || [],
      selectedChars: s.selectedChars || [],
      charState,
      compareItems: s.compareItems || [],
      compareCharId: s.compareCharId || '',
      difficulty: s.difficulty || 'lv80',
      boxOnlyByproduct: Boolean(s.boxOnlyByproduct),
      include4StarInByproduct: Boolean(s.include4StarInByproduct),
      showGraduatedInByproduct: Boolean(s.showGraduatedInByproduct)
    });
  }

  function hasCharStateData(cs) {
    if (!cs) return false;
    return (
      (cs.buildId && cs.buildId !== 'official') ||
      (cs.customSlots && Object.keys(cs.customSlots).length > 0) ||
      (cs.graduatedEquips && cs.graduatedEquips.length > 0)
    );
  }

  function hasUserData(s) {
    if (!s) return false;
    return (
      (s.boxChars && s.boxChars.length > 0) ||
      (s.selectedChars && s.selectedChars.length > 0) ||
      (s.charState && Object.values(s.charState).some(hasCharStateData)) ||
      (s.compareItems && s.compareItems.length > 0)
    );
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
    const parsed = JSON.parse(text.trim());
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
    check(Object.keys(merged.charState).length || hasUserData(merged) || ('boxChars' in parsed && 'selectedChars' in parsed && 'charState' in parsed),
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


  function normalizeSnapshot(text) {
    if (!text) return '';
    try { return getDataSnapshot(parseSave(text).state); }
    catch { return ''; } // 无法识别的基准不能用于自动覆盖。
  }

  return { createDefaultState, getBaseSlotEquip, parseSave, snapshot: getDataSnapshot, hasUserData, normalizeSnapshot };
})();
