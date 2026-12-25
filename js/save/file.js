// 所有文件访问集中在此处，文件操作不占用 IndexedDB 事务。
window.AP_SAVE.file = (function () {
  const supported = Boolean(window.isSecureContext && window.showOpenFilePicker && window.showSaveFilePicker);
  const types = [{ description: 'JSON 存档', accept: { 'application/json': ['.json'] } }];

  async function pick(create) {
    if (!supported) throw new Error('当前浏览器不支持文件绑定，请使用 JSON 导入导出。');
    if (create) return window.showSaveFilePicker({ suggestedName: 'ap-gear-archive-save.json', types });
    return (await window.showOpenFilePicker({ multiple: false, types }))[0];
  }

  async function read(handle) {
    const raw = await (await handle.getFile()).text();
    if (!raw.length) return { raw, snapshot: null };
    const parsed = window.AP_SAVE.schema.parseSave(raw);
    return { ...parsed, raw, snapshot: window.AP_SAVE.schema.snapshot(parsed.state) };
  }

  async function write(handle, previous, json, checkCurrent) {
    const stream = await handle.createWritable({ mode: 'exclusive' });
    try {
      await stream.write(json);
      // 交换文件提交之前重新核对原文，尽量缩小网盘更新的竞争窗口。
      if ((await (await handle.getFile()).text()) !== previous) throw new Error('写入期间文件已变化，请重新检查。');
      await checkCurrent();
      await stream.close();
    } catch (err) {
      try { await stream.abort(); } catch { /* 可能已经关闭 */ }
      throw err;
    }
    if ((await (await handle.getFile()).text()) !== json) throw new Error('文件写入后内容不符，已暂停同步。');
  }

  // 只有双方都能追溯到同一基准，才能自动决定谁更新了进度。
  function decide(binding, local, remote, pristine) {
    if (local === remote) return 'ready';
    if (binding.review || binding.conflict) return 'conflict';
    if (binding.base) {
      if (remote === binding.base) return 'written';
      if (local === binding.base) return 'restored';
    }
    return pristine ? 'restored' : 'conflict';
  }

  // 未授权、移动或删除文件时，手动操作和后台同步给出同样的指引。
  function withGuidance(operation) {
    return async (...args) => {
      try {
        return await operation(...args);
      } catch (err) {
        if (err.name === 'NotFoundError') {
          throw new Error('找不到存档文件，可能已改名、移动或删除。请重新选择文件，或导出当前进度。');
        }
        if (err.name === 'SecurityError' || err.name === 'NotAllowedError') {
          throw new Error('无法访问存档文件，请重新点击按钮并允许浏览器访问文件。');
        }
        throw err;
      }
    };
  }

  const permission = withGuidance((handle, request) => request
    ? handle.requestPermission({ mode: 'readwrite' })
    : handle.queryPermission({ mode: 'readwrite' }));

  return {
    supported, decide, permission,
    pick: withGuidance(pick), read: withGuidance(read), write: withGuidance(write)
  };
})();
