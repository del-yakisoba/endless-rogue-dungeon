// Endless Rogue Dungeon — バイオームのタイルとマス目
// 各ファイルは index.html の順に読み込まれ、トップレベルの宣言を共有する（ビルド不要）
//
// 世界観：深く潜るほど世界から命が吸い取られていく（草原 → 洞窟 → 火山 → 砂漠＝すべて焼き尽くされた果て）
// タイルは img/tiles.png（tools/tiles_sprite.py で生成、1マス＝24ドット）。
// 階ごとに、マップ全体を1マス24ドットの裏キャンバスへ一度だけ描き、毎フレームは見えているマスを拡大して写す。

// ===== バイオーム =====
// row：img/tiles.png の行。sh/hl：マス目の影と草むらの先の色
const BIOMES = [
  { name: '草原', to: 10, row: 0, sh: '#4b863b', hl: '#73b05a', lip: '#6aae58', tuft: true },
  { name: '洞窟', to: 25, row: 1, sh: '#54473b', hl: '#7b6a5a', lip: '#7d6b58' },
  { name: '火山', to: 50, row: 2, sh: '#3b2f2e', hl: '#5d4b49', lip: '#5e4845' },
  { name: '砂漠', to: Infinity, row: 3, sh: '#b48e57', hl: '#e2c28a', lip: '#dca66a' },
];
const biomeOf = f => BIOMES.find(b => f <= b.to);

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
    if (map[y][x] === FLOOR && roomOf[y][x] >= 0) tile(h % 8, x, y);          // 部屋の床
    else if (map[y][x] !== WALL) tile(8 + h % 8, x, y);                       // 通路・扉の下
    else {
      tile(isGround(x, y + 1) ? 20 + h % 4 : 16 + h % 4, x, y);              // 床に面した壁は側面、それ以外は上面
      g.fillStyle = b.lip;                                                    // 左右が床なら縁を明るく
      if (isGround(x - 1, y)) g.fillRect(x * TS, y * TS, 1, TS);
      if (isGround(x + 1, y)) g.fillRect(x * TS + TS - 1, y * TS, 1, TS);
    }
  }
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
// 階・地図・マス目の濃さが変わったら描き直す
function ensureMapLayer() {
  if (!tilesImg.complete || !tilesImg.naturalWidth) return false;
  const key = `${floor}|${gridLevel}`;
  if (mapLayer.key !== key || mapLayer.map !== map) { buildMapLayer(); mapLayer.key = key; mapLayer.map = map; }
  return true;
}
