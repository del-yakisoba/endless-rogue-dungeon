// Endless Rogue Dungeon — 魔神の影（ボス）の見た目と、倒したときに霧散する演出
// 各ファイルは index.html の順に読み込まれ、トップレベルの宣言を共有する（ビルド不要）
//
// 魔神の魔力の一部がモンスターの形を成したもの。元の敵の16×16ドット絵を黒いもやの影にし、赤い目を光らせる
// 能力は元の敵（＝ボス）と同じ。見た目と、倒したときの霧散だけが違う

const SHADOW_COL = [16, 8, 22];             // 影の色（RGB）
const SHADOW_EYE = '#ff3446';               // 赤い目
const SHADOW_RAGE = 1.15;                   // 変身した魔神の大きさ
const SHADOW_SMALL = 0.75;                  // 影の群れの1体の大きさ
const SHADOW_FADE_MS = 1300;                // 霧散にかかる時間
let shadowFades = [];                       // 霧散中の影 { id, x, y, t0 }
let shadowT = 0;

// 堕ちた旅人：フードを深くかぶった姿（24×24）。#＝マント、h＝フードの縁、o＝フードの奥の闇、e＝赤い目
const HOOD_ART = [
  '........................',
  '..........####..........',
  '........########........',
  '.......##########.......',
  '......############......',
  '.....##############.....',
  '.....###hhhhhhhh###.....',
  '....###hooooooooh###....',
  '....##hooooooooooh##....',
  '....##hooeeooeeooh##....',
  '....##hooeeooeeooh##....',
  '....##hooooooooooh##....',
  '....###hooooooooh###....',
  '...#####hhhhhhhh#####...',
  '...##################...',
  '..####################..',
  '..####################..',
  '..####################..',
  '.######################.',
  '.######################.',
  '.######################.',
  '########################',
  '##.###.##.####.##.###.##',
  '#...#...#......#...#...#',
];
const HOOD_COL = { '#': 'rgb(34,22,46)', h: 'rgb(56,38,74)', o: 'rgb(6,2,10)', e: 'rgb(6,2,10)' };
// 元の絵から影の形（16×16のマスク）と目の位置を作る。種類ごとに1回だけ
const shadowCache = new Map();
function shadowShape(id) {
  let s = shadowCache.get(id); if (s) return s;
  if (id === 'hero') return (shadowCache.set(id, hoodShape()), shadowCache.get(id));
  const N = 16, i = SPRITE16[id], img = sprites16;
  if (i == null || !img.complete || !img.naturalWidth) return null;
  const c = document.createElement('canvas'); c.width = c.height = N;
  const c2 = c.getContext('2d');
  c2.drawImage(sprites16, (i % 16) * 16, Math.floor(i / 16) * 16, 16, 16, 0, 0, 16, 16);
  const d = c2.getImageData(0, 0, N, N).data;
  const mask = [];
  let top = N, bottom = -1, left = N, right = -1;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (d[(y * N + x) * 4 + 3] < 128) continue;
    mask.push([x, y]);
    top = Math.min(top, y); bottom = Math.max(bottom, y); left = Math.min(left, x); right = Math.max(right, x);
  }
  // 目：上から3割までの「頭」の部分の左右の中心に、1ドットあけて2つ
  const h = bottom - top + 1, headEnd = top + Math.max(2, Math.round(h * 0.35));
  const head = mask.filter(([, y]) => y <= headEnd);
  const cx = Math.round(head.reduce((a, [x]) => a + x, 0) / Math.max(1, head.length));
  const ey = Math.min(bottom, top + Math.max(1, Math.round(h * 0.25)));
  s = { mask, top, bottom, left, right, size: N, eye: 1, eyes: [[cx - 1, ey], [cx + 1, ey]] };
  shadowCache.set(id, s);
  return s;
}

function hoodShape() {
  const mask = [], eyes = [];
  HOOD_ART.forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch === '.') return;
    mask.push([x, y, HOOD_COL[ch]]);
    if (ch === 'e' && !eyes.some(([ex, ey]) => Math.abs(ex - x) <= 1 && Math.abs(ey - y) <= 1)) eyes.push([x, y]);
  }));
  const xs = mask.map(m => m[0]), ys = mask.map(m => m[1]);
  return { mask, top: Math.min(...ys), bottom: Math.max(...ys), left: Math.min(...xs), right: Math.max(...xs), size: 24, eye: 2, eyes };
}
// 影を描く（マスの左上 px,py、マスの大きさ ts）。now はアニメーション用の時刻
function drawShadowEnemy(e, px, py, ts, now) {
  const s = shadowShape(e.id);
  if (!s) return false;
  const sc = e.small ? SHADOW_SMALL : e.enraged ? SHADOW_RAGE : 1;   // 影の群れは小さめ、変身した魔神は大きめ
  const N = s.size, u = ts / 24 * sc, ox = px + (ts - N * u) / 2, oy = py + ts - (N === 16 ? 2 * ts / 24 : 0) - N * u;   // 16ドットの絵は drawSprite16 と同じ置き方
  const [r, g, b] = SHADOW_COL, t = now / 1000;
  // 足元から立ちのぼるもや（体の後ろ）
  for (let n = 0; n < 7; n++) {
    const ph = (t * 0.55 + n / 7) % 1;                   // 0→1 で昇って消える
    const x = s.left + ((n * 5 + 3) % Math.max(1, s.right - s.left + 1)) + Math.sin(t * 2 + n) * 1.2;
    const y = s.bottom - ph * (s.bottom - s.top + 5);
    ctx.fillStyle = `rgba(${r},${g},${b},${(0.55 * (1 - ph)).toFixed(3)})`;
    const sz = ph < 0.5 ? 2 : 1;
    ctx.fillRect(Math.round(ox + x * u), Math.round(oy + y * u), Math.ceil(sz * u), Math.ceil(sz * u));
  }
  // 体：行ごとに少しずつ左右に揺らして、輪郭がもやもやして見えるように
  const base = `rgb(${r},${g},${b})`;
  for (const [x, y, c] of s.mask) {
    ctx.fillStyle = c || base;
    const wob = Math.round(Math.sin(t * 3 + y * 0.9) * 0.6);
    ctx.fillRect(Math.round(ox + (x + wob) * u), Math.round(oy + y * u), Math.ceil(u), Math.ceil(u));
  }
  // 縁がちぎれて漂うもや（体のまわりの1ドット）
  ctx.fillStyle = `rgba(${r},${g},${b},0.45)`;
  for (let n = 0; n < 5; n++) {
    const k = (n * 7 + Math.floor(t * 2.5)) % s.mask.length, [x, y] = s.mask[k];
    const dx = Math.sign(x - (s.left + s.right) / 2) || 1;
    ctx.fillRect(Math.round(ox + (x + dx) * u), Math.round(oy + (y - 1) * u), Math.ceil(u), Math.ceil(u));
  }
  drawShadowEyes(s, ox, oy, u, t, 1);
  return true;
}
function drawShadowEyes(s, ox, oy, u, t, a) {
  const blink = (t % 4.2) > 4.05;                       // ときどき瞬く
  if (blink) return;
  for (const [x, y] of s.eyes) {
    const gx = ox + (x + (s.eye || 1) / 2) * u, gy = oy + (y + (s.eye || 1) / 2) * u;
    const gr = ctx.createRadialGradient(gx, gy, 0, gx, gy, u * 2.2);
    gr.addColorStop(0, `rgba(255,52,70,${(0.55 * a).toFixed(3)})`); gr.addColorStop(1, 'rgba(255,52,70,0)');
    ctx.fillStyle = gr; ctx.fillRect(gx - u * 2.2, gy - u * 2.2, u * 4.4, u * 4.4);
    ctx.globalAlpha = a; ctx.fillStyle = SHADOW_EYE;
    const k = s.eye || 1;
    ctx.fillRect(Math.round(ox + x * u), Math.round(oy + y * u), Math.ceil(u * k), Math.ceil(u * k));
    ctx.globalAlpha = 1;
  }
}

// 倒したとき：影がほどけて上へ散り、最後に赤い目が消える
function startShadowFade(e) {
  shadowFades.push({ id: e.id, x: e.x, y: e.y, small: !!e.small, t0: performance.now() });
  keepShadowAlive();
}
function drawShadowFades(now, ox, oy, ts) {
  shadowFades = shadowFades.filter(f => now - f.t0 < SHADOW_FADE_MS);
  const [r, g, b] = SHADOW_COL;
  for (const f of shadowFades) {
    const s = shadowShape(f.id); if (!s) continue;
    const u = ts / 24 * (f.small ? SHADOW_SMALL : 1), N = s.size;
    const p = (now - f.t0) / SHADOW_FADE_MS, bx = ox + f.x * ts + (ts - N * u) / 2, by = oy + f.y * ts + ts - (N === 16 ? 2 * ts / 24 : 0) - N * u;
    s.mask.forEach(([x, y], n) => {
      const delay = ((n * 37) % 100) / 100 * 0.45;      // ドットごとにずらしてほどける
      const q = Math.max(0, Math.min(1, (p - delay) / 0.55));
      if (q >= 1) return;
      const rise = q * q * (6 + (n % 5)), drift = Math.sin(n * 1.7 + q * 4) * q * 2.5;
      ctx.fillStyle = `rgba(${r},${g},${b},${(1 - q).toFixed(3)})`;
      ctx.fillRect(Math.round(bx + (x + drift) * u), Math.round(by + (y - rise) * u), Math.ceil(u), Math.ceil(u));
    });
    const ea = p < 0.55 ? 1 : Math.max(0, 1 - (p - 0.55) / 0.35);   // 目は体より少し長く残る
    if (ea > 0) drawShadowEyes(s, bx, by - p * 2 * u, u, 0, ea);
  }
}

// 影が見えている間・霧散している間は描き続ける（もやを揺らすため）
function keepShadowAlive() {
  if (shadowT || paused || !document.getElementById('title').hidden) return;   // メニューやタイトルを開いている間は止める
  const live = shadowFades.length || enemies.some(e => e.shadow && vis.has(idx(e.x, e.y)));
  if (!live) return;
  shadowT = setTimeout(() => { shadowT = 0; if (map && !paused) draw(); }, 100);
}
