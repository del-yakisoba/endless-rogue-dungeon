// Endless Rogue Dungeon — マップ生成と視界
// 各ファイルは index.html の順に読み込まれ、トップレベルの宣言を共有する（ビルド不要）

// ===== マップ生成 =====
// ふつうの階：区画（2×2〜4×3）に部屋を置き、全域木＋α本の通路でつなぐ。区画の一部は「部屋のない通路の交差点」や「2区画ぶんの大きな部屋」になる。
//   部屋の形は四角のほか、柱・中島（ぐるっと回れる）・十字・L字・角丸。森林は崩れた形の部屋が多い。沼地は壁の中を水路が走る。
// まれに特別な構造の階（大部屋・迷路・輪っか）になり、降りたときに知らせる。洞窟・火山はたいてい自然の洞窟（部屋の区切りなし・周囲5マスが見える）。
// どの形でも、歩ける床はすべてつながっている（地形を置いたあとにも確かめる）。
// 部屋は rooms[i] = { x, y, w, h（外枠）, cells（部屋の中の、ふつうの床のマス番号の一覧） }。部屋のマスは roomOf に部屋の番号が入る（通路は -1）。
const LAYOUT_SPECIALS = {
  bigroom: { name: '大部屋',       col: '#ffd36b', intro: 'このフロアはひとつの大部屋だ！' },
  maze:    { name: '迷路',         col: '#9fd88a', intro: 'このフロアは入り組んだ迷路になっている……' },
  ring:    { name: '輪っかのフロア', col: '#8fd0ff', intro: '部屋が輪のようにつながっている……' },
};
const LAYOUT_SPECIAL_FROM = 4, LAYOUT_SPECIAL_CHANCE = 0.06;   // B4F から、6%で特別な構造（3種は同じ確率）
const CAVE_VIEW = 5;                                           // 自然の洞窟での視界（周囲何マス）
const CAVE_CHANCE = { 5: 0.7, 6: 0.5 };                        // バイオーム番号 → 自然の洞窟になる確率（洞窟・火山）
const BIOME_FOREST = 1, BIOME_SWAMP = 2;
// 区画の分け方（列×行、重み）
const GRIDS = [[3, 3, 5], [4, 3, 2], [2, 2, 1], [3, 2, 1], [2, 3, 1]];
let layout = { kind: 'rooms' };                                // kind: rooms／bigroom／maze／ring／cave。view＝視界の半径（洞窟）
let dbgNextLayout = null;                                      // デバッグ：次の階の構造を指定

function resetMap() {
  map = Array.from({ length: H }, () => new Uint8Array(W));
  roomOf = Array.from({ length: H }, () => new Int8Array(W).fill(-1));
  rooms = [];
}
function pickLayout() {
  const bi = biomeIndex(floor);
  if (dbgNextLayout) { const k = dbgNextLayout; dbgNextLayout = null; return k; }
  const sp = genRand(), spk = genRand(), cave = genRand();    // 先に引いておく
  if (floor >= LAYOUT_SPECIAL_FROM && sp < LAYOUT_SPECIAL_CHANCE) { const ks = Object.keys(LAYOUT_SPECIALS); return ks[Math.floor(spk * ks.length)]; }
  if (cave < (CAVE_CHANCE[bi] || 0)) return 'cave';
  return bi === BIOME_FOREST ? 'forest' : bi === BIOME_SWAMP ? 'swamp' : 'rooms';
}

function generate() {
  let kind = pickLayout();
  for (let tries = 0; ; tries++) {
    resetMap();
    if (tries >= 4) kind = 'rooms';                            // 洞窟がうまくできないときは、ふつうの部屋に
    let ok = true;
    if (kind === 'cave') ok = buildCave();
    else if (kind === 'maze') buildMaze();
    else if (kind === 'bigroom') buildBigRoom();
    else buildRooms(kind);
    if (ok && allConnected()) break;
  }
  layout = { kind: kind === 'forest' || kind === 'swamp' ? 'rooms' : kind, biome: kind };
  if (kind === 'cave') layout.view = CAVE_VIEW;
  if (LAYOUT_SPECIALS[kind]) layout.special = kind;
  finishRooms(false);                                          // 外枠（地形を置く前の形で）
  if (kind !== 'maze') addTerrain();                           // 部屋の中の池（terrain.js）
  if (kind === 'swamp') addRivers(grnd(1, 2));                 // 沼地の水路（壁の中だけ）
  addWallTerrain();                                            // 壁の一部を水・溶岩に（terrain.js）
  finishRooms(true);                                           // 部屋の床の一覧（地形を除く）
}

// 部屋の外枠と床の一覧を roomOf から作り直す。cellsOnly のときは cells だけ
function finishRooms(cellsOnly) {
  let n = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) n = Math.max(n, roomOf[y][x] + 1);
  if (!cellsOnly) rooms = Array.from({ length: n }, (_, id) => ({ id, x: W, y: H, w: 0, h: 0, cells: [] }));
  rooms.forEach(r => { r.cells = []; });
  const x1 = rooms.map(() => -1), y1 = rooms.map(() => -1);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const id = roomOf[y][x]; if (id < 0) continue;
    const r = rooms[id];
    if (!cellsOnly) { r.x = Math.min(r.x, x); r.y = Math.min(r.y, y); x1[id] = Math.max(x1[id], x); y1[id] = Math.max(y1[id], y); }
    if (map[y][x] === FLOOR) r.cells.push(idx(x, y));
  }
  if (!cellsOnly) rooms.forEach((r, id) => { r.w = x1[id] - r.x + 1; r.h = y1[id] - r.y + 1; });
}
// 部屋の床から1マス（形が四角でない部屋もあるので、床の一覧から選ぶ）
function roomTile(r, pick = grnd) {
  if (!r.cells || !r.cells.length) return { x: r.x, y: r.y };
  const k = r.cells[pick(0, r.cells.length - 1)];
  return { x: k % W, y: Math.floor(k / W) };
}

// 歩ける床（床・氷）がすべてつながっているか
const passable = m => m === FLOOR || m === ICE || m === DOOR;
function allConnected() {
  let total = 0, start = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (passable(map[y][x])) { total++; if (start < 0) start = idx(x, y); }
  if (start < 0) return false;
  const seenC = new Uint8Array(W * H), st = [start]; seenC[start] = 1; let n = 0;
  while (st.length) {
    const k = st.pop(); n++;
    const x = k % W, y = Math.floor(k / W);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (!inb(nx, ny) || !passable(map[ny][nx])) continue;
      const nk = idx(nx, ny); if (seenC[nk]) continue;
      seenC[nk] = 1; st.push(nk);
    }
  }
  return n === total;
}

function carve(x, y) { if (map[y][x] === WALL) map[y][x] = FLOOR; }
function fillRoom(id, x, y, w, h) {
  for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) { map[yy][xx] = FLOOR; roomOf[yy][xx] = id; }
}
function cutTile(x, y) { map[y][x] = WALL; roomOf[y][x] = -1; }

// ===== 区画に部屋（ふつう・森林・沼地・輪っか） =====
function buildRooms(kind) {
  const ring = kind === 'ring';
  let SC = 3, SR = 3;
  if (!ring) {
    let roll = grnd(0, GRIDS.reduce((a, g) => a + g[2], 0) - 1);
    for (const g of GRIDS) { if ((roll -= g[2]) < 0) { [SC, SR] = g; break; } }
  }
  const sw = Math.floor(W / SC), sh = Math.floor(H / SR), n = SC * SR;
  const group = Array.from({ length: n }, (_, i) => i);       // 区画 → まとまりの代表（大きな部屋は2区画で1つ）
  const junc = new Array(n).fill(false), skip = new Array(n).fill(false);
  if (ring) skip[4] = true;                                    // 輪っか：まん中の区画は使わない
  if (!ring && n >= 6) {
    for (let m = grnd(0, 9) < 4 ? (grnd(0, 3) === 0 ? 2 : 1) : 0; m > 0; m--) {   // 2区画をつないだ大きな部屋（0〜2個）
      const c = grnd(0, n - 1), right = grnd(0, 1) === 0;
      const nb = right ? (c % SC < SC - 1 ? c + 1 : -1) : (c + SC < n ? c + SC : -1);
      if (nb < 0 || group[c] !== c || group[nb] !== nb || group.some((g, i) => (i !== c && g === c) || (i !== nb && g === nb))) continue;
      group[nb] = c;
    }
    const roomsLeft = () => group.filter((g, i) => g === i && !junc[i]).length;
    for (const c of gshuffle([...Array(n).keys()])) {          // 部屋のない区画（通路の交差点）
      if (group[c] !== c || group.some((g, i) => i !== c && g === c)) continue;
      if (roomsLeft() > 4 && grnd(0, 99) < 15) junc[c] = true;
    }
  }
  // まとまりごとに部屋（または交差点）を置く
  const node = {};
  let nextId = 0;
  for (let c = 0; c < n; c++) {
    if (group[c] !== c || skip[c]) continue;
    const mem = [...Array(n).keys()].filter(i => group[i] === c);
    const c0 = Math.min(...mem.map(i => i % SC)), c1 = Math.max(...mem.map(i => i % SC));
    const r0 = Math.min(...mem.map(i => Math.floor(i / SC))), r1 = Math.max(...mem.map(i => Math.floor(i / SC)));
    const X0 = c0 * sw, Y0 = r0 * sh, SW = (c1 - c0 + 1) * sw, SH = (r1 - r0 + 1) * sh;
    if (junc[c]) {
      const x = X0 + grnd(3, SW - 4), y = Y0 + grnd(3, SH - 4);
      map[y][x] = FLOOR;
      node[c] = { x, y, w: 1, h: 1, junc: true };
      continue;
    }
    const big = mem.length > 1;
    const w = grnd(big && c1 > c0 ? Math.floor(SW * 0.5) : 4, SW - 4), h = grnd(big && r1 > r0 ? Math.floor(SH * 0.5) : 3, SH - 4);
    const x = X0 + grnd(2, SW - w - 2), y = Y0 + grnd(2, SH - h - 2);
    const id = nextId++;
    fillRoom(id, x, y, w, h);
    shapeRoom(x, y, w, h, kind === 'forest');
    node[c] = { x, y, w, h, id };
  }
  // 隣りあうまとまりのペア（左右なら h、上下なら v。a が左・上）
  const edges = [], key = new Set();
  for (let c = 0; c < n; c++) for (const [nb, dir] of [[c % SC < SC - 1 ? c + 1 : -1, 'h'], [c + SC < n ? c + SC : -1, 'v']]) {
    if (nb < 0 || skip[c] || skip[nb]) continue;
    const a = group[c], b = group[nb];
    if (a === b) continue;
    const k = Math.min(a, b) + ',' + Math.max(a, b);
    if (key.has(k)) continue;
    key.add(k); edges.push([a, b, dir]);
  }
  let used;
  if (ring) used = edges;                                      // 輪っか：外周の8部屋を1周だけつなぐ
  else {
    const ids = Object.keys(node).map(Number);
    const visited = new Set([ids[grnd(0, ids.length - 1)]]);
    used = [];
    while (visited.size < ids.length) {
      const cand = edges.filter(([a, b]) => visited.has(a) !== visited.has(b));
      const e = cand[grnd(0, cand.length - 1)];
      used.push(e); visited.add(e[0]); visited.add(e[1]);
    }
    const rest = gshuffle(edges.filter(e => !used.includes(e)));
    used.push(...rest.slice(0, n >= 12 ? 3 : 2));             // ループを作る
  }
  used.forEach(([a, b, dir]) => corridor(node[a], node[b], dir));
}

// 部屋の形を変える（四角のまま・柱・中島・十字・L字・角丸・崩れた形）
function shapeRoom(x, y, w, h, forest) {
  const opts = [['rect', forest ? 1 : 6]];
  if (w >= 6 && h >= 5) opts.push(['round', 2], ['L', forest ? 1 : 2]);
  if (w >= 7 && h >= 5) opts.push(['pillar', forest ? 1 : 2]);
  if (w >= 8 && h >= 6) opts.push(['island', 1]);
  if (w >= 7 && h >= 7) opts.push(['cross', 1]);
  if (forest && w >= 5 && h >= 4) opts.push(['blob', 8]);
  let roll = grnd(0, opts.reduce((a, o) => a + o[1], 0) - 1), shape = 'rect';
  for (const [k, wt] of opts) { if ((roll -= wt) < 0) { shape = k; break; } }
  const corners = k => {                                       // 4つの角を三角に削る（k＝削る大きさ）
    for (let dy = 0; dy < k; dy++) for (let dx = 0; dx + dy < k; dx++) {
      cutTile(x + dx, y + dy); cutTile(x + w - 1 - dx, y + dy); cutTile(x + dx, y + h - 1 - dy); cutTile(x + w - 1 - dx, y + h - 1 - dy);
    }
  };
  if (shape === 'round') corners(w >= 8 && h >= 7 ? 2 : 1);
  else if (shape === 'pillar') {
    const step = grnd(2, 3);
    for (let yy = y + 2; yy <= y + h - 3; yy += 2) for (let xx = x + 2; xx <= x + w - 3; xx += step) cutTile(xx, yy);
  } else if (shape === 'island') {
    for (let yy = y + 2; yy <= y + h - 3; yy++) for (let xx = x + 2; xx <= x + w - 3; xx++) cutTile(xx, yy);
  } else if (shape === 'cross') {
    const cw = grnd(2, Math.floor(w / 3)), ch = grnd(2, Math.floor(h / 3));
    for (let dy = 0; dy < ch; dy++) for (let dx = 0; dx < cw; dx++) {
      cutTile(x + dx, y + dy); cutTile(x + w - 1 - dx, y + dy); cutTile(x + dx, y + h - 1 - dy); cutTile(x + w - 1 - dx, y + h - 1 - dy);
    }
  } else if (shape === 'L') {
    const cw = grnd(Math.floor(w / 3), Math.floor(w / 2)), ch = grnd(Math.floor(h / 3), Math.floor(h / 2)), q = grnd(0, 3);
    for (let dy = 0; dy < ch; dy++) for (let dx = 0; dx < cw; dx++) cutTile(q & 1 ? x + w - 1 - dx : x + dx, q & 2 ? y + h - 1 - dy : y + dy);
  } else if (shape === 'blob') {
    corners(grnd(2, 3));
    // 外周を少しずつ欠けさせる（2〜4マスのくぼみ）。内側は残すので部屋はつながったまま
    const ringT = [];
    for (let xx = x + 1; xx < x + w - 1; xx++) ringT.push([xx, y, 1, 0], [xx, y + h - 1, 1, 0]);
    for (let yy = y + 1; yy < y + h - 1; yy++) ringT.push([x, yy, 0, 1], [x + w - 1, yy, 0, 1]);
    for (const [xx, yy, ax, ay] of ringT) {
      if (roomOf[yy][xx] < 0 || grnd(0, 99) >= 12) continue;
      for (let k = grnd(2, 4), i = 0; i < k; i++) {
        const tx = xx + ax * i, ty = yy + ay * i;
        if (tx > x && tx < x + w - 1 && ty > y && ty < y + h - 1) break;  // 内側には入らない
        if (tx < x || ty < y || tx >= x + w || ty >= y + h) break;
        cutTile(tx, ty);
      }
    }
  }
}

// 部屋（または交差点）のその辺にある床のマス
function exitTile(nd, side) {
  if (nd.junc) return { x: nd.x, y: nd.y };
  const cand = [];
  if (side === 'R' || side === 'L') {
    for (let y = nd.y; y < nd.y + nd.h; y++) {
      const xs = []; for (let x = nd.x; x < nd.x + nd.w; x++) if (roomOf[y][x] === nd.id) xs.push(x);
      if (xs.length) cand.push({ x: side === 'R' ? Math.max(...xs) : Math.min(...xs), y });
    }
  } else {
    for (let x = nd.x; x < nd.x + nd.w; x++) {
      const ys = []; for (let y = nd.y; y < nd.y + nd.h; y++) if (roomOf[y][x] === nd.id) ys.push(y);
      if (ys.length) cand.push({ x, y: side === 'B' ? Math.max(...ys) : Math.min(...ys) });
    }
  }
  return cand[grnd(0, cand.length - 1)];
}
function corridor(a, b, dir) {
  if (dir === 'h') { // 横につなぐ（a が左）
    const pa = exitTile(a, 'R'), pb = exitTile(b, 'L');
    const mx = grnd(a.x + a.w, b.x - 1);
    for (let x = pa.x + 1; x <= mx; x++) carve(x, pa.y);
    for (let y = Math.min(pa.y, pb.y); y <= Math.max(pa.y, pb.y); y++) carve(mx, y);
    for (let x = mx; x < pb.x; x++) carve(x, pb.y);
  } else { // 縦につなぐ（a が上）
    const pa = exitTile(a, 'B'), pb = exitTile(b, 'T');
    const my = grnd(a.y + a.h, b.y - 1);
    for (let y = pa.y + 1; y <= my; y++) carve(pa.x, y);
    for (let x = Math.min(pa.x, pb.x); x <= Math.max(pa.x, pb.x); x++) carve(x, my);
    for (let y = my; y < pb.y; y++) carve(pb.x, y);
  }
}

// ===== 大部屋：マップいっぱいの部屋1つ。ときどき柱が立つ =====
function buildBigRoom() {
  fillRoom(0, 2, 2, W - 4, H - 4);
  if (grnd(0, 1)) for (let i = grnd(10, 22), t = 0; i > 0 && t < 300; t++) {
    const x = grnd(4, W - 5), y = grnd(4, H - 5);
    if (DIRS.some(([dx, dy]) => map[y + dy][x + dx] !== FLOOR)) continue;   // 柱どうしはくっつけない
    cutTile(x, y); i--;
  }
}

// ===== 迷路：マップ全体が細い通路。小さな部屋がいくつか =====
function buildMaze() {
  const cw = Math.floor((W - 1) / 2), ch = Math.floor((H - 1) / 2);   // 奇数の座標がマス
  const done = new Uint8Array(cw * ch), st = [[grnd(0, cw - 1), grnd(0, ch - 1)]];
  done[st[0][1] * cw + st[0][0]] = 1; map[st[0][1] * 2 + 1][st[0][0] * 2 + 1] = FLOOR;
  while (st.length) {
    const [cx, cy] = st[st.length - 1];
    const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => { const nx = cx + dx, ny = cy + dy; return nx >= 0 && ny >= 0 && nx < cw && ny < ch && !done[ny * cw + nx]; });
    if (!nb.length) { st.pop(); continue; }
    const [dx, dy] = nb[grnd(0, nb.length - 1)], nx = cx + dx, ny = cy + dy;
    done[ny * cw + nx] = 1;
    map[cy * 2 + 1 + dy][cx * 2 + 1 + dx] = FLOOR; map[ny * 2 + 1][nx * 2 + 1] = FLOOR;
    st.push([nx, ny]);
  }
  for (let i = 0; i < 30; i++) {                               // ところどころ壁を抜いて、行き止まりだらけにならないように
    const x = grnd(1, cw - 1) * 2, y = grnd(0, ch - 1) * 2 + 1;
    if (i % 2) map[y][x] = FLOOR; else { const yy = grnd(1, ch - 1) * 2, xx = grnd(0, cw - 1) * 2 + 1; map[yy][xx] = FLOOR; }
  }
  const placed = [];
  for (let t = 0, id = 0; id < 5 && t < 200; t++) {             // 小さな部屋（3×3 か 5×3）
    const w = grnd(0, 1) ? 5 : 3, h = 3;
    const x = grnd(0, Math.floor((W - 2 - w) / 2)) * 2 + 1, y = grnd(0, Math.floor((H - 2 - h) / 2)) * 2 + 1;
    if (x + w > W - 1 || y + h > H - 1 || placed.some(p => x < p.x + p.w + 2 && p.x < x + w + 2 && y < p.y + p.h + 2 && p.y < y + h + 2)) continue;
    fillRoom(id++, x, y, w, h); placed.push({ x, y, w, h });
  }
}

// ===== 自然の洞窟：セル・オートマトンで掘る。部屋の区切りはなく、近い床どうしを「部屋」（区域）としてまとめる =====
function buildCave() {
  let g = Array.from({ length: H }, (_, y) => Array.from({ length: W }, (_, x) => x === 0 || y === 0 || x === W - 1 || y === H - 1 || genRand() < 0.52));
  const wallsAround = (gr, x, y) => { let c = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dy) continue; const nx = x + dx, ny = y + dy; if (!inb(nx, ny) || gr[ny][nx]) c++; } return c; };
  for (let it = 0; it < 5; it++) {
    g = g.map((row, y) => row.map((_, x) => {
      if (x === 0 || y === 0 || x === W - 1 || y === H - 1) return true;
      const c = wallsAround(g, x, y);
      return it < 2 ? (c >= 5 || c <= 2) : c >= 5;            // はじめは広すぎる空間に柱を立て、そのあと整える
    }));
  }
  // いちばん大きい、つながった床だけ残す
  const comp = new Int16Array(W * H).fill(-1); let best = -1, bestN = 0, cid = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (g[y][x] || comp[idx(x, y)] >= 0) continue;
    let cnt = 0; const st = [idx(x, y)]; comp[idx(x, y)] = cid;
    while (st.length) {
      const k = st.pop(); cnt++;
      const kx = k % W, ky = Math.floor(k / W);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = kx + dx, ny = ky + dy;
        if (!inb(nx, ny) || g[ny][nx] || comp[idx(nx, ny)] >= 0) continue;
        comp[idx(nx, ny)] = cid; st.push(idx(nx, ny));
      }
    }
    if (cnt > bestN) { bestN = cnt; best = cid; }
    cid++;
  }
  if (bestN < W * H * 0.25) return false;
  const tiles = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (comp[idx(x, y)] === best) { map[y][x] = FLOOR; tiles.push(idx(x, y)); }
  // 区域：離れた点をいくつか選び、近いほうの区域に分ける（敵の湧き・モンスターハウス・アイテムの置き場所に使う）
  const K = Math.max(5, Math.min(9, Math.floor(bestN / 90)));
  const seeds = [];
  for (let t = 0; seeds.length < K && t < 400; t++) {
    const k = tiles[grnd(0, tiles.length - 1)], x = k % W, y = Math.floor(k / W);
    if (seeds.every(s => cheb(s % W, Math.floor(s / W), x, y) >= (t < 300 ? 8 : 4))) seeds.push(k);
  }
  const q = [];
  seeds.forEach((k, i) => { roomOf[Math.floor(k / W)][k % W] = i; q.push(k); });
  for (let h = 0; h < q.length; h++) {
    const k = q[h], x = k % W, y = Math.floor(k / W), id = roomOf[y][x];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (!inb(nx, ny) || map[ny][nx] !== FLOOR || roomOf[ny][nx] >= 0) continue;
      roomOf[ny][nx] = id; q.push(idx(nx, ny));
    }
  }
  return true;
}

// ===== 沼地の水路：壁の中を曲がりくねって流れる（通路と交わるところは浅瀬で、歩いて渡れる） =====
function addRivers(n) {
  for (let k = 0; k < n; k++) {
    const horiz = grnd(0, 1) === 0, len = horiz ? W : H, span = horiz ? H : W;
    let q = grnd(Math.floor(span * 0.25), Math.floor(span * 0.75)), wide = grnd(0, 1);
    for (let p = 1; p < len - 1; p++) {
      const r = grnd(0, 9);
      if (r < 2) q--; else if (r < 4) q++;
      q = Math.max(2, Math.min(span - 3, q));
      if (grnd(0, 19) === 0) wide = 1 - wide;
      for (let d = 0; d <= wide; d++) {
        const x = horiz ? p : q + d, y = horiz ? q + d : p;
        if (x > 0 && y > 0 && x < W - 1 && y < H - 1 && map[y][x] === WALL) map[y][x] = WATER;
      }
    }
  }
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
  layout = { kind: 'boss' };
  rooms.forEach(r => { r.cells = []; for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) r.cells.push(idx(x, y)); });
}

// 大部屋・迷路・輪っかに降りたときの知らせ（特殊フロアと同じ枠つきのログ）
function announceLayout() {
  const s = LAYOUT_SPECIALS[layout.special]; if (!s) return;
  addLog(`<span class="log-special" style="--c:${s.col}">${s.intro}</span>`);
  if (!(floorEvent && floorEvent.special)) { eventBanner(s.name, s.col); sfx('omen'); }
}
function debugNextLayout(k) {
  dbgNextLayout = k; hideOverlay(); cancelWalk();
  let f = floor + 1; while (isReturnFloor(f)) f++;
  floor = f; enterFloor();
}

function randomInRoom(i) {
  const r = rooms[i];
  for (let t = 0; t < 50; t++) {
    const { x, y } = roomTile(r);
    if (plainFloor(x, y) && !occupied(x, y) && !(stairs && stairs.x === x && stairs.y === y)) return { x, y };
  }
  return null;
}

// ===== 視界：部屋にいれば部屋全体、通路なら周囲2マス、自然の洞窟なら周囲5マス（丸く） =====
function computeVis() {
  vis = new Set();
  const rid = roomOf[player.y][player.x], dark = isSpecial('dark');
  if (layout.view && !dark) {
    const R = layout.view;
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      const x = player.x + dx, y = player.y + dy;
      if (inb(x, y) && dx * dx + dy * dy <= R * R + R) vis.add(idx(x, y));
    }
  } else if (rid >= 0 && !dark) {               // 暗闇のフロアでは部屋の中も通路と同じ見え方（events.js）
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
