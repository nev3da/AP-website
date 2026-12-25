// 沿用旧库，在同一次事务中迁移句柄。旧 localStorage 仅首次读取，保留原文。
window.AP_SAVE.database = (function () {
  const { schema, history } = window.AP_SAVE;
  const id = () => crypto.randomUUID?.() || crypto.getRandomValues(new Uint32Array(4)).join('-');
  const stores = ['records', 'history', 'handles'];

  function initial(handle) {
    let raw, state = schema.createDefaultState(), meta = {}, readError = '';
    const entries = [];
    try {
      raw = localStorage.getItem('ap_equip_planner_v1');
      if (raw != null) {
        const parsed = schema.parseSave(raw);
        state = parsed.state;
        entries.push(history.entry(parsed.migrated ? '旧版浏览器存档升级前' : '首次迁移浏览器存档', raw));
      }
    } catch {
      readError = raw == null ? '无法访问旧浏览器存档，请检查存储权限后重试。' : '浏览器存档无法读取，已保留原文。请导入有效存档、重新读取文件或恢复默认。';
      if (raw != null) entries.push(history.entry('无法读取的浏览器原文', raw));
    }
    try {
      const old = JSON.parse(localStorage.getItem('ap_equip_planner_backup_meta_v1'));
      if (old && typeof old === 'object') {
        window.AP_SAVE_MIGRATION?.migrateBackupMeta(old);
        meta = old;
      }
    } catch { /* 无可用基准时由同步模块处理 */ }
    const head = {
      revision: id(), parentRevision: null, operation: '初始化', updatedAt: Date.now(),
      state, readError, retryRead: Boolean(readError && raw == null),
      // 仅剩同步记录时，不能把缺失的浏览器数据当成一次主动清空。
      pristine: !readError && (raw == null || (!meta.fileSnapshot &&
        schema.snapshot(state) === schema.snapshot(schema.createDefaultState()))),
      binding: handle ? { id: id(), handle, base: raw == null ? '' : schema.normalizeSnapshot(meta.fileSnapshot),
        at: meta.lastMethod === 'file-sync' ? meta.lastBackupAt : undefined } : null,
      backup: { snapshot: schema.normalizeSnapshot(meta.lastSnapshot), method: meta.lastMethod, at: meta.lastBackupAt }
    };
    return { head, entries };
  }

  // 数据库可打开但当前记录无法解析时，历史仍可读取。磁盘上的原记录保持不变，
  // 直至用户明确恢复，届时原文和恢复结果在同一事务中写入。
  function readable(record) {
    try {
      const { state } = schema.parseSave(JSON.stringify(record.state));
      return { ...record, state };
    } catch {
      return {
        ...record, state: schema.createDefaultState(), pristine: false,
        readError: '浏览器主存档无法读取，已暂停保存。请恢复历史版本或导入有效存档。'
      };
    }
  }

  async function open() {
    let db;
    const opening = window.idb.openDB('ap_equip_planner_fs_v1', 2, {
      upgrade(conn) {
        if (!conn.objectStoreNames.contains('handles')) conn.createObjectStore('handles');
        conn.createObjectStore('records');
        const store = conn.createObjectStore('history', { keyPath: 'id', autoIncrement: true });
        store.createIndex('automatic', 'automatic');
      },
      blocking() { db?.close(); },
      blocked() { window.AP_SAVE.onBlocked?.(); }
    });
    db = await opening;
    async function transaction(fn) {
      const tx = db.transaction(stores, 'readwrite');
      try {
        const records = tx.objectStore('records');
        const old = await records.get('head');
        const update = await fn(old, tx.objectStore('handles'));
        if (update) {
          await history.append(tx.objectStore('history'), update.entries || []);
          if (update.head) {
            update.head.stamp = id();
            await records.put(update.head, 'head');
          }
        }
        await tx.done;
        return update?.head || old;
      } catch (err) {
        try { tx.abort(); } catch { /* 已中止 */ }
        await tx.done.catch(() => {});
        throw err;
      }
    }

    const head = await transaction(async (old, handles) => {
      if (old?.retryRead) return initial(old.binding?.handle);
      if (old) return;
      const handle = await handles.get('saveFile');
      const result = initial(handle);
      if (handle) await handles.delete('saveFile');
      return result;
    });
    return {
      head: readable(head),
      read: async () => readable(await db.get('records', 'head')),
      list: () => db.getAll('history'),
      get: (key) => db.get('history', key),
      async commit(previous, next, entries = []) {
        const saved = await transaction((current) => {
          if (current.stamp !== previous.stamp) throw new Error('其他标签页已更新存档，请刷新后重试。');
          if (previous.readError && !current.readError) {
            if (next.readError) {
              // 仅解除绑定时保留未能解析的主记录。
              return { head: { ...current, binding: next.binding }, entries };
            }
            const raw = history.entry('无法读取的浏览器原文', current.state, current.revision);
            return { head: next, entries: [raw, ...entries] };
          }
          return { head: next, entries };
        });
        return previous.readError ? readable(saved) : saved;
      }
    };
  }

  return { id, open, initial };
})();
