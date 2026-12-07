// オフラインで遊べるようにするサービスワーカー（PWA）。
// 下の VERSION と ASSETS は tools/stamp.py が自動で書き換える（手で直さない）。
// ファイルが変わると VERSION が変わり、次に開いたとき新しい版を丸ごと取り直す。
// --- stamp.py ここから ---
const VERSION = 'd5f609f5';
const ASSETS = [
  './',
  'manifest.webmanifest',
  'css/style.css?v=9f93fdcb',
  'js/data.js?v=17df4955',
  'js/core.js?v=40c7ec98',
  'js/map.js?v=30572585',
  'js/terrain.js?v=7b3053b1',
  'js/enemy.js?v=d59ad704',
  'js/combat.js?v=2ba6856d',
  'js/status.js?v=3314de96',
  'js/etech.js?v=0acabe85',
  'js/bossmoves.js?v=dbf6c42d',
  'js/player.js?v=aa018183',
  'js/gearfx.js?v=7d3b189a',
  'js/techs.js?v=52242af2',
  'js/spells.js?v=01774479',
  'js/sheets.js?v=0ba84445',
  'js/sprites16.js?v=eb59c239',
  'js/render.js?v=a2b3ccc9',
  'js/tiles.js?v=7e8b4951',
  'js/options.js?v=42060c62',
  'js/sfx.js?v=fc0153ef',
  'js/vendor/pixelfx.js?v=b0a9d603',
  'js/pfx.js?v=70175975',
  'js/spellfx.js?v=35494348',
  'js/shadow.js?v=dfb0241b',
  'js/titles.js?v=5808efe8',
  'js/game.js?v=53087ff8',
  'js/bossgroup.js?v=31f34051',
  'js/scrolls.js?v=061afbb4',
  'js/events.js?v=b0ee7abb',
  'js/save.js?v=27974c44',
  'js/rescue.js?v=8da84ee7',
  'js/story.js?v=e0c633d8',
  'js/input.js?v=37eca193',
  'js/pwa.js?v=951bfc1a',
  'fonts/logo-yuji-boku.woff2',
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
