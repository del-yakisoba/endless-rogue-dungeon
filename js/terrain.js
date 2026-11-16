// Endless Rogue Dungeon — 地形：水・溶岩・氷
// 各ファイルは index.html の順に読み込まれ、トップレベルの宣言を共有する（ビルド不要）
//
// 水   ：入れない。投擲物（杖・技の遠距離・敵の雷）と視界は通る。飛ぶ敵は上を行ける
// 溶岩 ：入れない。投擲物と視界は通る。ターンの終わりに隣（8方向）にいると火傷でHPが減る（敵も同じ。飛ぶ敵は平気）
// 氷   ：乗れるが、乗った方向へそのまま滑り、氷でないマスか、壁・敵などの手前で止まる（1ターン）。飛ぶ敵は滑らない
//
// 地形は部屋の内側（外周1マスより内側）にだけ置くので、部屋の出入口どうしは必ず外周でつながる。
// マップの形の一部なので、シード＋階数から作り直せる（中断セーブには保存しない）。

const TERRAIN_VERSION = 1;          // 置き方を変えたら上げる（中断セーブの互換用）
const LAVA_BURN = 0.05;             // 溶岩の火傷：最大HPの5%（最低1）

// バイオームごとの、部屋に地形を置く確率（tiles.js の BIOMES と同じ順）。big＝大きめの池
const TERRAIN_BY_BIOME = [
  { water: 0.25 },                  // 草原
  { water: 0.30 },                  // 森林
  { water: 0.60, big: true },       // 沼地
  { water: 0.15 },                  // サバンナ
  { water: 0.06 },                  // 荒野
  { water: 0.20, lava: 0.10 },      // 洞窟
  { lava: 0.55 },                   // 火山
  { lava: 0.15 },                   // メサ
  {},                               // 礫砂漠
  { water: 0.08 },                  // 砂砂漠（オアシス）
  { ice: 0.65 },                    // 雪原砂漠
];

function addTerrain() {
  const cfg = TERRAIN_BY_BIOME[biomeIndex(floor)] || {};
  for (const r of rooms) {
    const ix0 = r.x + 1, iy0 = r.y + 1, iw = r.w - 2, ih = r.h - 2;
    if (iw < 3 || ih < 2) continue;
    let kind = null;
    for (const [k, t] of [['water', WATER], ['lava', LAVA], ['ice', ICE]]) {
      if (cfg[k] && genRand() < cfg[k]) { kind = t; break; }
    }
    if (kind === null) continue;
    const ice = kind === ICE;
    const maxRx = Math.max(1, Math.floor(iw / 2)), maxRy = Math.max(1, Math.floor(ih / 2));
    const rx = ice ? grnd(Math.min(2, maxRx), maxRx) : grnd(1, Math.min(cfg.big ? 4 : 3, maxRx));
    const ry = ice ? grnd(1, maxRy) : grnd(1, Math.min(cfg.big ? 3 : 2, maxRy));
    const span = (a, b) => a <= b ? grnd(a, b) : Math.floor((a + b) / 2);
    const cx = span(ix0 + rx, ix0 + iw - 1 - rx), cy = span(iy0 + ry, iy0 + ih - 1 - ry);
    for (let y = iy0; y < iy0 + ih; y++) for (let x = ix0; x < ix0 + iw; x++) {
      const d = ((x - cx) / (rx + 0.8)) ** 2 + ((y - cy) / (ry + 0.8)) ** 2;   // 少しふくらませて角ばった十字にならないように
      if (d > 1) continue;
      if (d > 0.55 && genRand() < 0.3) continue;              // ふちを少し崩して自然な形に
      map[y][x] = kind;
    }
  }
}

// 氷の上を滑る。動いたら true
function slideOnIce(ent, dx, dy) {
  if (!dx && !dy) return false;
  if (ent.fly || ent.phase) return false;
  let moved = false;
  for (let n = 0; n < 60 && inb(ent.x, ent.y) && map[ent.y][ent.x] === ICE; n++) {
    const nx = ent.x + dx, ny = ent.y + dy;
    const ok = (ent === player ? canStep(ent.x, ent.y, dx, dy) : canStepE(ent, ent.x, ent.y, dx, dy)) && !occupied(nx, ny);
    if (!ok) break;
    ent.x = nx; ent.y = ny; moved = true;
  }
  if (moved) { ent._slide = true; if (ent === player) sfx('slide'); }     // 描画：遠くまで滑ってもアニメーションでつなぐ／滑る音はプレイヤーだけ
  return moved;
}

// 溶岩の火傷（ターンの終わり）
const nearLava = (x, y) => DIRS.some(([dx, dy]) => inb(x + dx, y + dy) && map[y + dy][x + dx] === LAVA);
function lavaBurn() {
  if (player.hp > 0 && nearLava(player.x, player.y)) {
    const d = Math.max(1, Math.ceil(player.maxHp * LAVA_BURN));
    popup(player.x, player.y, d, COL.hp); fxBurn(player);
    addLog(`溶岩の熱で${d}のダメージを受けた。`);
    hurtPlayer(d);
  }
  for (const e of [...enemies]) {
    if (e.fly || e.phase || !nearLava(e.x, e.y)) continue;
    const d = Math.max(1, Math.ceil(e.maxHp * LAVA_BURN));
    e.hp -= d; popup(e.x, e.y, d, COL.fg); fxBurn(e);
    if (e.hp <= 0) killEnemy(e, '溶岩の熱で');
  }
}
