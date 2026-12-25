// 文件是可选副本。浏览器提交、文件读写、确认同步基准按此顺序执行。
window.AP_SAVE.createSync = function (session) {
  const { schema, database, file, history } = window.AP_SAVE;
  const { queue, notifySync, getState } = session;
  const { snapshot } = schema;
  let timer, busy = false, permission = 'prompt', error = '', permissionId;

  function getSyncStatus() {
    const { binding, backup = {}, revision } = session.head || {};
    const current = snapshot(getState());
    const base = binding ? binding.base : backup.snapshot;
    const dirty = base ? current !== base : schema.hasUserData(getState());
    const conflict = binding?.conflict;
    const review = binding?.review && !conflict;
    const lastError = error || (conflict ? '两份进度不一致，已保留双方历史。请选择要使用的版本。' : '');
    let status = 'unbound';
    if (binding) {
      if (busy) status = 'syncing';
      else if (review && !session.error) status = 'review';
      else if (lastError || session.error) status = 'error';
      else if (permissionId !== binding.id || permission !== 'granted') status = 'need-permission';
      else status = 'synced';
    }
    return {
      supported: file.supported && queue.hasLocks, bound: Boolean(binding), fileName: binding?.handle.name,
      permission, status, lastError, dirty, hasData: schema.hasUserData(getState()),
      localSaveError: session.error, notice: session.notice, revision, conflict,
      review: review ? binding.review : null, canResetProgress: session.writable && !session.head?.readError,
      lastMethod: binding ? 'file-sync' : backup.method, lastBackupAt: binding ? binding.at : backup.at
    };
  }

  function schedule() {
    clearTimeout(timer);
    const info = getSyncStatus();
    if (info.status !== 'synced' || !info.dirty || session.pending) return;
    timer = setTimeout(() => sync().catch(() => {}), 350);
  }

  session.onSave = () => {
    if (session.head.binding?.review) error = '';
    schedule();
  };
  session.onRefresh = () => {
    if (!session.head.binding?.conflict && !session.head.binding?.review) error = '';
    if (permissionId !== session.head.binding?.id) {
      error = '';
      permission = 'prompt';
    }
    schedule();
  };

  async function reconcile(mode, handle, expected, grant, decision) {
    const head = session.head;
    if (!session.writable) throw new Error(session.error);
    if (head.readError && !['open', 'load'].includes(mode)) throw new Error('浏览器存档读取异常，请先导入或重新读取文件。');
    if (!file.supported || !queue.hasLocks) throw new Error('当前浏览器不支持安全同步，请手动导出 JSON。');
    const picking = mode === 'new' || mode === 'open';
    if (head.binding?.id !== expected) throw new Error('文件绑定已改变，请重新检查。');
    const binding = picking ? { id: database.id(), handle, base: '' } : head.binding;
    if (!binding) throw new Error('尚未绑定本地文件。');
    await session.verify();
    if (decision && decision !== head.stamp) throw new Error('确认期间存档发生变化，请重新检查。');
    if (binding.review && !binding.conflict && ['startup', 'check'].includes(mode)) {
      if (mode === 'startup') return { action: 'waiting' };
      throw new Error('当前进度尚未写入文件，请选择「更新本地文件」或「暂不同步」。');
    }
    const perm = grant || await file.permission(handle, false);
    if (perm !== 'granted' && !['load', 'open'].includes(mode)) {
      permission = perm;
      if (mode === 'startup') return { action: 'waiting' };
      throw new Error('请先授权访问本地文件。');
    }
    const disk = await file.read(handle);
    if (!disk.snapshot && mode !== 'new') throw new Error('文件为空，已暂停同步，请检查文件或重新绑定。');
    const local = snapshot(head.state);
    let action = file.decide(binding, local, disk.snapshot, head.pristine && !picking);
    if (mode === 'new' && !disk.snapshot) action = 'written';
    if (mode === 'open' || mode === 'load') action = 'restored';
    if (mode === 'review') {
      if (!binding.review || binding.conflict || session.pending) throw new Error('进度已变化，请重新确认。');
      // 只授权更新未被外部修改的文件。基准缺失或文件已变化仍走冲突保护。
      if (disk.snapshot !== local && disk.snapshot === binding.base) action = 'written';
    }
    if (mode === 'local') {
      const seen = binding.conflict;
      if (!seen || seen.local !== local || seen.remote !== disk.snapshot) {
        throw new Error('确认期间存档发生变化，请先重新检查同步。');
      }
      action = 'written';
    }

    const entries = [];
    if (action === 'conflict') {
      if (binding.conflict?.local !== local || binding.conflict?.remote !== disk.snapshot) {
        entries.push(history.entry('同步冲突 · 浏览器', head.state, head.revision),
          history.entry('同步冲突 · 文件', disk.raw));
        await session.commit({ ...head, binding: { ...binding, review: false, conflict: { local, remote: disk.snapshot } } }, entries);
      }
      throw new Error('两份进度不一致，已暂停同步。请在存档管理中选择要使用的版本。');
    }

    const restoring = action === 'restored';
    if (restoring && session.pending) throw new Error('读取期间进度有变化，请重新检查。');
    if (restoring && !head.pristine) entries.push(history.entry('读取文件前', head.state, head.revision));
    if (disk.migrated) entries.push(history.entry('旧版文件升级前', disk.raw));
    else if (mode === 'review' && action === 'written') entries.push(history.entry('更新绑定文件前', disk.raw));
    const next = restoring ? session.revision(disk.state, '读取文件') : { ...head };
    const base = restoring ? disk.snapshot : local;
    const write = action === 'written' || disk.migrated;
    const linked = { id: binding.id, handle, base, at: Date.now() };
    const backup = { method: 'file-sync', at: linked.at, snapshot: base };
    if (restoring || entries.length) {
      // 先保留原文和可恢复的浏览器版本，再尝试升级文件。
      if (restoring) Object.assign(next, { binding: linked, backup });
      await session.commit(next, entries);
      if (restoring && !session.pending) session.adopt(next.state);
    }
    permission = perm;
    permissionId = binding.id;
    if (write && perm === 'granted') {
      await file.write(handle, disk.raw, JSON.stringify(next.state, null, 2), session.verify);
    }
    if (!restoring && (write || picking || !binding.at || binding.base !== base || binding.review || binding.conflict)) {
      await session.commit({ ...session.head, binding: linked, backup });
    }
    return { action, migrated: Boolean(disk.migrated && perm === 'granted') };
  }

  async function sync(mode = 'check', picked, grant, expected = session.head.binding?.id, decision) {
    clearTimeout(timer);
    const result = await queue.run(async () => {
      busy = true;
      error = '';
      notifySync();
      try {
        return await reconcile(mode, picked || session.head.binding?.handle, expected, grant, decision);
      } catch (err) {
        // 浏览器写入错误由主存档管理，恢复后不应留下过期的文件错误。
        error = session.error ? '' : err.message;
        throw err;
      } finally {
        busy = false;
        notifySync();
      }
    });
    // close 等待期间仍可编辑，先让后续浏览器提交出队，再检查一次文件。
    await queue.idle();
    const info = getSyncStatus();
    if (info.status === 'synced' && info.dirty && !session.pending &&
        snapshot(session.head.state) !== session.head.binding.base) return sync();
    return { ...result, status: info };
  }

  async function bind(create, confirmOpen) {
    if (!session.writable || (create && session.head.readError)) throw new Error(session.error);
    const expected = session.head.binding?.id;
    const handle = await file.pick(create);
    // 先在点击手势有效时打开选择器并请求权限，再让用户确认是否替换进度。
    const grant = await file.permission(handle, true);
    if (confirmOpen && !confirmOpen(handle.name)) return null;
    const res = await sync(create ? 'new' : 'open', handle, grant, expected);
    return create ? res.status : { ...res, loadedFromFile: true };
  }

  async function authorize(mode, confirmAction) {
    const binding = session.head.binding;
    if (!binding) throw new Error('尚未绑定本地文件。');
    const decision = mode === 'review' || mode === 'local' || mode === 'load' ? session.head.stamp : null;
    const grant = await file.permission(binding.handle, true);
    if (decision && decision !== session.head.stamp) throw new Error('进度已变化，请重新确认。');
    if (confirmAction && !confirmAction(binding.handle.name)) return null;
    return sync(mode, null, grant, binding.id, decision);
  }

  const ready = queue.run(session.open).then(async () => {
    if (session.head.binding && session.writable) await sync('startup').catch(() => {});
    notifySync();
  });

  return {
    ...session.api, ready, getSyncStatus,
    bindNewLocalFile: () => bind(true),
    bindExistingLocalFile: (confirmOpen) => bind(false, confirmOpen),
    reauthorizeLocalFile: () => authorize('check'),
    async loadFromBoundFile(confirmAction) {
      const res = await authorize('load', confirmAction);
      if (!res) return null;
      return { ...res.status, migrated: res.migrated };
    },
    async syncNowToBoundFile() { return (await authorize('check')).status; },
    async keepBrowserVersion(confirmAction) { return (await authorize('local', confirmAction))?.status; },
    async updateReviewedFile() { return (await authorize('review')).status; },
    async unbindLocalFile() {
      clearTimeout(timer);
      await queue.run(async () => {
        await session.commit({ ...session.head, binding: null });
        error = '';
        permission = 'prompt';
        permissionId = null;
        notifySync();
      });
    }
  };
};
