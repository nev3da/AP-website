// 不加载可选模块，独立验证当前存档格式和同步逻辑。
const test = require('node:test');
const assert = require('node:assert/strict');
const { boot, save, key, first, second } = require('./store-fixture');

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
  assert.deepEqual(JSON.parse(storage[key]), JSON.parse(before));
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
  assert.deepEqual(JSON.parse(storage[key]).boxChars, [second, first]);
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
  assert.equal(store.getSyncStatus().localSaveError, '');
  assert.deepEqual(JSON.parse(storage[key]).boxChars, [second]);
});
