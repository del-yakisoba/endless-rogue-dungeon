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
// 蔦は1マスごとに地面から出て、弧を描いて、また地面に潜る（^^^^^ のように進む）
const VINE = { dark: '#1d5a22', mid: '#2f8a34', light: '#62b84a', leaf: '#9ad86a', dirt: '#5a3c22', dirt2: '#7a5432' };
const VINE_MS_PER_TILE = 95, VINE_HOP = 1, VINE_ARC = 9;                // 進む速さ、1つの弧の長さ（マス）、弧の高さ（ドット）
const VINE_HOLD = 60, VINE_SINK = 200;                                   // 弧が描き終わってから潜り始めるまで・潜りきるまでの時間（ms）
// (sx, sy)→(ex, ey) へ蔦が弧を連ねて進む。target がいれば、着いたら地面から蔦が這い上がる
function fxVine(sx, sy, ex, ey, target) {
  const dist = Math.max(0.6, Math.hypot(ex - sx, ey - sy)), ms = VINE_MS_PER_TILE * dist;
  const ux = (ex - sx) / dist, uy = (ey - sy) / dist, gy = 0.3;          // gy：地面の高さ（マスの中心から少し下）
  const ground = d => [sx + ux * d, sy + uy * d + gy];
  // 弧の高さ（d の位置）：1つの弧の中で 0→頂上→0。少しとがらせて ^ に近づける
  const arc = d => { const u = (d % VINE_HOP) / VINE_HOP; return VINE_ARC * Math.pow(Math.sin(u * Math.PI), 0.75); };
  const life = ms + 450;
  addCfx({ dur: life, draw(p, t) {
    const head = Math.min(dist, dist * t / ms);
    const fade = t > ms ? 1 - (t - ms) / 450 : 1;
    // 地面の出入り口（土）
    for (let d = 0; d <= head + 0.001; d += VINE_HOP) {
      const [x, y] = ground(d);
      for (const [px, py, c] of [[-2, 1, VINE.dirt], [-1, 1, VINE.dirt2], [0, 1, VINE.dirt], [1, 1, VINE.dirt2], [2, 1, VINE.dirt], [-1, 2, VINE.dirt], [1, 2, VINE.dirt]]) cdot(x, y, px, py, c, fade);
    }
    // 描き終わった弧から順に地面へ潜る：k＝1（出ている）→0（潜った）
    const sinkK = d => { const end = Math.min(dist, (Math.floor(d / VINE_HOP) + 1) * VINE_HOP); if (end > head + 1e-6) return 1;
      const age = t - end / dist * ms; return Math.max(0, Math.min(1, 1 - (age - VINE_HOLD) / VINE_SINK)); };
    // 弧（先端までのぶん）。太さは5ドット：上から明るい・中・中・暗い・暗い
    for (let d = 0; d < head; d += 0.025) {
      const k = sinkK(d); if (k <= 0) continue;
      const [x, y] = ground(d), h = arc(d) * k - (1 - k) * 3;             // 低くなりながら地面の下へ
      const put = (py, c, al) => { if (py <= 0.5) cdot(x, y, 0, py, c, al); };   // 地面より下は描かない（潜った部分）
      put(-h - 2, VINE.light, fade); put(-h - 1, VINE.mid, fade); put(-h, VINE.mid, fade);
      put(-h + 1, VINE.dark, fade); put(-h + 2, VINE.dark, fade * 0.7);
    }
    // 弧の頂上の葉（通り過ぎた弧だけ）
    for (let d = VINE_HOP / 2; d < head; d += VINE_HOP) {
      const k = sinkK(d); if (k <= 0.3) continue;
      const [x, y] = ground(d), h = arc(d) * k;
      for (const [px, py] of [[-3, -3], [-2, -4], [-1, -4], [2, -4], [3, -4], [3, -3]]) cdot(x, y, px, -h + py, VINE.leaf, fade);
    }
    // 先端：少し明るく
    if (t < ms) { const [x, y] = ground(head), h = arc(head); cdot(x, y, 1, -h - 1, VINE.leaf); cdot(x, y, 1, -h, VINE.light); }
  } });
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
