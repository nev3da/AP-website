// 业务操作同步更新界面，排队提交独立副本。数据库只接收完整、通过校验的存档。
window.AP_SAVE.createSession = function ({ getState, replace, notifySync }) {
  const { database, schema, history, createCoordinator } = window.AP_SAVE;
  const { snapshot } = schema;
  const queue = createCoordinator(refresh);
  let db, head, pending = 0, writeError = '', notice = '';
  let view = snapshot(getState());
  let failed, pendingBackup;
  const clone = (value) => JSON.parse(JSON.stringify(value));

  function adopt(state, keepPage = false) {
    const data = clone(state);
    if (keepPage) {
      for (const key of ['theme', 'activeTab', 'plannerSubTab', 'archiveSubTab']) data[key] = getState()[key];
    }
    view = snapshot(data);
    replace(data);
  }

  // 有实际存档后每页最多尝试一次，权限判断不阻塞数据库或文件同步。
  let persistenceChecked = false;
  async function requestPersistence() {
    if (persistenceChecked || head.pristine || head.readError) return;
    persistenceChecked = true;
    try {
      const storage = navigator.storage;
      if (!storage?.persist || await storage.persisted?.()) return;
      await storage.persist();
    } catch { /* 浏览器拒绝或不支持时继续使用普通存储 */ }
  }

  async function open() {
    try {
      db = await database.open();
      head = db.head;
      void requestPersistence();
    } catch (err) {
      head = database.initial(null).head;
      db = null;
      writeError = '浏览器存档打开失败，改动仅在内存中，请手动导出并检查浏览器存储。' + err.message;
    }
    adopt(head.state);
  }

  function requireDB() {
    if (!db) throw new Error(writeError || '浏览器存储尚未就绪');
    return db;
  }

  async function refresh() {
    if (!db || pending || failed) return;
    const latest = await db.read();
    if (pending || latest.stamp === head.stamp) return;
    const changed = head.revision !== latest.revision;
    head = latest;
    if (changed) adopt(head.state, true);
    session.onRefresh?.();
    notifySync();
  }

  function revision(state, operation) {
    return {
      ...head, state, revision: database.id(), parentRevision: head.revision,
      operation, updatedAt: Date.now(), readError: '', retryRead: false, pristine: false
    };
  }

  async function commit(next, entries = []) {
    head = await requireDB().commit(head, next, entries);
    queue.broadcast(head.stamp);
    void requestPersistence();
  }

  function save(reason, original, review = false, recover = false) {
    const state = clone(getState());
    const before = view;
    view = snapshot(state);
    pending++;
    queue.run(async () => {
      if (!db || (head.readError && !recover && !failed?.recover)) return;
      const base = failed?.base ?? before;
      const entries = failed?.entries || [];
      const operation = reason || failed?.reason;
      const pause = review || failed?.review;
      if (original) entries.push(history.entry('旧版导入原文', original));
      try {
        schema.parseSave(JSON.stringify(state));
        head = await db.read();
        if (head.readError && !recover && !failed?.recover) return;
        const current = snapshot(head.state);
        const incoming = snapshot(state);
        const prefsOnly = !operation && incoming === base;
        if (!head.readError && current !== base && incoming !== current && !prefsOnly) {
          // 冲突快照只属于本次事务，失败重试时用最新的两份进度重新生成。
          await commit({ ...head }, [
            ...entries,
            history.entry('多标签冲突 · 数据库', head.state, head.revision),
            history.entry('多标签冲突 · 本页', state)
          ]);
          notice = '其他标签页也修改了进度，已保留两份历史。当前显示数据库中的版本。';
          if (pending === 1) adopt(head.state, true);
        } else {
          const next = revision(state, operation || '编辑');
          if (prefsOnly) {
            next.pristine = head.pristine;
            next.state = { ...state, ...JSON.parse(current) };
          }
          if (pause && head.binding) next.binding = { ...head.binding, review: pause, conflict: null };
          // 导入和备份标记必须一起提交。多页冲突、失败或旧版升级都不更新备份基准。
          if (review === 'import' && !original && !head.binding) {
            next.backup = { method: 'import', at: Date.now(), snapshot: incoming };
          } else if (pendingBackup) next.backup = pendingBackup;
          const checkpoints = prefsOnly ? [] : history.checkpoint(head, next, operation);
          await commit(next, entries.concat(checkpoints));
          notice = '';
          if (pending === 1 && prefsOnly && current !== incoming) adopt(head.state, true);
          pendingBackup = null;
        }
        failed = null;
        writeError = '';
      } catch (err) {
        failed = { base, entries, reason: operation, review: pause, recover: recover || failed?.recover };
        writeError = '浏览器保存失败，请先手动导出。' + err.message;
      }
    }).finally(() => {
      pending--;
      if (!pending) session.onSave?.();
      notifySync();
    });
  }

  function markBackedUp(method) {
    if (method === 'import') return; // 导入已由 save 在同一事务中记录。
    const backup = { method, at: Date.now(), snapshot: snapshot(getState()) };
    return queue.run(async () => {
      if (!db || head.readError || failed) return;
      try {
        await commit({ ...head, backup });
        pendingBackup = null;
        writeError = '';
      } catch (err) {
        pendingBackup = backup;
        writeError = '备份记录保存失败。' + err.message;
      }
      notifySync();
    });
  }

  window.addEventListener('beforeunload', (event) => {
    if (!head || (!pending && !failed && (!session.error || view === snapshot(head.state)))) return;
    event.preventDefault();
    event.returnValue = true;
  });

  const session = {
    open, queue, commit, revision, adopt, save, getState, notifySync, refresh,
    get head() { return head; },
    get pending() { return pending; },
    get error() { return writeError || head?.readError || ''; },
    get notice() { return notice; },
    get writable() { return Boolean(db && !failed); },
    async verify() {
      if ((await requireDB().read()).stamp !== head.stamp) throw new Error('其他标签页已更新存档，请重新检查。');
    },
    api: {
      markBackedUp, whenIdle: queue.idle,
      listHistory: async () => (await requireDB().list()).reverse(),
      getHistory: async (key) => requireDB().get(key),
      async restoreHistory(key) {
        const item = await requireDB().get(key);
        const parsed = schema.parseSave(item.json);
        replace(parsed.state);
        save('恢复历史前', null, 'restore', true);
        await queue.idle();
        if (session.error || notice) throw new Error(session.error || notice);
      }
    }
  };

  return session;
};
