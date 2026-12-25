// 不加载可选模块，独立验证当前存档格式和同步逻辑。
const test = require('node:test');
const assert = require('node:assert/strict');
const { primary, boot, save, key, first, second } = require('./store-fixture');

test('手动毕业、取消和批量更新按角色部位生效，相同装备的需求互不影响', async () => {
  const { store, engine, tick, disk } = await boot();
  store.setSelectedChars([first, second]);
  const weapon = engine.getEffectiveCharSlots(first).weapon;
  store.setCustomSlot(second, 'weapon', weapon);
  const demand = () => engine.collectDemand(store.getState());
  assert.equal(demand().itemsMap[weapon].owners.length, 2);
  store.markSlotGraduated(first, 'weapon');
  assert.equal(demand().itemsMap[weapon].owners.length, 1);
  assert.equal(demand().itemsMap[weapon].owners[0].charId, second);
  store.toggleSlotOwned(first, 'weapon');
  assert.equal(demand().itemsMap[weapon].owners.length, 2);
  store.setSlotOwnedBulk(first, true);
  store.setSlotOwnedBulk(second, true);
  assert.equal(demand().itemList.length, 0);
  store.setSlotOwnedBulk(first, false);
  assert.equal(demand().itemList.length, 5);
  await tick();
  assert.deepEqual(JSON.parse(disk.text), JSON.parse(store.exportJSON()));
});

test('切换预设、自选和恢复预设不串用进度，批量操作仅影响当前五件', async () => {
  const { store, engine, disk, tick } = await boot();
  store.toggleSelectedChar(first);
  const remaining = () => engine.collectDemand(store.getState()).itemList.length;
  store.setCharBuild(first, 'mid4');
  store.setSlotOwnedBulk(first, true);
  store.setCharBuild(first, 'official');
  assert.equal(remaining(), 5);
  store.toggleSlotOwned(first, 'weapon');
  store.setCustomSlot(first, 'weapon', '辉光裂痕');
  assert.equal(remaining(), 5);
  store.clearCustomSlot(first, 'weapon');
  assert.equal(remaining(), 4);
  store.setSlotOwnedBulk(first, false);
  await tick();
  store.importJSON(disk.text);
  store.setCharBuild(first, 'mid4');
  assert.equal(remaining(), 0);
  store.setCharBuild(first, 'official');
  assert.equal(remaining(), 5);
});

test('紫装毕业不会隐藏同部位金装副产物', async () => {
  const { store, engine } = await boot({ bound: false });
  store.toggleBoxChar(first);
  store.setCharBuild(first, 'mid4');
  store.setSlotOwnedBulk(first, true);
  const { weapon } = engine.getEffectiveCharSlots(first);
  const findUser = () => engine.compareItemsAcrossDungeons(['琉璃卷云'], store.getState()).results
    .flatMap((ev) => ev.byproducts).filter((bp) => bp.eqId === weapon)
    .flatMap((bp) => bp.users).find((u) => u.charId === first);
  assert.equal(findUser().isGraduated, false);
  store.setCharBuild(first, 'official');
  store.markSlotGraduated(first, 'weapon');
  assert.equal(findUser(), undefined);
  store.setField('showGraduatedInByproduct', true);
  assert.equal(findUser().isGraduated, true);
});

test('米蒂紫装保留全部 12 组最小解，同一次规划中共享副本评估结果', async () => {
  const { store, engine } = await boot({ bound: false });
  store.toggleSelectedChar('midi');
  store.setCharBuild('midi', 'mid4');
  const plan = engine.buildFullPlan(store.getState());
  const cover = plan.equipFullCover;
  assert.equal(cover.minCount, 3);
  assert.equal(cover.totalEquivalentCount, 12);
  assert.equal(cover.solutions.length, 12);
  const groups = new Set();
  for (const sol of cover.solutions) {
    assert.equal(sol.dungeons.length, 3);
    groups.add(sol.dungeons.map((ev) => ev.dungeon.id).sort().join(','));
    for (const id of cover.coverableIds) assert.ok(sol.dungeons.some((ev) => ev.dungeon.drops[id]));
    for (const ev of sol.dungeons) assert.ok(plan.allRankings.includes(ev));
  }
  assert.equal(groups.size, 12);
  store.setField('difficulty', 'lv70');
  const next = engine.buildFullPlan(store.getState());
  assert.ok(!next.allRankings.includes(plan.allRankings[0]));
});

test('单件比对统计全部角色，多件比对按角色去重', async () => {
  const { store, engine } = await boot({ bound: false });
  for (const ids of [['燃铁之响'], ['归律之诗'], ['归律之音']]) {
    const { results } = engine.compareItemsAcrossDungeons(ids, store.getState());
    assert.ok(results.length);
    for (const ev of results) {
      assert.equal(ev.hitCharCount, 7);
      for (const item of ev.matchedItems) assert.equal(item.owners.length, 7);
    }
  }
  const both = engine.compareItemsAcrossDungeons(['归律之诗', '炽天穹'], store.getState())
    .results.find((ev) => ev.hitCount === 2);
  assert.equal(both.matchedItems.reduce((sum, item) => sum + item.owners.length, 0), 9);
  assert.equal(both.hitCharCount, 7);
});

test('双方数据冲突时暂停自动写入，允许选择读取文件', async () => {
  const { store, disk, tick } = await boot({ text: save([first]), storage: { [key]: save([second]) } });
  assert.equal(store.getSyncStatus().status, 'error');
  assert.deepEqual(JSON.parse(store.exportJSON()).boxChars, [second]);
  store.toggleSelectedChar(second);
  await tick();
  assert.equal(disk.writes, 0);
  await store.loadFromBoundFile();
  assert.deepEqual(JSON.parse(store.exportJSON()).boxChars, [first]);
  assert.equal(JSON.parse(disk.text).version, 4);
});

test('写入期间再次修改时补写，不能提前显示已同步', async () => {
  const { store, disk, tick } = await boot();
  store.toggleBoxChar(first);
  disk.beforeClose = () => {
    disk.beforeClose = null;
    store.toggleBoxChar(second);
  };
  store.subscribeSync((s) => {
    if (s.status === 'synced' && !s.dirty) assert.deepEqual(JSON.parse(disk.text).boxChars, [first, second]);
  });
  await tick();
  assert.equal(disk.writes, 2);
  assert.deepEqual(JSON.parse(disk.text).boxChars, [first, second]);
  assert.equal(store.getSyncStatus().dirty, false);
});

test('手动备份不取消待写入的修改，刷新后仍可补写', async () => {
  for (const method of ['copy', 'download']) {
    const { store, disk, tick, storage } = await boot();
    store.toggleBoxChar(first);
    store.markBackedUp(method);
    assert.equal(store.getSyncStatus().dirty, true);
    await tick();
    assert.deepEqual(JSON.parse(disk.text).boxChars, [first]);
    store.toggleBoxChar(second);
    store.markBackedUp(method);
    await store.whenIdle();
    const reopened = await boot({ storage, text: disk.text });
    assert.deepEqual(JSON.parse(reopened.disk.text).boxChars, [first, second]);
  }
});

test('补写失败时只确认已落盘的快照，允许再次同步', async () => {
  const { store, disk } = await boot();
  store.toggleBoxChar(first);
  disk.beforeClose = () => {
    disk.beforeClose = () => { throw new Error('写入失败'); };
    store.toggleBoxChar(second);
  };
  await assert.rejects(store.syncNowToBoundFile(), /写入失败/);
  assert.equal(store.getSyncStatus().status, 'error');
  assert.equal(store.getSyncStatus().dirty, true);
  assert.deepEqual(JSON.parse(disk.text).boxChars, [first]);
  disk.beforeClose = null;
  await store.syncNowToBoundFile();
  assert.deepEqual(JSON.parse(disk.text).boxChars, [first, second]);
  assert.equal(store.getSyncStatus().dirty, false);
});

test('无效导入不会修改内存、浏览器存储或绑定文件', async () => {
  const { store, storage, disk, tick } = await boot({ text: save([first]) });
  const before = store.exportJSON();
  const invalid = [
    { version: 5 }, { compareItems: ['未知装备'] }, { boxChars: ['未知角色'] },
    { selectedChars: {} }, { compareCharId: '未知角色' }, { charState: [] },
    { charState: { [first]: { customSlots: { weapon: '归律之诗' } } } },
    { charState: { [first]: { graduatedEquips: ['不存在的装备'] } } },
    { charState: { [first]: { graduatedEquips: ['云啸风吟', '云啸风吟'] } } }
  ];
  for (const patch of invalid) {
    assert.throws(() => store.importJSON(JSON.stringify({ ...JSON.parse(save()), ...patch })));
  }
  for (const text of ['{', '[]', '{}', '{"other":1}']) assert.throws(() => store.importJSON(text));
  await tick();
  assert.equal(store.exportJSON(), before);
  assert.deepEqual(JSON.parse(primary(storage)), JSON.parse(before));
  assert.equal(disk.writes, 0);
});

test('无关 JSON 不能被绑定、自动升级或重新授权后覆盖', async () => {
  for (const permission of ['prompt', 'granted']) {
    const text = '{"other":1}';
    const { store, tick, disk } = await boot({ text, permission, storage: { [key]: save([first]) } });
    if (permission === 'prompt') await assert.rejects(store.reauthorizeLocalFile());
    assert.equal(store.getSyncStatus().status, 'error');
    await assert.rejects(store.loadFromBoundFile());
    await assert.rejects(store.syncNowToBoundFile());
    store.toggleBoxChar(second);
    await tick();
    assert.equal(disk.text, text);
    await store.unbindLocalFile();
    await assert.rejects(store.bindExistingLocalFile());
    assert.equal(store.getSyncStatus().bound, false);
    assert.equal(disk.writes, 0);
  }
});

test('未加载迁移模块时保留不支持的文件，拒绝导入并继续读写当前版本', async () => {
  const old = save([first], 3);
  const { store, storage, disk, tick } = await boot({ text: old, storage: { [key]: save([second]) } });
  assert.equal(store.getSyncStatus().status, 'error');
  assert.throws(() => store.importJSON(old), /版本不受支持/);
  assert.deepEqual(JSON.parse(store.exportJSON()).boxChars, [second]);
  store.toggleBoxChar(first);
  await tick();
  assert.equal(disk.writes, 0);
  assert.equal(disk.text, old);
  assert.deepEqual(JSON.parse(primary(storage)).boxChars, [second, first]);
});

test('浏览器存档版本不受支持时，操作页面和失败的导入不覆盖原数据', async () => {
  const raw = save([first], 3);
  const { store, storage } = await boot({ storage: { [key]: raw }, bound: false });
  assert.ok(store.getSyncStatus().localSaveError);
  store.setField('activeTab', 'characters');
  store.toggleBoxChar(second);
  assert.throws(() => store.importJSON('{}'));
  assert.equal(storage[key], raw);
  store.importJSON(save([second]));
  await store.whenIdle();
  assert.equal(storage[key], raw);
  assert.equal(store.getSyncStatus().localSaveError, '');
  assert.deepEqual(JSON.parse(primary(storage)).boxChars, [second]);
});

test('Lv.70 低效刷取预警文案使用对应难度的常规危机讨伐名', async () => {
  const { store, engine } = await boot({ bound: false });
  store.toggleSelectedChar(first);
  // 仅保留耳环未毕业，触发低效饰品稀释预警
  for (const slot of ['weapon', 'top', 'bottom', 'ring']) {
    store.markSlotGraduated(first, slot);
  }
  store.setField('difficulty', 'lv70');
  const plan = engine.buildFullPlan(store.getState());
  assert.ok(plan.warnings.length > 0);
  const w = plan.warnings[0];
  assert.ok(w.pairedCrisisName);
  assert.ok(w.message.includes(`「${w.pairedCrisisName}」`));
});

test('低效预警跟随当前覆盖方案，排行榜沿用选择，方案减少时回退', async () => {
  const { store, engine, data } = await boot({ bound: false });
  store.toggleSelectedChar(first);
  store.setCharBuild(first, 'mid4');
  for (const slot of ['weapon', 'top', 'bottom', 'ring']) store.markSlotGraduated(first, slot);

  // 只在本次测试的独立数据中模拟两处来源的饰品期望不同。
  const low = data.DUNGEON_MAP.eq_p06;
  low.drops['望月之芳'].weight4 = 0.01;
  const plan = (idx) => engine.buildFullPlan(store.getState(), undefined, idx);
  for (const difficulty of ['lv80', 'lv70']) {
    store.setField('difficulty', difficulty);
    store.setField('plannerSubTab', 'cover');
    const initial = plan(0);
    assert.equal(initial.equipFullCover.solutions.length, 2);
    assert.equal(initial.warnings.length, 0);
    for (const tab of ['cover', 'ranking']) {
      store.setField('plannerSubTab', tab);
      const next = plan(1);
      assert.equal(next.activeSolution, next.equipFullCover.solutions[1]);
      assert.equal(next.warnings.length, 1);
      assert.equal(next.warnings[0].dungeonName, low.name);
      assert.equal(plan(0).warnings.length, 0);
    }
  }

  store.setCustomSlot(first, 'earring', '乘风巡空');
  const single = plan(1);
  assert.equal(single.equipFullCover.solutions.length, 1);
  assert.equal(single.activeSolution, single.equipFullCover.solutions[0]);
  assert.equal(single.warnings[0].dungeonName, '苍雷之卫');
  store.markSlotGraduated(first, 'earring');
  const empty = plan(1);
  assert.equal(empty.activeSolution, undefined);
  assert.equal(empty.warnings.length, 0);
});

test('清空待刷与进度保留 Box、预设和自选装备，清除所有配装的毕业记录', async () => {
  const { store, disk, tick } = await boot();
  store.toggleBoxChar(first);
  store.toggleSelectedChar(first);
  store.setSlotOwnedBulk(first, true);
  store.setCharBuild(first, 'mid4');
  store.setCustomSlot(first, 'earring', '乘风巡空');
  store.markSlotGraduated(first, 'earring');
  store.markSlotGraduated(second, 'weapon');
  store.resetProgressOnly();
  await tick();
  const saved = JSON.parse(disk.text);
  assert.deepEqual(saved.boxChars, [first]);
  assert.deepEqual(saved.selectedChars, []);
  assert.deepEqual(saved.charState[first], {
    buildId: 'mid4', customSlots: { earring: '乘风巡空' }, graduatedEquips: []
  });
  assert.deepEqual(saved.charState[second].graduatedEquips, []);
});

test('浏览器写入失败时提示用户，恢复后自动补存内存中的改动', async () => {
  const { store, db, storage } = await boot({ bound: false });
  db.blocked = true;
  store.toggleBoxChar(first);
  await store.whenIdle();
  assert.match(store.getSyncStatus().localSaveError, /保存失败/);
  assert.deepEqual(JSON.parse(primary(storage)).boxChars, []);
  db.blocked = false;
  store.toggleSelectedChar(second);
  await store.whenIdle();
  assert.equal(store.getSyncStatus().localSaveError, '');
  assert.deepEqual(JSON.parse(primary(storage)).boxChars, [first]);
  assert.deepEqual(JSON.parse(primary(storage)).selectedChars, [second]);
});

test('浏览器拒绝读取时显示警告，普通操作不能覆盖未读到的存档', async () => {
  const original = save([first]);
  const data = { [key]: original };
  const storage = new Proxy(data, { get() { throw new Error('SecurityError'); } });
  const { store } = await boot({ storage, bound: false });
  assert.match(store.getSyncStatus().localSaveError, /无法访问/);
  store.toggleSelectedChar(second);
  assert.equal(data[key], original);
});

test('相同配装按种类去重，需求总件数按每个角色的未毕业部位累计', async () => {
  const { store, engine } = await boot({ bound: false });
  store.setSelectedChars([first, second]);
  for (const id of [first, second]) store.setCharBuild(id, 'mid4');
  const counts = () => {
    const demand = engine.collectDemand(store.getState());
    return [demand.itemList.length, demand.totalCount, demand.bySlotCount.earring];
  };
  assert.deepEqual(counts(), [5, 10, 2]);
  store.markSlotGraduated(first, 'earring');
  assert.deepEqual(counts(), [5, 9, 1]);
  store.markSlotGraduated(second, 'earring');
  assert.deepEqual(counts(), [4, 8, 0]);
});

test('最高单次掉率按至少命中一件的概率标记，保留并列结果', async () => {
  const { store, engine } = await boot({ bound: false });
  const best = (ids) => engine.compareItemsAcrossDungeons(ids, store.getState()).results
    .filter((r) => r.badges.some((badge) => badge.type === 'best-rate'));
  const winners = best(['承启黎明', '雷羽疾歌', '青流华']);
  assert.equal(winners.length, 1);
  assert.equal(winners[0].dungeon.name, '……本来想捡海草');
  assert.ok(Math.abs(winners[0].atLeastOneHitProb - 0.6636) < 1e-9);
  store.setField('difficulty', 'lv70');
  const tied = best(['望月之芳']);
  assert.equal(tied.length, 2);
  for (const r of tied) {
    assert.ok(Math.abs(r.totalExpectedDrops - 1.008) < 1e-9);
    assert.ok(Math.abs(r.atLeastOneHitProb - 0.707245056) < 1e-9);
  }
});

test('备份记录写入失败后，浏览器存储恢复时会随正常保存自动补写并清除警告', async () => {
  const { store, db } = await boot({ bound: false });
  store.toggleBoxChar(first);
  await store.whenIdle();
  db.blocked = true;
  await store.markBackedUp('download');
  assert.match(store.getSyncStatus().localSaveError, /备份记录/);
  db.blocked = false;
  store.toggleBoxChar(second);
  await store.whenIdle();
  assert.equal(store.getSyncStatus().localSaveError, '');
  assert.equal(db.head.backup.method, 'download');
  assert.equal(store.getSyncStatus().dirty, true);
});

test('浏览器存档读取异常时暂停自动同步，手动重新读取本地文件后恢复正常', async () => {
  const corrupted = '{bad-json';
  const storage = { [key]: corrupted };
  const { store, disk } = await boot({ storage, text: save([first]) });
  assert.ok(store.getSyncStatus().localSaveError);
  assert.equal(store.getSyncStatus().status, 'error');
  assert.equal(storage[key], corrupted);
  assert.deepEqual(JSON.parse(store.exportJSON()).boxChars, []);
  await assert.rejects(store.reauthorizeLocalFile(), /浏览器存档读取异常/);
  assert.equal(storage[key], corrupted);
  await store.loadFromBoundFile();
  assert.equal(store.getSyncStatus().localSaveError, '');
  assert.equal(store.getSyncStatus().status, 'synced');
  assert.deepEqual(JSON.parse(primary(storage)).boxChars, [first]);
  assert.equal(disk.writes, 0);
});

test('仅残留默认空角色状态时不视作有效用户数据，不会误报未备份或阻断文件恢复', async () => {
  const storage = {};
  const { store } = await boot({ storage, bound: false });
  store.toggleSelectedChar(first);
  store.resetProgressOnly();
  assert.equal(store.getSyncStatus().hasData, false);
  assert.equal(store.getSyncStatus().dirty, false);
  await store.whenIdle();
  const reopened = await boot({ storage: { [key]: primary(storage) }, text: save([second]) });
  assert.equal(reopened.store.getSyncStatus().status, 'synced');
  assert.deepEqual(JSON.parse(reopened.store.exportJSON()).boxChars, [second]);
});
