import { bounded } from './progress.js';

async function connect() {
  if (!window.PkbSDK) {
    await new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://games.pikabu.ru/sdk/sdk.js';
      script.onload = resolve;
      script.onerror = reject;
      document.head.append(script);
    });
  }
  return window.PkbSDK.init();
}

function retry(message) {
  const box = document.createElement('dialog');
  box.style.cssText = 'max-width:75vw;border:none;border-radius:18px;font:18px/1.5 system-ui;color:#503315;background:#fff7dc';
  box.textContent = message;
  const button = document.createElement('button');
  button.textContent = 'Перезагрузить';
  button.style.cssText = 'display:block;margin:16px auto 0;padding:10px;font:inherit';
  button.onclick = () => location.reload();
  box.append(button);
  box.oncancel = event => event.preventDefault();
  document.body.append(box);
  box.showModal();
  return box;
}

export async function startPlatform(create) {
  // При прямом открытии Pages нет родительского окна площадки.
  if (window.self === window.top) return create({});
  let sdk;
  try {
    sdk = await bounded(connect(), 15000);
    if (!sdk.storage) throw new Error();
  } catch {
    retry('Не удалось загрузить сохранения Пикабу. Проверь подключение и попробуй ещё раз.');
    return null;
  }

  let conflict;
  let disposed = false;
  function failed(reason) {
    if (disposed || conflict) return;
    if (reason !== 'REVISION_CONFLICT') {
      console.warn('Пикабу: прогресс пока не сохранён', reason);
      return;
    }
    conflict = retry('На другом устройстве появился новый прогресс. Перезагрузи игру, чтобы продолжить.');
    game.setPlatformPaused(true);
  }
  const game = create({
    storage: {
      getItem: key => sdk.storage.get(key) ?? null,
      setItem(key, value) { if (!conflict) sdk.storage.set(key, String(value)); },
      removeItem(key) { if (!conflict) sdk.storage.remove(key); },
      async flush() {
        if (conflict) return;
        try {
          const result = await sdk.storage.flush();
          if (!result.success) failed(result.reason);
        } catch { failed('flush'); }
      },
    },
    async showRewardedAd() {
      const ad = sdk.ads.rewarded;
      if (!ad.isSupported || !await bounded(ad.canShow())) throw new Error('Нет рекламы');
      const result = await ad.show();
      if (!result.rendered) throw new Error('Реклама не показана');
      return result.reward === true;
    },
    onDestroy() {
      disposed = true;
      sdk.off('storageSaveError', failed);
      conflict?.remove();
    },
  });
  sdk.on('storageSaveError', failed);
  await game.ready;
  if (!disposed) await sdk.gameStarted();
  return game;
}
