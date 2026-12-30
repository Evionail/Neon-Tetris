let registration = null;

export function registerUpdater(onUpdateAvailable) {
  if (!('serviceWorker' in navigator)) return () => {};

  const hadController = Boolean(navigator.serviceWorker.controller);
  const onControllerChange = () => {
    if (hadController) onUpdateAvailable?.(true);
  };
  navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);

  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
    .then(reg => {
      registration = reg;
      if (reg.waiting && hadController) onUpdateAvailable?.(true);

      reg.addEventListener('updatefound', () => {
        const worker = reg.installing;
        if (!worker) return;
        worker.addEventListener('statechange', () => {
          if (worker.state === 'installed' && navigator.serviceWorker.controller) {
            onUpdateAvailable?.(true);
          }
        });
      });
    })
    .catch(console.warn);

  // Comprueba silenciosamente si hay nueva versión al reabrir la PWA
  const checkOnResume = () => {
    if (!document.hidden && navigator.onLine) registration?.update().catch(() => {});
  };
  document.addEventListener('visibilitychange', checkOnResume);

  return () => {
    navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
    document.removeEventListener('visibilitychange', checkOnResume);
  };
}

function sendSwMessage(worker, payload, timeoutMs = 6000) {
  return new Promise(resolve => {
    const channel = new MessageChannel();
    const timer = setTimeout(() => resolve(false), timeoutMs);
    channel.port1.onmessage = () => { clearTimeout(timer); resolve(true); };
    worker.postMessage(payload, [channel.port2]);
  });
}

export async function forceAppUpdate() {
  // 1. Confirma conexión real antes de tocar las cachés de la PWA
  if (!navigator.onLine) return { ok: false, reason: 'offline' };
  try {
    const ping = await fetch(`./manifest.webmanifest?ping=${Date.now()}`, { cache: 'no-store' });
    if (!ping.ok) return { ok: false, reason: 'offline' };
  } catch {
    return { ok: false, reason: 'offline' };
  }

  // 2. Actualiza Service Worker y fuerza recarga fresca de assets
  if ('serviceWorker' in navigator) {
    const reg = registration || await navigator.serviceWorker.getRegistration();
    if (reg) {
      await reg.update().catch(() => {});
      if (reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' });
      const active = reg.active || navigator.serviceWorker.controller;
      if (active) {
        await sendSwMessage(active, { type: 'FORCE_REFRESH' });
      }
    }
  } else if ('caches' in window) {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith('neon-arcade-')).map(k => caches.delete(k)));
  }

  // 3. Recarga la PWA ya con los archivos frescos (localStorage queda intacto)
  window.location.reload();
  return { ok: true };
}