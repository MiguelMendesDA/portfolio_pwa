if ('serviceWorker' in navigator) {
  const serviceWorker = navigator.serviceWorker;
  let hadController = Boolean(serviceWorker.controller);
  let updateAvailable = false;
  let lastCheck = 0;
  let checking = false;
  const banner = document.createElement('aside');
  banner.className = 'app-update';
  banner.hidden = true;
  banner.setAttribute('aria-label', 'Atualização da app');
  banner.innerHTML = '<div role="status"><strong>Há uma atualização disponível</strong><p>Foi encontrada uma nova versão do Património.</p></div><div class="app-update-actions"><button type="button" class="primary-btn" data-update>Atualizar agora</button><button type="button" class="ghost-btn" data-later>Mais tarde</button></div>';
  document.body.prepend(banner);
  const showUpdate = () => { updateAvailable = true; banner.hidden = false; };
  banner.querySelector('[data-later]').onclick = () => { banner.hidden = true; };
  banner.querySelector('[data-update]').onclick = () => { window.location.reload(); };
  serviceWorker.addEventListener('controllerchange', () => { if (hadController) showUpdate(); hadController = true; });
  serviceWorker.ready.then(registration => {
    const watch = worker => {
      if (!worker) return;
      const isUpdate = hadController;
      const onState = () => { if (worker.state === 'activated' && isUpdate) showUpdate(); };
      worker.addEventListener('statechange', onState);
      onState();
    };
    watch(registration.installing);
    registration.addEventListener('updatefound', () => watch(registration.installing));
    const check = async () => {
      if (document.visibilityState !== 'visible') return;
      if (updateAvailable) banner.hidden = false;
      if (!navigator.onLine || checking || Date.now() - lastCheck < 60000) return;
      checking = true;
      lastCheck = Date.now();
      try { await registration.update(); } catch { /* Retry when the app is visible again. */ }
      finally { checking = false; }
    };
    document.addEventListener('visibilitychange', check);
    window.addEventListener('online', check);
    window.addEventListener('pageshow', check);
    setInterval(check, 5 * 60 * 1000);
    check();
  }).catch(() => {});
}
