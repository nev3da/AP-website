const test = require('node:test');
const assert = require('node:assert/strict');
const { boot, primary, save, key, first, second } = require('./store-fixture');
const box = (text) => JSON.parse(text).boxChars;
const metaKey = 'ap_equip_planner_backup_meta_v1';

test('历史快照限频、去重、只淘汰超过 50 份的自动记录', async () => {
  const { store, db, advance } = await boot({ bound: false });
  store.setField('theme', 'dark');
  store.toggleBoxChar(first);
  store.toggleBoxChar(second);
  await store.whenIdle();
  assert.equal(db.entries.length, 1);
  assert.deepEqual(box(db.entries[0].json), [first]);
  assert.equal(db.head.parentRevision, db.entries[0].revision);
  store.resetAll();
  await store.whenIdle();
  const protectedId = db.entries.at(-1).id;
  for (let i = 0; i < 55; i++) {
    advance(300000);
    store.toggleBoxChar(second);
    await store.whenIdle();
  }
  const list = await store.listHistory();
  assert.equal(list.filter(e => e.automatic).length, 50);
  assert.equal(list.length, 51);
  await store.restoreHistory(protectedId);
  assert.deepEqual(box(store.exportJSON()), [first, second]);
  assert.deepEqual(box((await store.listHistory())[0].json), [second]);
});

test('恢复和导入不会静默覆盖绑定文件，确认后可恢复文件同步', async () => {
  const { store, disk, tick, storage } = await boot({ text: save([first]) });
  store.importJSON(save([second]));
  await tick();
  assert.equal(disk.writes, 0);
  assert.deepEqual(box(primary(storage)), [second]);
  const before = (await store.listHistory()).find(e => e.reason === '导入前');
  assert.deepEqual(box(before.json), [first]);
  const reopened = await boot({ storage, text: disk.text });
  assert.equal(reopened.store.getSyncStatus().status, 'review');
  assert.equal(reopened.store.getSyncStatus().review, 'import');
  assert.ok(!reopened.store.getSyncStatus().conflict);
  assert.equal(reopened.disk.writes, 0);
  await reopened.store.updateReviewedFile();
  assert.deepEqual(box(reopened.disk.text), [second]);
  await reopened.store.restoreHistory(before.id);
  await reopened.tick();
  assert.deepEqual(box(primary(storage)), [first]);
  assert.deepEqual(box(reopened.disk.text), [second]);
  assert.equal(reopened.store.getSyncStatus().review, 'restore');
  await reopened.store.updateReviewedFile();
  assert.deepEqual(box(reopened.disk.text), [first]);
  assert.equal(reopened.store.getSyncStatus().status, 'synced');
});

test('只改文件时自动读取，只改浏览器时向文件补写，主动清空能正常传播', async () => {
  const { store, disk, storage, tick } = await boot({ text: save([first]) });
  disk.text = save([second]);
  await store.syncNowToBoundFile();
  assert.equal(disk.writes, 0);
  assert.deepEqual(box(primary(storage)), [second]);
  assert.deepEqual(box((await store.listHistory())[0].json), [first]);
  store.toggleBoxChar(first);
  await tick();
  assert.deepEqual(box(disk.text), [second, first]);
  store.resetAll();
  await store.whenIdle();
  const reopened = await boot({ storage, text: disk.text });
  assert.deepEqual(box(reopened.disk.text), []);
  assert.equal(reopened.disk.writes, 1);
  assert.deepEqual(box((await reopened.store.listHistory())[0].json), [second, first]);
});

test('只剩旧同步记录时读取文件，不能误判为用户清空', async () => {
  const text = save([first]);
  const storage = { [metaKey]: JSON.stringify({ fileSnapshot: text }) };
  const { disk, store } = await boot({ text, storage });
  assert.deepEqual(box(store.exportJSON()), [first]);
  assert.equal(disk.writes, 0);
});

test('首次保存实际进度后后台申请一次持久存储，拒绝后仍可保存和同步', async () => {
  let requests = 0;
  const storageManager = {
    persisted: async () => false,
    persist: async () => { requests++; return false; }
  };
  const { store, tick, disk, storage } = await boot({ storageManager });
  store.setField('theme', 'dark');
  await tick();
  assert.equal(requests, 0);
  store.toggleBoxChar(first);
  await tick();
  assert.equal(requests, 1);
  store.toggleBoxChar(second);
  await tick();
  assert.equal(requests, 1);
  assert.deepEqual(box(primary(storage)), [first, second]);
  assert.deepEqual(box(disk.text), [first, second]);
  assert.equal(store.getSyncStatus().localSaveError, '');
});

test('已有持久存储授权时跳过申请，权限查询异常也不影响已有存档', async () => {
  for (const persisted of [async () => true, async () => { throw new Error('SecurityError'); }]) {
    let checks = 0, requests = 0;
    const storageManager = {
      persisted: () => { checks++; return persisted(); },
      persist: async () => { requests++; }
    };
    const storage = { [key]: save([first]) };
    const { store } = await boot({ storage, bound: false, storageManager });
    assert.equal(checks, 1);
    assert.equal(requests, 0);
    assert.deepEqual(box(store.exportJSON()), [first]);
    assert.equal(store.getSyncStatus().localSaveError, '');
  }
});

test('持久存储申请抛错或一直未返回时，加载和导入均不等待授权', { timeout: 2000 }, async () => {
  for (const request of [async () => { throw new Error('NotAllowedError'); }, () => new Promise(() => {})]) {
    let requests = 0;
    const storageManager = { persist: () => { requests++; return request(); } };
    const storage = { [key]: save([first]) };
    const { store } = await boot({ bound: false, storage, storageManager });
    assert.equal(requests, 1);
    store.importJSON(save([second]));
    await store.whenIdle();
    assert.deepEqual(box(primary(storage)), [second]);
    assert.equal(requests, 1);
    assert.equal(store.getSyncStatus().localSaveError, '');
  }
});

test('冲突时双方均有原始副本，文件再改变则拒绝过期的覆盖决定', async () => {
  const { store, disk, tick } = await boot();
  store.toggleBoxChar(first);
  disk.text = save([second]);
  await tick();
  assert.equal(disk.writes, 0);
  assert.ok(store.getSyncStatus().conflict);
  const entries = await store.listHistory();
  assert.equal(entries[0].json, disk.text);
  assert.deepEqual(box(entries[1].json), [first]);
  disk.text = save([first, second]);
  await assert.rejects(store.keepBrowserVersion(), /变化/);
  assert.equal(disk.writes, 0);
  await assert.rejects(store.syncNowToBoundFile(), /不一致/);
  await store.keepBrowserVersion();
  assert.deepEqual(box(disk.text), [first]);
  assert.equal(store.getSyncStatus().dirty, false);
  assert.equal(store.getSyncStatus().conflict, undefined);
});

test('写入期间外部文件变化时中止交换，基准保持上次成功值', async () => {
  const { store, disk, db, tick } = await boot();
  const base = db.head.binding.base;
  disk.beforeCommit = () => { disk.text = save([second]); };
  store.toggleBoxChar(first);
  await tick();
  assert.equal(disk.aborted, true);
  assert.equal(disk.writes, 0);
  assert.deepEqual(box(disk.text), [second]);
  assert.equal(db.head.binding.base, base);
  assert.equal(store.getSyncStatus().dirty, true);
});

test('无效原文、空文件、未来版本均不能被手动同步覆盖', async () => {
  for (const text of ['', '{', save([first], 5)]) {
    const { store, disk } = await boot({ text });
    await assert.rejects(store.syncNowToBoundFile());
    assert.equal(disk.writes, 0);
    assert.equal(disk.text, text);
  }
  const { store, disk } = await boot({ storage: { [key]: '{' }, text: save([first]) });
  await assert.rejects(store.syncNowToBoundFile(), /读取异常/);
  assert.equal((await store.listHistory())[0].json, '{');
  assert.equal(disk.writes, 0);
});

test('新建绑定只直接写空文件，选择非空文件时先比较，解绑后不再写入', async () => {
  const { store, disk, tick } = await boot({ bound: false, text: '' });
  store.toggleBoxChar(first);
  await store.bindNewLocalFile();
  assert.deepEqual(box(disk.text), [first]);
  await store.unbindLocalFile();
  store.toggleBoxChar(second);
  await tick();
  assert.equal(disk.writes, 1);
  await assert.rejects(store.bindNewLocalFile(), /不一致/);
  assert.equal(disk.writes, 1);
  await store.loadFromBoundFile();
  assert.deepEqual(box(store.exportJSON()), [first]);
});

test('数据库提交失败时进度和历史同时回滚，文件不动，后续提交可重试', async () => {
  const { store, disk, db, tick, storage } = await boot({ text: save([first]) });
  const count = db.entries.length;
  db.blocked = true;
  store.resetAll();
  await tick();
  assert.equal(db.entries.length, count);
  assert.deepEqual(box(primary(storage)), [first]);
  assert.equal(disk.writes, 0);
  await assert.rejects(store.syncNowToBoundFile(), /保存失败/);
  db.blocked = false;
  store.toggleBoxChar(second);
  await tick();
  assert.deepEqual(box(primary(storage)), [second]);
  assert.deepEqual(box(db.entries.at(-1).json), [first]);
  assert.deepEqual(box(disk.text), [second]);
});

test('两个页面并发修改时保留两个版本，旧页面切换主题不会覆盖新进度', async () => {
  const storage = {};
  const a = await boot({ bound: false, storage });
  const b = await boot({ bound: false, storage });
  a.store.toggleBoxChar(first);
  b.store.toggleBoxChar(second);
  await Promise.all([a.store.whenIdle(), b.store.whenIdle()]);
  assert.deepEqual(box(primary(storage)), [first]);
  assert.match(b.store.getSyncStatus().notice, /其他标签页/);
  const list = await b.store.listHistory();
  assert.deepEqual(box(list[0].json), [second]);
  assert.deepEqual(box(list[1].json), [first]);
  a.store.toggleBoxChar(second);
  await a.store.whenIdle();
  b.store.setField('theme', 'dark');
  await b.store.whenIdle();
  assert.deepEqual(box(primary(storage)), [first, second]);
  assert.deepEqual(box(b.store.exportJSON()), [first, second]);
  assert.equal(b.store.getSyncStatus().notice, '');
});

test('主记录损坏时仍可查阅历史，明确恢复前不覆盖损坏原文', async () => {
  const { store, storage, db } = await boot({ bound: false });
  store.toggleBoxChar(first);
  await store.whenIdle();
  const invalid = { version: 4, boxChars: ['未知角色'] };
  db.head = { ...db.head, state: invalid };
  const reopened = await boot({ storage, bound: false });
  const next = reopened.store;
  assert.match(next.getSyncStatus().localSaveError, /主存档无法读取/);
  next.toggleBoxChar(second);
  await next.whenIdle();
  assert.deepEqual(db.head.state, invalid);
  const [valid] = await next.listHistory();
  await next.restoreHistory(valid.id);
  assert.equal(next.getSyncStatus().localSaveError, '');
  assert.deepEqual(box(primary(storage)), [first]);
  const raw = (await next.listHistory()).find(e => e.reason === '无法读取的浏览器原文');
  assert.deepEqual(JSON.parse(raw.json), invalid);
});

test('两端独立改成相同进度时只更新同步基准，不重写文件', async () => {
  const { store, disk, db } = await boot();
  store.toggleBoxChar(first);
  disk.text = save([first]);
  await store.syncNowToBoundFile();
  assert.deepEqual(box(db.head.binding.base), [first]);
  assert.equal(store.getSyncStatus().dirty, false);
  assert.equal(disk.writes, 0);
});

test('绑定、使用文件和保留浏览器都先请求权限，取消确认不修改存档', async () => {
  const { store, handle, disk } = await boot({ text: save([first]), bound: false });
  const events = [];
  handle.requestPermission = async () => { events.push('授权'); return 'granted'; };
  const cancel = (name) => { events.push(name); return false; };
  await store.bindExistingLocalFile(cancel);
  assert.equal(store.getSyncStatus().bound, false);
  assert.deepEqual(box(store.exportJSON()), []);
  await store.bindExistingLocalFile(() => true);
  store.toggleBoxChar(second);
  disk.text = save([second]);
  await assert.rejects(store.syncNowToBoundFile(), /不一致/);
  events.length = 0;
  await store.loadFromBoundFile(cancel);
  await store.keepBrowserVersion(cancel);
  assert.deepEqual(events, ['授权', 'save.json', '授权', 'save.json']);
  assert.deepEqual(box(store.exportJSON()), [first, second]);
  assert.equal(disk.writes, 0);
  assert.ok(store.getSyncStatus().conflict);
});

test('多页导入冲突保留双方快照，不能错误更新备份记录', async () => {
  const storage = {};
  const a = await boot({ storage, bound: false });
  const b = await boot({ storage, bound: false });
  a.store.importJSON(save([first]));
  await a.store.whenIdle();
  const backup = a.db.head.backup;
  assert.equal(backup.method, 'import');
  assert.deepEqual(box(backup.snapshot), [first]);
  b.store.importJSON(save([second]));
  await b.store.whenIdle();
  assert.match(b.store.getSyncStatus().notice, /其他标签页/);
  assert.deepEqual(b.db.head.backup, backup);
  assert.equal(b.store.getSyncStatus().dirty, false);
  assert.deepEqual(box((await b.store.listHistory())[0].json), [second]);
});

test('冲突事务连续失败后重试只保留一对冲突快照', async () => {
  const storage = {};
  const a = await boot({ storage, bound: false });
  const { db, store } = await boot({ storage, bound: false });
  a.store.toggleBoxChar(first);
  await a.store.whenIdle();
  db.blocked = true;
  store.toggleBoxChar(second);
  await store.whenIdle();
  store.setField('theme', 'dark');
  await store.whenIdle();
  assert.match(store.getSyncStatus().localSaveError, /保存失败/);
  db.blocked = false;
  store.setField('activeTab', 'compare');
  await store.whenIdle();
  const conflicts = (await store.listHistory()).filter(e => e.reason.startsWith('多标签冲突'));
  assert.equal(conflicts.length, 2);
  assert.deepEqual(box(conflicts[0].json), [second]);
  assert.equal(JSON.parse(conflicts[0].json).activeTab, 'compare');
  assert.deepEqual(box(conflicts[1].json), [first]);
});

test('存档损坏时清空进度被拦截，导入有效存档后恢复可用', async () => {
  const { store } = await boot({ bound: false, storage: { [key]: '{' } });
  store.toggleSelectedChar(first);
  store.markSlotGraduated(first, 'weapon');
  await store.whenIdle();
  const before = store.exportJSON();
  assert.equal(store.getSyncStatus().canResetProgress, false);
  assert.equal(store.resetProgressOnly(), false);
  assert.equal(store.exportJSON(), before);
  store.importJSON(before);
  await store.whenIdle();
  assert.equal(store.getSyncStatus().canResetProgress, true);
  assert.equal(store.resetProgressOnly(), true);
  await store.whenIdle();
  assert.equal(store.getState().selectedChars.length, 0);
});

test('绑定文件丢失时手动和后台操作都有中文指引，保留浏览器进度', async () => {
  const { store, handle, disk, tick, storage } = await boot();
  const missing = async () => { throw Object.assign(new Error('File not found'), { name: 'NotFoundError' }); };
  handle.getFile = missing;
  store.toggleBoxChar(first);
  await tick();
  assert.match(store.getSyncStatus().lastError, /找不到存档文件.*重新选择文件/);
  await assert.rejects(store.loadFromBoundFile(), /找不到存档文件/);
  handle.requestPermission = missing;
  await assert.rejects(store.syncNowToBoundFile(), /找不到存档文件/);
  assert.deepEqual(box(primary(storage)), [first]);
  assert.equal(disk.writes, 0);
});

test('导入后绑定文件在其他设备上改动，更新前仍须保留双方并确认', async () => {
  const { store, disk, tick } = await boot({ text: save([first]) });
  store.importJSON(save([second]));
  await tick();
  assert.equal(store.getSyncStatus().lastError, '');
  assert.equal(store.getSyncStatus().status, 'review');
  disk.text = save([first, second]);
  await assert.rejects(store.updateReviewedFile(), /不一致/);
  assert.ok(store.getSyncStatus().conflict);
  assert.equal(disk.writes, 0);
  const list = await store.listHistory();
  assert.equal(list[0].json, disk.text);
  assert.deepEqual(box(list[1].json), [second]);
  await store.keepBrowserVersion(() => true);
  assert.deepEqual(box(disk.text), [second]);
});

test('等待更新文件授权时再次修改进度，旧决定不能覆盖文件', async () => {
  const { store, disk, handle } = await boot();
  store.importJSON(save([second]));
  await store.whenIdle();
  handle.requestPermission = async () => {
    store.toggleBoxChar(first);
    await store.whenIdle();
    return 'granted';
  };
  await assert.rejects(store.updateReviewedFile(), /已变化/);
  assert.equal(disk.writes, 0);
  assert.equal(store.getSyncStatus().status, 'review');
});
