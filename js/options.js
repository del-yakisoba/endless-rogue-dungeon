// Endless Rogue Dungeon — 設定（メニューで切り替え、端末に保存）
// 各ファイルは index.html の順に読み込まれ、トップレベルの宣言を共有する（ビルド不要）
// マス目の濃さは tiles.js、ここはゲームスピード

// ===== ゲームスピード：敵の攻撃を1体ずつ見せる間（enemy.js）の長さ =====
const GAME_SPEEDS = [
  { name: 'ゆっくり', mul: 1.4 },
  { name: 'ふつう', mul: 1 },
  { name: 'はやい', mul: 0.6 },
  { name: '一瞬', mul: 0 },          // 敵の攻撃を待たずに一度に進める
];
const SPEED_KEY = 'erd.speed';
let gameSpeed = 1;
try { const v = parseInt(localStorage.getItem(SPEED_KEY), 10); if (v >= 0 && v < GAME_SPEEDS.length) gameSpeed = v; } catch (_) {}
function applyGameSpeed() {
  const m = GAME_SPEEDS[gameSpeed].mul;
  ENEMY_LUNGE_MS = Math.round(ENEMY_LUNGE_BASE * m);
  ENEMY_ATTACK_MS = Math.round(ENEMY_ATTACK_BASE * m);
  ENEMY_HOLD_MUL = m;
  document.getElementById('speedBtn').textContent = `ゲームスピード：${GAME_SPEEDS[gameSpeed].name}`;
}
document.getElementById('speedBtn').addEventListener('click', () => {
  gameSpeed = (gameSpeed + 1) % GAME_SPEEDS.length;
  try { localStorage.setItem(SPEED_KEY, String(gameSpeed)); } catch (_) {}
  applyGameSpeed();
});
applyGameSpeed();

// ===== 画面の暗さ：フィールド（地面・旅人・敵・アイテム・エフェクト）に灰色のフィルターをかけて少し暗くする =====
// ダメージの数字・UI・ミニマップにはかけない
const DIM_LEVELS = [
  { name: 'なし', a: 0 },
  { name: 'すこし', a: 0.14 },
  { name: 'ふつう', a: 0.24 },
  { name: 'くらい', a: 0.34 },
];
const DIM_COLOR = '18,18,26';      // ほんのり青みのある暗い灰色（背景の黒が浮かない濃さ）
const DIM_KEY = 'erd.dim';
let dimLevel = 1;
try { const v = parseInt(localStorage.getItem(DIM_KEY), 10); if (v >= 0 && v < DIM_LEVELS.length) dimLevel = v; } catch (_) {}
function drawDimFilter(cw, ch) {
  const a = DIM_LEVELS[dimLevel].a; if (!a) return;
  ctx.fillStyle = `rgba(${DIM_COLOR},${a})`; ctx.fillRect(0, 0, cw, ch);
}
function renderDimBtn() { document.getElementById('dimBtn').textContent = `画面の暗さ：${DIM_LEVELS[dimLevel].name}`; }
document.getElementById('dimBtn').addEventListener('click', () => {
  dimLevel = (dimLevel + 1) % DIM_LEVELS.length;
  try { localStorage.setItem(DIM_KEY, String(dimLevel)); } catch (_) {}
  renderDimBtn(); draw();
});
renderDimBtn();
