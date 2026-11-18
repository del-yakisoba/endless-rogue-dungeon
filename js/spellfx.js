// Endless Rogue Dungeon — 手描きの魔法エフェクト（pixelfx の素材では表せない形のもの）
// 各ファイルは index.html の順に読み込まれ、トップレベルの宣言を共有する（ビルド不要）
// ・1マス＝24ドットの大きさで、ドットを直接描く（位置はマス座標。カメラが動いてもついてくる）
// ・render.js の draw から drawSpellFx を呼ぶ（ドット絵エフェクトの後、画面の暗さフィルターの前）
// ・氷の矢：鋭い氷が3本、少しずつずれて飛ぶ／茨：緑の蔦が地面を跳ねるように進み、当たった敵に地面から蔦が這い上がる

let cfxList = [];
// o：{ dur：長さms, delay：遅らせるms, draw(k, t)：k＝0→1 の進み具合, end()：終わったとき }
function addCfx(o) {
  o.t0 = performance.now() + (o.delay || 0);
  cfxList.push(o);
  moveAnimUntil = Math.max(moveAnimUntil, o.t0 + o.dur + 60);           // その間は描き続ける（render.js の fxLoop）
  playerFxUntil = Math.max(playerFxUntil, o.t0 + Math.min(o.dur, 500)); // 敵の攻撃は演出が落ち着いてから（enemy.js）
  if (!fxRaf) fxRaf = requestAnimationFrame(fxLoop);
}
function drawSpellFx() {
  if (!cfxList.length || !view) return;
  const now = performance.now();
  for (const o of cfxList) {
    const t = now - o.t0; if (t < 0) continue;
    if (t >= o.dur) { o.dead = true; if (o.end) o.end(); continue; }
    o.draw(t / o.dur, t);
  }
  cfxList = cfxList.filter(o => !o.dead);
}
// マス座標 (x, y) から (px, py) ドットずらした所に、1ドットを描く
function cdot(x, y, px, py, col, a = 1) {
  const u = view.ts / 24;
  ctx.globalAlpha = a; ctx.fillStyle = col;
  ctx.fillRect(Math.round(view.ox + x * view.ts + px * u), Math.round(view.oy + y * view.ts + py * u), Math.ceil(u), Math.ceil(u));
  ctx.globalAlpha = 1;
}

// ===== 氷の矢 =====
// 1本の氷（先が+x向き）：[x, y, 色]
const ICE_SHARD = (() => {
  const out = [], C = { tip: '#ffffff', core: '#d6f6ff', edge: '#8fd8f4', dark: '#3f9ccc' };
  for (let x = -7; x <= 7; x++) out.push([x, 0, x >= 5 ? C.tip : C.core]);
  for (let x = -6; x <= 4; x++) { out.push([x, -1, x >= 2 ? C.core : C.edge]); out.push([x, 1, C.dark]); }
  for (let x = -5; x <= 1; x++) { out.push([x, -2, C.edge]); out.push([x, 2, C.dark]); }
  for (let x = -4; x <= -2; x++) { out.push([x, -3, C.edge]); out.push([x, 3, C.dark]); }
  return out;
})();
const ICE_N = 3, ICE_GAP = 90, ICE_MS_PER_TILE = 80;
// (sx, sy)→(ex, ey) へ3本。hits＝当たる敵（貫通なら複数）。着いたら砕ける
function fxIceShards(sx, sy, ex, ey, hits) {
  const ang = Math.atan2(ey - sy, ex - sx), c = Math.cos(ang), s = Math.sin(ang);
  const dist = Math.max(0.6, Math.hypot(ex - sx, ey - sy)), ms = ICE_MS_PER_TILE * dist;
  for (let k = 0; k < ICE_N; k++) {
    const off = [0, -0.22, 0.22][k];                                          // 横にずらす（真ん中・左・右）
    addCfx({ delay: k * ICE_GAP, dur: ms, draw(p) {
      const q = 1 - (1 - p) * (1 - p) * 0.3;                             // ほんの少し加速して見える
      const side = off * (1 - p * 0.7);                                  // 着くころには寄っていく
      const x = sx + (ex - sx) * q - s * side, y = sy + (ey - sy) * q + c * side;
      for (const [px, py, col] of ICE_SHARD) cdot(x, y, px * c - py * s, px * s + py * c, col);
      for (let n = 1; n <= 4; n++) cdot(x, y, -(8 + n * 3) * c, -(8 + n * 3) * s, '#c8f0ff', 0.6 - n * 0.12);   // 冷気の尾
    }, end() { fxIceBreak(ex, ey, ang); } });
  }
  hits.slice(1).forEach((e, k) => addCfx({ delay: ICE_N * ICE_GAP + k * 40, dur: 10, draw() {}, end() { fxIceBreak(e.x + 0.5, e.y + 0.5, ang); } }));   // 貫通の2体目以降も砕ける
}
// 砕ける：氷の粒が前の方へ散る
function fxIceBreak(x, y, ang) {
  const bits = Array.from({ length: 9 }, (_, n) => ({ a: ang + (n / 8 - 0.5) * 2.6 + (Math.random() - 0.5) * 0.4, v: 9 + Math.random() * 8, col: n % 3 ? '#d6f6ff' : '#ffffff' }));
  addCfx({ dur: 320, draw(p) {
    for (const b of bits) { const r = b.v * p, bx = Math.cos(b.a) * r, by = Math.sin(b.a) * r - 3 * p; cdot(x, y, bx, by, b.col, 1 - p); cdot(x, y, bx + 1, by, b.col, (1 - p) * 0.8); cdot(x, y, bx, by + 1, '#8fd8f4', (1 - p) * 0.8); }
  } });
}

// ===== 茨 =====
const VINE = { dark: '#1d5a22', mid: '#2f8a34', light: '#62b84a', leaf: '#9ad86a' };
const VINE_MS_PER_TILE = 85, VINE_HOP = 0.8;                             // 進む速さ、跳ねる間隔（マス）
// (sx, sy)→(ex, ey) へ蔦が跳ねながら進む。target がいれば、着いたら地面から蔦が這い上がる
function fxVine(sx, sy, ex, ey, target) {
  const dist = Math.max(0.6, Math.hypot(ex - sx, ey - sy)), ms = VINE_MS_PER_TILE * dist;
  const ux = (ex - sx) / dist, uy = (ey - sy) / dist, nx = -uy, ny = ux;
  const gy = 0.32;                                                        // 地面の高さ（マスの中心から少し下）
  const at = d => {                                                      // 進んだ距離 d の地面の位置（左右にうねる）
    const w = Math.sin(d / VINE_HOP * Math.PI) * 0.12;
    return [sx + ux * d + nx * w, sy + uy * d + ny * w + gy];
  };
  const life = ms + 420;
  addCfx({ dur: life, draw(p, t) {
    const head = Math.min(dist, dist * t / ms);
    const fade = t > ms ? 1 - (t - ms) / 420 : 1;
    // 通った跡：地面のうねる蔦（後ろほど細く薄く）
    for (let d = 0; d < head; d += 0.04) {
      const [x, y] = at(d), back = (head - d) / dist;
      const va = fade * (1 - back * 0.4);                                  // 太さ5ドット：上から明るい・中・中・暗い・影
      cdot(x, y, 0, -2, VINE.light, va); cdot(x, y, 0, -1, VINE.mid, va); cdot(x, y, 0, 0, VINE.mid, va);
      cdot(x, y, 0, 1, VINE.dark, va); cdot(x, y, 0, 2, VINE.dark, va * 0.6);
    }
    // 跳ねて着いた所：小さな葉
    for (let d = VINE_HOP; d < head; d += VINE_HOP) {
      const [x, y] = at(d);
      cdot(x, y, -2, -3, VINE.leaf, fade); cdot(x, y, -1, -3, VINE.leaf, fade); cdot(x, y, 1, -4, VINE.light, fade); cdot(x, y, 2, -3, VINE.leaf, fade); cdot(x, y, 3, -3, VINE.leaf, fade);
    }
    // 先端：水切りの石のように、地面から跳ねて弧を描く（跳ねるほど低く）
    if (t < ms) {
      const [x, y] = at(head), ph = (head % VINE_HOP) / VINE_HOP, hop = Math.sin(ph * Math.PI) * (11 - 6 * head / dist);
      for (let n = 0; n < 6; n++) { const hx = -ux * n * 1.5, hy = -hop * (1 - n * 0.15); cdot(x, y, hx, hy - 1, VINE.light); cdot(x, y, hx, hy, n ? VINE.mid : VINE.leaf); cdot(x, y, hx, hy + 1, VINE.mid); cdot(x, y, hx, hy + 2, VINE.dark); }
      cdot(x, y, 1, -hop - 1, VINE.leaf); cdot(x, y, -1, -hop - 2, VINE.leaf);
    }
  }, end() {} });
  if (target) addCfx({ delay: ms - 20, dur: 950, draw(p) { drawVineWrap(target.x + 0.5, target.y + 0.5, p); } });
}
// 地面から3本の蔦が敵に這い上がり、からみついて、消える
function drawVineWrap(x, y, p) {
  const grow = Math.min(1, p / 0.35), a = p < 0.7 ? 1 : 1 - (p - 0.7) / 0.3;
  for (const [bx, ph] of [[-6, 0], [0, 2.1], [6, 4.2]]) {
    const h = Math.round(18 * grow);
    for (let j = 0; j <= h; j++) {
      const sx = bx + Math.round(Math.sin(j * 0.55 + ph) * 3 * (bx === 0 ? 1.4 : 1));   // ぐるぐる巻きつく
      const py = 10 - j;
      cdot(x, y, sx - 1, py, VINE.light, a);                               // 太さ3ドット
      cdot(x, y, sx, py, j % 5 === 0 ? VINE.light : VINE.mid, a);
      cdot(x, y, sx + 1, py, VINE.dark, a);
      if (j % 5 === 3) { cdot(x, y, sx - 2, py - 1, VINE.leaf, a); cdot(x, y, sx - 3, py - 1, VINE.leaf, a); cdot(x, y, sx - 3, py - 2, VINE.leaf, a); }
    }
  }
  if (grow >= 1) for (const [lx, ly] of [[-8, 9], [8, 9], [-3, 11], [4, 11]]) cdot(x, y, lx, ly, VINE.dark, a);   // 根元
}
