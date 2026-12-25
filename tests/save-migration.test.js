const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { primary, boot: bootStore, save, key, first, second } = require('./store-fixture');

// 按页面脚本顺序加载，确保迁移模块在首次读取 localStorage 前已经就绪。
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script src="\.\/js\/([^"?]+\.js)/g)]
  .map((match) => match[1]).filter((name) => name !== 'app.js');
const boot = (options) => bootStore({ ...options, scripts });

test('浏览器为空时先恢复文件，升级 v1 至 v3', async () => {
  for (const version of [1, 2, 3, 4]) {
    const { store, disk, storage } = await boot({ text: save([first], version) });
    assert.deepEqual(JSON.parse(primary(storage)).boxChars, [first]);
    assert.deepEqual(JSON.parse(disk.text).boxChars, [first]);
    assert.equal(JSON.parse(disk.text).version, 4);
    assert.equal(disk.writes, version < 4 ? 1 : 0);
    assert.equal(store.getSyncStatus().dirty, false);
  }
});

test('旧版按当前模式迁移毕业状态，新存档记录毕业装备 ID', async () => {
  for (const starMode of [true, false]) {
    const old = JSON.parse(save([first], 2));
    old.selectedChars = [first];
    old.starMode = starMode;
    old.charState[first] = {
      owned: { weapon: true, ring: false },
      stars: { weapon: { cur: 5, target: 6 }, ring: { cur: 2, target: 2 } }
    };
    const { store, disk, storage, engine } = await boot({ text: JSON.stringify(old) });
    const saved = JSON.parse(disk.text);
    const slots = engine.getEffectiveCharSlots(first);
    assert.deepEqual(saved.charState[first].graduatedEquips, [starMode ? slots.ring : slots.weapon]);
    assert.equal('owned' in saved.charState[first], false);
    assert.equal('starMode' in saved, false);
    assert.equal('stars' in saved.charState[first], false);
    assert.deepEqual(JSON.parse(primary(storage)), saved);
    assert.equal(store.importJSON(disk.text).migrated, false);
    assert.equal(engine.collectDemand(store.getState()).itemList.length, 4);
  }
});

test('重新授权后恢复旧版角色进度', async () => {
  const old = JSON.parse(save([first], 1));
  old.charState[first] = { buildId: 'guide_1', owned: { weapon: true } };
  const { store, disk } = await boot({ text: JSON.stringify(old), permission: 'prompt' });
  assert.equal(disk.writes, 0);
  assert.equal((await store.reauthorizeLocalFile()).action, 'restored');
  const cs = JSON.parse(disk.text).charState[first];
  assert.equal(cs.buildId, 'official');
  assert.deepEqual(cs.graduatedEquips, ['云啸风吟']);
});

test('v1 社区配装的毕业记录归原装备，v3 自选装备优先于预设', async () => {
  const { store, engine } = await boot({ bound: false });
  for (const version of [1, 3]) {
    const old = JSON.parse(save([], version));
    old.selectedChars = ['lanxiangzi'];
    old.charState.lanxiangzi = {
      buildId: version === 1 ? 'guide_1' : 'official',
      customSlots: version === 1 ? {} : { weapon: '辉光裂痕' },
      owned: { weapon: true, top: true }
    };
    store.importJSON(JSON.stringify(old));
    const cs = store.getState().charState.lanxiangzi;
    assert.equal(engine.isEquipGraduated(cs, '辉光裂痕'), true);
    assert.equal(engine.isEquipGraduated(cs, '霜雪万年'), false);
    assert.equal(engine.isEquipGraduated(cs, '归律之诗'), true);
    store.clearCustomSlot('lanxiangzi', 'weapon');
    assert.ok(engine.collectDemand(store.getState()).itemsMap['霜雪万年']);
  }
});

test('浏览器存档一次性升级，重新打开后不重复升级', async () => {
  const storage = { [key]: save([first], 2) };
  const { store } = await boot({ bound: false, storage });
  assert.equal(JSON.parse(primary(storage)).version, 4);
  assert.deepEqual(JSON.parse(primary(storage)).boxChars, [first]);
  assert.equal(store.getSyncStatus().localSaveError, '');
  assert.equal(storage[key], save([first], 2));
  const upgraded = primary(storage);
  const reopened = await boot({ storage, text: upgraded });
  assert.equal(reopened.disk.writes, 0);
  assert.equal(primary(storage), upgraded);
  assert.equal((await reopened.store.listHistory()).length, 1);
});

test('旧版字段错误或转换后不符合当前格式时，导入失败并保留原存档', async () => {
  const { store, disk, storage, tick } = await boot({ text: save([first]) });
  const before = store.exportJSON();
  for (const patch of [
    { version: 2, starMode: 'false' },
    { version: 2, charState: { [first]: { stars: { weapon: { cur: 0, target: 7 } } } } },
    { version: 3, charState: { [first]: { owned: { weapon: 'false' } } } },
    { version: 3, charState: { [first]: { customSlots: { weapon: '归律之诗' } } } },
    { version: 1, compareItems: ['未知装备'] },
    { version: 5 }
  ]) {
    assert.throws(() => store.importJSON(JSON.stringify({ ...JSON.parse(save()), ...patch })));
  }
  await tick();
  assert.equal(store.exportJSON(), before);
  assert.deepEqual(JSON.parse(primary(storage)), JSON.parse(before));
  assert.equal(disk.writes, 0);
});

test('旧版同步记录只沿用文件同步的快照，忽略复制或下载的快照', async () => {
  const metaKey = 'ap_equip_planner_backup_meta_v1';
  const text = save([first]);
  const { db } = await boot({ text });
  const lastSnapshot = db.head.binding.base;
  for (const lastMethod of ['file-sync', 'copy', 'download']) {
    const local = { [key]: save([first, second]), [metaKey]: JSON.stringify({ lastSnapshot, lastMethod }) };
    const { store, disk } = await boot({ text, storage: local });
    assert.equal(disk.writes, lastMethod === 'file-sync' ? 1 : 0);
    assert.equal(store.getSyncStatus().status, lastMethod === 'file-sync' ? 'synced' : 'error');
  }
});
