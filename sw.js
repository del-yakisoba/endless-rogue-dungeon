// オフラインで遊べるようにするサービスワーカー（PWA）。
// 下の VERSION と ASSETS は tools/stamp.py が自動で書き換える（手で直さない）。
// ファイルが変わると VERSION が変わり、次に開いたとき新しい版を丸ごと取り直す。
// --- stamp.py ここから ---
const VERSION = '1d6902cf';
const ASSETS = [
  './',
  'manifest.webmanifest',
  'css/style.css?v=3c5bfb68',
  'js/data.js?v=50e525b7',
  'js/core.js?v=6de26651',
  'js/map.js?v=ca9e98a6',
  'js/terrain.js?v=8b242468',
  'js/enemy.js?v=365a3ed5',
  'js/combat.js?v=ff0c1993',
  'js/status.js?v=6f2a8d41',
  'js/etech.js?v=f70cf486',
  'js/bossmoves.js?v=e80d1404',
  'js/player.js?v=2cc5122a',
  'js/gearfx.js?v=55ee3d2f',
  'js/techs.js?v=1b7e19b4',
  'js/spells.js?v=7c30e20a',
  'js/sheets.js?v=6ccb0dfc',
  'js/sprites16.js?v=eb59c239',
  'js/render.js?v=0e5a6116',
  'js/tiles.js?v=dbc7ecbc',
  'js/options.js?v=38bad474',
  'js/sfx.js?v=7e8f88ea',
  'js/vendor/pixelfx.js?v=b0a9d603',
  'js/pfx.js?v=7bbb97f1',
  'js/spellfx.js?v=823bc8c1',
  'js/shadow.js?v=dc7f496c',
  'js/titles.js?v=a6573683',
  'js/game.js?v=43b4598e',
  'js/bossgroup.js?v=1c9a1bbb',
  'js/scrolls.js?v=d327c01a',
  'js/events.js?v=2d7133d0',
  'js/save.js?v=a656f044',
  'js/rescue.js?v=7d50e3fd',
  'js/story.js?v=327a944a',
  'js/input.js?v=336ad0f5',
  'js/pwa.js?v=951bfc1a',
  'img/apple-touch-icon.png',
  'img/hero.png',
  'img/icon-192.png',
  'img/icon-512.png',
  'img/sprites16.png',
  'img/tiles.png',
];
// --- stamp.py ここまで ---

const CACHE = 'erd-' + VERSION;
const FONT_CACHE = 'erd-fonts';
const NAV_TIMEOUT = 3000;   // 電波が弱いとき、この時間で諦めて保存済みの版で起動する

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE)
    .then(c => c.addAll(ASSETS.map(u => new Request(u, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('erd-') && k !== CACHE && k !== FONT_CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

function put(cacheName, req, res) {
  if (res && (res.ok || res.type === 'opaque')) {
    const copy = res.clone();
    caches.open(cacheName).then(c => c.put(req, copy));
  }
  return res;
}

// 画面（index.html）：つながるなら新しい版、つながらない・遅いなら保存済みの版
function navigate(req) {
  const net = fetch(req).then(res => put(CACHE, './', res));
  const timeout = new Promise(r => setTimeout(r, NAV_TIMEOUT));
  const cached = () => caches.open(CACHE).then(c => c.match('./'));
  return Promise.race([net, timeout.then(cached)])
    .then(res => res || net)
    .catch(() => cached().then(res => res || Response.error()));
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (req.mode === 'navigate') { e.respondWith(navigate(req)); return; }

  // フォント（Google Fonts）：保存済みを使いつつ裏で更新
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.open(FONT_CACHE).then(c => c.match(req).then(hit => {
      const net = fetch(req).then(res => put(FONT_CACHE, req, res)).catch(() => hit);
      return hit || net;
    })));
    return;
  }

  // 同じサイトのファイル：保存済みがあればそれ、なければ取ってきて保存
  if (url.origin === self.location.origin) {
    e.respondWith(caches.open(CACHE).then(c => c.match(req)).then(hit => hit || fetch(req).then(res => put(CACHE, req, res))));
  }
});
