// Verbindet die gemeinsame Oberfläche mit dem Browser. Der Katalog liegt neben der Seite, weil Browser fremde Shops nicht direkt lesen dürfen.
(function () {
  const lade = async () => { const r = await fetch('katalog.json', { cache: 'no-cache' }); if (!r.ok) throw new Error('Katalog ' + r.status); return r.json(); };
  window.api = {
    katalog: lade,
    aktualisieren: async () => { if (!navigator.onLine) throw new Error('offline'); return lade(); },
    fortschritt: () => {},
    kopieren: t => navigator.clipboard.writeText(t),
  };
  navigator.serviceWorker?.register('sw.js');
  navigator.storage?.persist?.();
  document.addEventListener('visibilitychange', () => { if (!document.hidden && faellig()) abgleichen(); });
})();
