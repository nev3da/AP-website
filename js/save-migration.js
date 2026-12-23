/**
 * 可选的旧存档兼容模块。在 store.js 之前加载。
 * 只转换刚解析的对象，不访问浏览器存储或文件。转换结果仍须通过当前格式校验。
 */
window.AP_SAVE_MIGRATION = (function () {
  const D = window.AP_DATA;

  // v1 已下架的社区配装，仅列出与官方配装不同的部位，供迁移毕业记录使用。
  const V1_GUIDE_OVERRIDES = {
    'moyin:guide_1': { bottom: '战意征痕', ring: '惊霆的判罚' },
    'lanxiangzi:guide_1': { weapon: '辉光裂痕' },
    'lanxiangzi:guide_2': { weapon: '辉光裂痕', top: '战风盈身', bottom: '战意征痕', earring: '激流', ring: '磐途遗痕' },
    'misha:guide_1': { top: '星息流转', bottom: '星息之光', earring: '翠之息', ring: '青之生' },
    'luluka:guide_1': { top: '战风盈身', bottom: '战意征痕', earring: '激流', ring: '巨浪击天' },
    'luluka:guide_2': { top: '破晓序曲', bottom: '夜幕终曲', earring: '断空印记', ring: '鸣霆余烬' },
    'abi:guide_1': { weapon: '潮汐圣典', top: '破晓序曲', bottom: '夜幕终曲', earring: '断空印记', ring: '鸣霆余烬' },
    'abi:guide_2': { weapon: '潮汐圣典', top: '未竟的征途', bottom: '未尽的荒路', earring: '激流', ring: '巨浪击天' },
    'falanta:guide_1': { ring: '鸣霆余烬' },
    'jisebeilu:guide_1': { ring: '鸣霆余烬' },
    'jisebeilu:guide_2': { top: '星息流转', bottom: '星息之光', ring: '碎星' },
    'xifuliya:guide_1': { top: '星云同声', bottom: '心之回响', earring: '翠华响', ring: '琉璃卷云' },
    'hanyouyou:guide_1': { weapon: '不熄的炎光' },
    'pengpeng:guide_1': { top: '未竟的征途', bottom: '未尽的荒路', earring: '激流', ring: '巨浪击天' },
    'lili:guide_2': { top: '战风盈身', bottom: '战意征痕', earring: '激流', ring: '巨浪击天' },
    'xinglinzhe:guide_2': { top: '战风盈身', bottom: '战意征痕', earring: '激流', ring: '巨浪击天' },
    'katalu:guide_1': { weapon: '潮汐圣典' },
    'ainisi:guide_1': { top: '星息流转', bottom: '星息之光', earring: '日月轮转', ring: '星河回澜' },
    'nuonuo:guide_1': { weapon: '迅霆断岳', top: '星息流转', bottom: '星息之光' }
  };

  function check(ok, field) {
    if (!ok) throw new Error(`无效的装备规划器存档：${field}`);
  }

  function isRecord(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  }

  function checkSlots(map, field) {
    check(isRecord(map) && Object.keys(map).every((slot) => D.SLOT_ORDER.includes(slot)), field);
  }

  function migrateCharacter(charId, cs, version, starMode) {
    check(Object.prototype.hasOwnProperty.call(D.CHAR_MAP, charId) && isRecord(cs), 'charState.' + charId);
    check(!('graduatedEquips' in cs), charId + '.graduatedEquips');
    const { owned = {}, stars = {}, customSlots = {} } = cs;
    checkSlots(owned, charId + '.owned');
    checkSlots(customSlots, charId + '.customSlots');
    check(version < 3 || !('stars' in cs), charId + '.stars');
    checkSlots(stars, charId + '.stars');

    // v1 社区配装已下架。用原方案和自选装备还原当时勾选的装备，再切回官方方案。
    if (cs.buildId === undefined) cs.buildId = 'official';
    cs.customSlots = customSlots;
    const slots = D.getEffectiveCharSlots(charId, cs);
    if (version === 1 && ['guide_1', 'guide_2'].includes(cs.buildId)) {
      Object.assign(slots, V1_GUIDE_OVERRIDES[charId + ':' + cs.buildId], customSlots);
      cs.buildId = 'official';
    }

    // v1/v2 以当时启用的模式为准，v3 只使用部位勾选。
    cs.graduatedEquips = [];
    for (const slot of D.SLOT_ORDER) {
      check(owned[slot] === undefined || typeof owned[slot] === 'boolean', charId + '.owned.' + slot);
      const st = stars[slot];
      if (st !== undefined) {
        check(isRecord(st) && Number.isInteger(st.cur) && Number.isInteger(st.target) &&
          st.cur >= -1 && st.target >= 0 && st.cur <= st.target && st.target <= 6,
          charId + '.stars.' + slot);
      }
      const done = starMode && st ? st.cur >= st.target : owned[slot];
      if (done) cs.graduatedEquips.push(slots[slot]);
    }
    delete cs.owned;
    delete cs.stars;
  }

  function migrateSave(data) {
    const version = data.version;
    if (![1, 2, 3, 4].includes(version)) return false;

    // 部分已经升级的存档仍带有旧筛选项。
    const hasGuideFilter = 'includeGuideInByproduct' in data;
    if (hasGuideFilter) {
      check(typeof data.includeGuideInByproduct === 'boolean', 'includeGuideInByproduct');
      delete data.includeGuideInByproduct;
    }
    if (version === 4) return hasGuideFilter;

    if ('starMode' in data) check(version < 3 && typeof data.starMode === 'boolean', 'starMode');
    if (data.charState !== undefined) {
      check(isRecord(data.charState), 'charState');
      for (const [charId, cs] of Object.entries(data.charState)) {
        migrateCharacter(charId, cs, version, data.starMode);
      }
    }
    delete data.starMode;
    data.version = 4;
    return true;
  }

  function migrateBackupMeta(meta) {
    // 旧版只有一次备份的快照，手动复制或下载不能作为文件同步基线。
    if (meta.fileSnapshot === undefined && meta.lastMethod === 'file-sync') {
      meta.fileSnapshot = meta.lastSnapshot;
    }
  }

  return { migrateSave, migrateBackupMeta };
})();
