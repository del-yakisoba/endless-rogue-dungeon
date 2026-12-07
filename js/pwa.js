// PWA：サービスワーカーを登録して、ホーム画面から・オフラインでも遊べるようにする。
// Claude のアーティファクトなど枠の中（iframe）で開いたときと、ファイルを直接開いたときは登録しない。
(function () {
  if (!('serviceWorker' in navigator)) return;
  if (location.protocol !== 'https:' && location.hostname !== 'localhost') return;
  try { if (window.self !== window.top) return; } catch (_) { return; }
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  });
})();
