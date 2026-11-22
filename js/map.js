// Endless Rogue Dungeon — マップ生成と視界
// 各ファイルは index.html の順に読み込まれ、トップレベルの宣言を共有する（ビルド不要）

// ===== マップ生成：3×3区画に部屋、全域木＋α本の通路 =====
function generate(withTerrain = true) {
  map = Array.from({ length: H }, () => new Uint8Array(W));
  roomOf = Array.from({ length: H }, () => new Int8Array(W).fill(-1));
  rooms = [];
  const SC = 3, SR = 3, sw = Math.floor(W / SC), sh = Math.floor(H / SR);
  for (let r = 0; r < SR; r++) for (let c = 0; c < SC; c++) {
    const w = grnd(4, sw - 4), h = grnd(3, sh - 4);
    const x = c * sw + grnd(2, sw - w - 2), y = r * sh + grnd(2, sh - h - 2);
    const id = rooms.length;
    rooms.push({ x, y, w, h, c, r });
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) {
      map[yy][xx] = FLOOR; roomOf[yy][xx] = id;
    }
  }
  // 隣接区画のペア
  const edges = [];
  for (let r = 0; r < SR; r++) for (let c = 0; c < SC; c++) {
    if (c < SC - 1) edges.push([r * SC + c, r * SC + c + 1]);
    if (r < SR - 1) edges.push([r * SC + c, (r + 1) * SC + c]);
  }
  // ランダムDFSで全域木
  const visited = new Set([grnd(0, rooms.length - 1)]);
  const used = new Set();
  while (visited.size < rooms.length) {
    const cand = edges.filter(([a, b]) => visited.has(a) !== visited.has(b));
    const e = cand[grnd(0, cand.length - 1)];
    used.add(e); visited.add(e[0]); visited.add(e[1]);
  }
  // 追加で2本（ループを作る）
  const rest = gshuffle(edges.filter(e => !used.has(e)));
  rest.slice(0, 2).forEach(e => used.add(e));
  used.forEach(([a, b]) => corridor(rooms[a], rooms[b]));
  if (withTerrain) addTerrain();                       // 水・溶岩・氷（terrain.js）
}

// ===== ボス階：下のスタート部屋 → 上へ伸びる通路 → 扉 → 上の広いボス部屋 =====
const BOSS_LAYOUT = 3;                                         // ボス階の形を変えたら上げる（中断セーブの互換用）
const BOSS_ROOM = 1, BOSS_DOOR = { x: 24, y: 18 };
// ボスが待つ行：部屋の入口（扉の内側の1マス）からこのマス数だけ奥。遠くから魔法を撃ち続けて終わらないように、入口寄りにする
const BOSS_SPAWN_GAP = 5;
const bossSpawnY = br => br.y + br.h - 1 - BOSS_SPAWN_GAP;
function generateBoss() {
  map = Array.from({ length: H }, () => new Uint8Array(W));
  roomOf = Array.from({ length: H }, () => new Int8Array(W).fill(-1));
  rooms = [{ x: 21, y: 27, w: 7, h: 7 }, { x: 13, y: 2, w: 22, h: 16 }];
  rooms.forEach((r, id) => { for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) { map[y][x] = FLOOR; roomOf[y][x] = id; } });
  for (let y = BOSS_DOOR.y + 1; y < rooms[0].y; y++) map[y][BOSS_DOOR.x] = FLOOR;   // 準備用の通路（8マス）
  map[BOSS_DOOR.y][BOSS_DOOR.x] = DOOR;
}

function carve(x, y) { if (map[y][x] === WALL) map[y][x] = FLOOR; }

function corridor(a, b) {
  if (a.r === b.r) { // 横につなぐ（a が左）
    const ay = grnd(a.y, a.y + a.h - 1), by = grnd(b.y, b.y + b.h - 1);
    const sx = a.x + a.w, ex = b.x - 1, mx = grnd(sx, ex);
    for (let x = sx; x <= mx; x++) carve(x, ay);
    for (let y = Math.min(ay, by); y <= Math.max(ay, by); y++) carve(mx, y);
    for (let x = mx; x <= ex; x++) carve(x, by);
  } else { // 縦につなぐ（a が上）
    const ax = grnd(a.x, a.x + a.w - 1), bx = grnd(b.x, b.x + b.w - 1);
    const sy = a.y + a.h, ey = b.y - 1, my = grnd(sy, ey);
    for (let y = sy; y <= my; y++) carve(ax, y);
    for (let x = Math.min(ax, bx); x <= Math.max(ax, bx); x++) carve(x, my);
    for (let y = my; y <= ey; y++) carve(bx, y);
  }
}

function randomInRoom(i) {
  const r = rooms[i];
  for (let t = 0; t < 50; t++) {
    const x = grnd(r.x, r.x + r.w - 1), y = grnd(r.y, r.y + r.h - 1);
    if (plainFloor(x, y) && !occupied(x, y) && !(stairs && stairs.x === x && stairs.y === y)) return { x, y };
  }
  return null;
}

// ===== 視界：部屋にいれば部屋全体、通路なら周囲1マス =====
function computeVis() {
  vis = new Set();
  const rid = roomOf[player.y][player.x];
  if (rid >= 0 && !isSpecial('dark')) {               // 暗闇のフロアでは部屋の中も通路と同じ見え方（events.js）
    const r = rooms[rid];
    for (let y = r.y - 1; y <= r.y + r.h; y++) for (let x = r.x - 1; x <= r.x + r.w; x++) if (inb(x, y)) vis.add(idx(x, y));
  } else {
    for (let dy = -CORRIDOR_VIEW; dy <= CORRIDOR_VIEW; dy++) for (let dx = -CORRIDOR_VIEW; dx <= CORRIDOR_VIEW; dx++) {
      const x = player.x + dx, y = player.y + dy; if (inb(x, y)) vis.add(idx(x, y));
    }
  }
  vis.forEach(k => seen.add(k));
  senseTraps();                                         // 罠察知・見透かし（events.js）
}
