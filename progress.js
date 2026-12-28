// Звук и список рекордов устройства не синхронизируются.
export function gameStorage(remote, topKey) {
  function store(key) {
    return remote && key !== topKey ? remote : localStorage;
  }
  return {
    getItem: key => store(key).getItem(key),
    setItem: (key, value) => store(key).setItem(key, value),
    removeItem: key => store(key).removeItem(key),
    flush: () => remote?.flush(),
    loadNum(key) {
      try { return Number(store(key).getItem(key)) || 0; }
      catch { return 0; }
    },
    saveNum(key, value) {
      try { store(key).setItem(key, String(value)); }
      catch { /* Хранилище недоступно. */ }
    },
  };
}

// Один снимок на игрока. Настройки звука остаются на устройстве.
const SLOT = 'fermaV1';
const PREFIX = 'ferma-merge-';
const LIMIT_MS = 5000;

export async function bounded(promise, limit = LIMIT_MS) {
  let timer;
  try {
    return await Promise.race([promise, new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('Платформа не ответила')), limit);
    })]);
  } finally { clearTimeout(timer); }
}

export async function openProgress(player) {
  const id = player?.getUniqueID();
  if (!id) return null;
  const key = PREFIX + 'cache:' + id;
  let cache;
  try { cache = JSON.parse(localStorage.getItem(key)); } catch {}
  let snapshot = cache?.snapshot || { version: 1, data: {} };
  let base = cache?.base || '';
  let online = false;
  let dirty = false;
  let pending = false;
  let timer;
  let nextSend = 0;
  function persist() {
    try { localStorage.setItem(key, JSON.stringify({ snapshot, base })); } catch {}
  }
  try {
    const result = await bounded(player.getData([SLOT]));
    const remote = result[SLOT];
    if (remote != null) {
      if (remote.version !== 1 || typeof remote.rev !== 'string' || !remote.data ||
          !Object.entries(remote.data).every(([k, v]) => k.startsWith(PREFIX) && typeof v === 'string')) {
        throw new Error('Неизвестный формат');
      }
      // Другой компьютер уже сохранил партию. Сохраняем конфликтующую копию отдельно.
      if (remote.rev !== base) {
        if (snapshot.rev && snapshot.rev !== base && snapshot.rev !== remote.rev) {
          localStorage.setItem(key + ':previous', JSON.stringify(snapshot));
        }
        snapshot = remote;
        base = remote.rev;
        persist();
      }
    }
    online = true;
    dirty = !!snapshot.rev && snapshot.rev !== remote?.rev;
  } catch {
    // Без первоначального чтения не затираем неизвестный облачный прогресс.
    console.warn('Сохранения доступны только на устройстве до следующего запуска.');
  }

  function schedule() {
    if (!online || !dirty || pending || timer) return;
    timer = setTimeout(flush, Math.max(1200, nextSend - Date.now()));
  }
  async function flush() {
    clearTimeout(timer);
    timer = null;
    if (!online || !dirty || pending) return;
    if (Date.now() < nextSend) return schedule();
    pending = true;
    nextSend = Date.now() + 5000;
    const sent = snapshot;
    try {
      await player.setData({ [SLOT]: sent }, true);
      base = sent.rev;
      dirty = snapshot !== sent;
      persist();
    } catch {
      nextSend = Date.now() + 30000;
    } finally {
      pending = false;
      schedule();
    }
  }
  function update(k, value) {
    if ((snapshot.data[k] ?? null) === value) return;
    const data = { ...snapshot.data };
    if (value === null) delete data[k];
    else data[k] = String(value);
    snapshot = { version: 1, rev: Date.now() + '-' + Math.random().toString(36).slice(2), data };
    dirty = true;
    persist();
    schedule();
  }
  schedule();
  return {
    getItem: k => snapshot.data[k] ?? null,
    setItem: update,
    removeItem: k => update(k, null),
    flush,
  };
}
