// 同一页串行执行。跨页由 Web Locks 互斥，数据库事务仍检查写入所依据的版本。
window.AP_SAVE.createCoordinator = function (refresh) {
  const name = 'ap-equip-planner-save-v2';
  let channel, locks;
  try { locks = navigator.locks; } catch { /* 部分环境禁止访问 Web Locks */ }
  try {
    if (typeof BroadcastChannel === 'function') channel = new BroadcastChannel(name);
  } catch { /* 隐私模式下仍可在聚焦时刷新 */ }
  let tail = Promise.resolve();

  function run(job) {
    const next = tail.then(async () => {
      if (!locks) return job();
      let started = false;
      try {
        return await locks.request(name, () => {
          started = true;
          return job();
        });
      } catch (err) {
        if (started) throw err;
        // 无法获得跨页锁时保留数据库事务保护，停用文件同步。
        locks = null;
        return job();
      }
    });
    tail = next.catch(() => {});
    return next;
  }

  const reload = () => run(refresh).catch(() => {});
  if (channel) channel.onmessage = reload;
  window.addEventListener('focus', reload);
  window.addEventListener('pageshow', reload);
  return {
    get hasLocks() { return Boolean(locks); },
    run, idle: () => tail,
    broadcast(stamp) { channel?.postMessage(stamp); }
  };
};
