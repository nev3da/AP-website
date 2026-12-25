window.AP_SAVE.history = (function () {
  const interval = 5 * 60 * 1000;
  const limit = 50;

  function entry(reason, value, revision, automatic = false) {
    const json = typeof value === 'string' ? value : JSON.stringify(value, null, 2);
    return { reason, json, revision, automatic: automatic ? 1 : 0, at: Date.now() };
  }

  // 自动快照按时间和内容去重。破坏性操作的快照不占普通快照名额。
  function checkpoint(head, next, reason) {
    if (reason) return [entry(reason, head.state, head.revision)];
    const snapshot = window.AP_SAVE.schema.snapshot(next.state);
    if (snapshot === next.lastAutoSnapshot || Date.now() - (next.lastAutoAt || 0) < interval) return [];
    next.lastAutoAt = Date.now();
    next.lastAutoSnapshot = snapshot;
    return [entry('自动保存', next.state, next.revision, true)];
  }

  async function append(store, entries) {
    for (const item of entries) await store.add(item);
    if (!entries.some((item) => item.automatic)) return;
    const keys = await store.index('automatic').getAllKeys(1);
    for (const key of keys.slice(0, Math.max(0, keys.length - limit))) await store.delete(key);
  }

  return { entry, checkpoint, append };
})();
