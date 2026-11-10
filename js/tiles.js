// Endless Rogue Dungeon — バイオームのタイルとマス目
// 各ファイルは index.html の順に読み込まれ、トップレベルの宣言を共有する（ビルド不要）
//
// 世界観：深く潜るほど世界から命が吸い取られていく（草原から乾いていき、地下を経て、熱さえ失われた雪原砂漠へ）
// タイルは img/tiles.png（tools/tiles_sprite.py で生成、1マス＝24ドット）。
// 階ごとに、マップ全体を1マス24ドットの裏キャンバスへ一度だけ描き、毎フレームは見えているマスを拡大して写す。

// ===== バイオーム =====
// 深く潜る順。ボス階（10・25・50・75…）で切り替わる。草原だけ10階まで、あとは25階ずつ。
// 雪原砂漠（B226-250F）の次は洞窟に戻り、洞窟〜雪原砂漠の6つを25階ずつ繰り返す。
// row：img/tiles.png の行。sh/hl：マス目の影と草むらの先の色。lip：壁の縁の光
const BIOMES = [
  { name: '草原', sh: '#4b863b', hl: '#73b05a', lip: '#6aae58', tuft: true },
  { name: '森林', sh: '#33592f', hl: '#4f8446', lip: '#4e7a3e', tuft: true },
  { name: '沼地', sh: '#3e482e', hl: '#5f6c47', lip: '#5d6a3f', tuft: true },
  { name: 'サバンナ', sh: '#98823f', hl: '#c9b062', lip: '#c4ab5c', tuft: true },
  { name: '荒野', sh: '#77664f', hl: '#a08c72', lip: '#a38f74' },
  { name: '洞窟', sh: '#54473b', hl: '#7b6a5a', lip: '#7d6b58' },
  { name: '火山', sh: '#3b2f2e', hl: '#5d4b49', lip: '#5e4845' },
  { name: 'メサ', sh: '#9a5333', hl: '#cc7b50', lip: '#d98a5c' },
  { name: '礫砂漠', sh: '#857d6b', hl: '#b8af9a', lip: '#bdb49e' },
  { name: '砂砂漠', sh: '#b48e57', hl: '#e2c28a', lip: '#dca66a' },
  { name: '雪原砂漠', sh: '#b6c4d1', hl: '#f1f5f8', lip: '#eef3f7' },
].map((b, row) => ({ ...b, row }));
const LOOP_FROM = 5;   // ループの始まり（洞窟）
function biomeIndex(f) {
  if (f <= 10) return 0;
  const i = 1 + Math.floor((f - 1) / 25);                     // 11-25F→1、26-50F→2 …
  return i < BIOMES.length ? i : LOOP_FROM + (i - LOOP_FROM) % (BIOMES.length - LOOP_FROM);
}
const biomeOf = f => BIOMES[biomeIndex(f)];

// ===== マス目の濃さ（メニューで切り替え、端末に保存） =====
const GRID_LEVELS = [
  { name: 'なし', a: 0 }, { name: 'うすい', a: 0.5 }, { name: 'ふつう', a: 1 }, { name: 'こい', a: 1, dark: 0.45 },
];
const GRID_KEY = 'erd.grid';
let gridLevel = 2;
try { const v = parseInt(localStorage.getItem(GRID_KEY), 10); if (v >= 0 && v < GRID_LEVELS.length) gridLevel = v; } catch (_) {}
function cycleGrid() {
  gridLevel = (gridLevel + 1) % GRID_LEVELS.length;
  try { localStorage.setItem(GRID_KEY, String(gridLevel)); } catch (_) {}
  renderGridBtn(); draw();
}
function renderGridBtn() { document.getElementById('gridBtn').textContent = `マス目の濃さ：${GRID_LEVELS[gridLevel].name}`; }
document.getElementById('gridBtn').addEventListener('click', cycleGrid);
renderGridBtn();

// ===== タイル画像 =====
const TS = 24;
const tilesImg = new Image();
tilesImg.onload = () => { mapLayer.key = null; if (map) draw(); };
tilesImg.src = 'img/tiles.png';

// 交点の角のかたまり（(0,0)＝交点の右下のドット）。tools/tiles_sprite.py と同じ形
const CLUMPS = [
  [[-1, -1], [0, 0]], [[-1, 0], [0, -1], [0, 0]], [[-2, -1], [-1, -1], [0, -1], [1, 0]], [[-1, -2], [-1, -1], [0, 0], [0, 1]],
  [[-1, -1], [0, -1], [-1, 0], [0, 0], [1, 0]], [[0, 0]], [[-1, -1], [0, -1], [1, -1], [-1, 0]], [[-2, 0], [-1, 0], [-1, -1], [0, 0], [0, 1]],
];
const cellHash = (x, y) => ((x * 73856093) ^ (y * 19349663) ^ (floor * 83492791)) >>> 0;
const isGround = (x, y) => inb(x, y) && map[y][x] !== WALL;

const mapLayer = { key: null, cv: null };
function buildMapLayer() {
  const b = biomeOf(floor), lv = GRID_LEVELS[gridLevel];
  if (!mapLayer.cv) mapLayer.cv = document.createElement('canvas');
  const c = mapLayer.cv; c.width = W * TS; c.height = H * TS;
  const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
  const tile = (col, x, y) => g.drawImage(tilesImg, col * TS, b.row * TS, TS, TS, x * TS, y * TS, TS, TS);
  // 下地
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const h = cellHash(x, y);
    const m = map[y][x];
    if (m === WATER || m === LAVA) tile((m === WATER ? 24 : 26) + h % 2, x, y); // 水・溶岩（形と影は shapeTerrain で整える）
    else if (m === ICE) tile(28 + h % 2, x, y);                             // 氷
    else if (m === FLOOR && roomOf[y][x] >= 0) tile(h % 8, x, y);             // 部屋の床
    else if (m !== WALL) tile(8 + h % 8, x, y);                               // 通路・扉の下
    else {
      tile(isGround(x, y + 1) ? 20 + h % 4 : 16 + h % 4, x, y);              // 床に面した壁は側面、それ以外は上面
      g.fillStyle = b.lip;                                                    // 左右が床なら縁を明るく
      if (isGround(x - 1, y)) g.fillRect(x * TS, y * TS, 1, TS);
      if (isGround(x + 1, y)) g.fillRect(x * TS + TS - 1, y * TS, 1, TS);
    }
  }
  shapeTerrain(g, b);
  // マス目：角のかたまりと、途切れ途切れの辺の影（床どうしの境目だけ）
  if (lv.a > 0) {
    const dots = [];
    const dot = (px, py, hl) => { const cx = Math.floor(px / TS), cy = Math.floor(py / TS); if (inb(cx, cy) && map[cy][cx] === FLOOR) dots.push([px, py, hl]); };
    for (let iy = 0; iy <= H; iy++) for (let ix = 0; ix <= W; ix++) {
      const h = ((ix * 73856093) ^ (iy * 19349663)) & 0xffff, shape = CLUMPS[h % CLUMPS.length];
      shape.forEach(([ox, oy], k) => dot(ix * TS + ox, iy * TS + oy, b.tuft && k === shape.length - 1 && (h >> 4) % 2));
    }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (map[y][x] !== FLOOR) continue;
      const rnd2 = mulberry32(cellHash(x, y) ^ 0x5bd1e995);
      const ri = (a, z) => a + Math.floor(rnd2() * (z - a + 1));
      for (const edge of ['r', 'b']) {
        const nx = edge === 'r' ? x + 1 : x, ny = edge === 'b' ? y + 1 : y;
        if (!inb(nx, ny) || map[ny][nx] !== FLOOR) continue;
        let i = 3;
        while (i < TS - 3) {
          const run = ri(2, 4), on = rnd2() < 0.55;
          for (let k = 0; on && k < run && i + k < TS - 3; k++) {
            const off = rnd2() < 0.33 ? 1 : 0;
            if (edge === 'r') dot(x * TS + TS - 1 - off, y * TS + i + k, false); else dot(x * TS + i + k, y * TS + TS - 1 - off, false);
            if (b.tuft && k === (run >> 1)) { if (edge === 'r') dot(x * TS + TS - 2 - off, y * TS + i + k - 1, true); else dot(x * TS + i + k, y * TS + TS - 2 - off, true); }
          }
          i += run + ri(2, 4);
        }
      }
    }
    g.globalAlpha = lv.a;
    for (const [px, py, hl] of dots) { g.fillStyle = hl ? b.hl : b.sh; g.fillRect(px, py, 1, 1); }
    if (lv.dark) { g.globalAlpha = lv.dark; g.fillStyle = '#1a1422'; for (const [px, py, hl] of dots) if (!hl) g.fillRect(px, py, 1, 1); }
    g.globalAlpha = 1;
  }
}
// ===== 水・溶岩・氷の形を丸く自然に（見た目だけ。通れるかどうかはマス単位のまま） =====
// 外側の角を丸く削り、内側の角も少し丸め、岸のふちをゆるく波打たせる。削ったところには下の床の絵をのぞかせる。
// そのあと、水と溶岩は岸の下側に影（低く見せる）、氷はふちを明るく光らせる。
const isTerrain = m => m === WATER || m === LAVA || m === ICE;
function shapeTerrain(g, b) {
  const cells = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (isTerrain(map[y][x])) cells.push([x, y]);
  if (!cells.length) return;
  // 画像の読み戻し（getImageData）は file:// で開くと使えないので、計算だけで形を決めて1ドットずつ描く
  const LW = W * TS;
  const mask = new Uint8Array(LW * H * TS);                       // 地形の絵になっているドット（種類の番号）
  const R = 9;                                                     // 外側の角の丸み（ドット）
  for (const [cx, cy] of cells) {
    const m = map[cy][cx], same = (dx, dy) => inb(cx + dx, cy + dy) && map[cy + dy][cx + dx] === m;
    const fcol = cellHash(cx, cy) % 8;                            // 削ったところに見せる床の絵
    const wave = (n, k) => { const v = Math.sin(n * 0.55 + k * 1.7) + Math.sin(n * 0.23 + k * 3.1); return v > 0.9 ? 2 : v > -0.2 ? 1 : 0; };
    const gx0 = cx * TS, gy0 = cy * TS;
    for (let py = 0; py < TS; py++) for (let px = 0; px < TS; px++) {
      let ground = false;
      for (const [sx, sy, cxp, cyp] of [[-1, -1, 0, 0], [1, -1, TS, 0], [-1, 1, 0, TS], [1, 1, TS, TS]]) {
        const inX = sx < 0 ? px < R : px >= TS - R, inY = sy < 0 ? py < R : py >= TS - R;
        if (!same(sx, 0) && !same(0, sy)) {                        // 外側の角
          if (inX && inY) { const ox = sx < 0 ? R : TS - R, oy = sy < 0 ? R : TS - R; if (Math.hypot(px + 0.5 - ox, py + 0.5 - oy) > R) ground = true; }
        } else if (same(sx, 0) && same(0, sy) && !same(sx, sy)) {   // 内側の角：床が少し入り込む
          if (Math.hypot(px + 0.5 - cxp, py + 0.5 - cyp) < 3.5) ground = true;
        }
      }
      if (!same(0, -1) && py < wave(gx0 + px, cy * 7 + 1)) ground = true;          // 岸のふちを波打たせる
      if (!same(0, 1) && TS - 1 - py < wave(gx0 + px, cy * 7 + 5)) ground = true;
      if (!same(-1, 0) && px < wave(gy0 + py, cx * 7 + 3)) ground = true;
      if (!same(1, 0) && TS - 1 - px < wave(gy0 + py, cx * 7 + 9)) ground = true;
      const gi = (gy0 + py) * LW + gx0 + px;
      if (ground) g.drawImage(tilesImg, fcol * TS + px, b.row * TS + py, 1, 1, gx0 + px, gy0 + py, 1, 1);
      else mask[gi] = m;
    }
  }
  // 影と光：地形のドットごとに、上・左右が地形でなければ暗く（氷は明るく）
  const shade = {};
  const at = (x, y) => (x < 0 || y < 0 || x >= LW || y >= H * TS) ? 0 : mask[y * LW + x];
  for (const [cx, cy] of cells) for (let py = 0; py < TS; py++) for (let px = 0; px < TS; px++) {
    const x = cx * TS + px, y = cy * TS + py, m = at(x, y); if (!m) continue;
    let k = 1;
    if (m === ICE) {
      if (at(x, y - 1) !== m || at(x - 1, y) !== m) k = 1.12;
      else if (at(x, y + 1) !== m || at(x + 1, y) !== m) k = 0.9;
    } else {
      if (at(x, y - 1) !== m) k = 0.55; else if (at(x, y - 2) !== m) k = 0.72; else if (at(x, y - 3) !== m) k = 0.86;
      if (k === 1 && (at(x - 1, y) !== m || at(x + 1, y) !== m)) k = 0.85;
      if (at(x, y + 1) !== m) k = Math.max(k, 1.15);               // 手前の岸は少し明るく（水面の反射）
    }
    if (k !== 1) (shade[k] = shade[k] || []).push(x, y);
  }
  for (const k in shade) {                                        // 同じ濃さのドットをまとめて描く
    g.fillStyle = k < 1 ? `rgba(8,6,12,${1 - k})` : `rgba(255,255,255,${(k - 1) * 1.6})`;
    const a = shade[k]; for (let i = 0; i < a.length; i += 2) g.fillRect(a[i], a[i + 1], 1, 1);
  }
}

// 階・地図・マス目の濃さが変わったら描き直す
function ensureMapLayer() {
  if (!tilesImg.complete || !tilesImg.naturalWidth) return false;
  const key = `${floor}|${gridLevel}`;
  if (mapLayer.key !== key || mapLayer.map !== map) { buildMapLayer(); mapLayer.key = key; mapLayer.map = map; }
  return true;
}
