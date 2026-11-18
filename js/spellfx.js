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
const ICE_N = 3, ICE_GAP = 90, ICE_MS_PER_TILE = 50;
const ICE_APPEAR = 140, ICE_HOVER = 200;                                  // 旅人のまわりに現れるまで・とどまる時間（ms）
// 1本の氷を (x, y) に描く（ang の向き、a＝濃さ）
function drawShard(x, y, ang, a = 1) {
  const c = Math.cos(ang), s = Math.sin(ang);
  for (const [px, py, col] of ICE_SHARD) cdot(x, y, px * c - py * s, px * s + py * c, col, a);
}
// (sx, sy)＝旅人 →(ex, ey) へ3本。まず旅人のまわり（左・上・右）に現れて一瞬とどまり、少しずつずれて飛ぶ。着いたら砕ける
function fxIceShards(sx, sy, ex, ey, hits) {
  const ang = Math.atan2(ey - sy, ex - sx), c = Math.cos(ang), s = Math.sin(ang);
  const spots = [[-s * 0.5, c * 0.5], [-c * 0.55, -s * 0.55 - 0.1], [s * 0.5, -c * 0.5]];   // 進む向きの左・背中側・右（三角に並ぶ）
  for (let k = 0; k < ICE_N; k++) {
    const ox = sx + spots[k][0], oy = sy + spots[k][1];
    const wait = ICE_APPEAR + ICE_HOVER + k * ICE_GAP;
    // 現れて、とどまる（ふわっと上下に揺れる）
    addCfx({ delay: k * 40, dur: wait - k * 40, draw(p, t) {
      const a = Math.min(1, t / ICE_APPEAR), bob = Math.sin(t / 70) * 0.6;
      drawShard(ox, oy, ang, a);
      if (t < ICE_APPEAR + 60) for (const [gx, gy] of [[-4, -4], [5, -2], [-2, 5]]) cdot(ox, oy, gx * (1.6 - a), gy * (1.6 - a) + bob, '#ffffff', 1 - a * 0.6);   // 現れるときのきらめき
    } });
    // 飛ぶ
    const dist = Math.max(0.6, Math.hypot(ex - ox, ey - oy)), ms = ICE_MS_PER_TILE * dist;
    addCfx({ delay: wait, dur: ms, draw(p) {
      const q = p * 0.7 + p * p * 0.3;                                   // 出だしはゆっくり、だんだん加速する
      const x = ox + (ex - ox) * q, y = oy + (ey - oy) * q;
      drawShard(x, y, ang);
      for (let n = 1; n <= 4; n++) cdot(x, y, -(8 + n * 3) * c, -(8 + n * 3) * s, '#c8f0ff', 0.6 - n * 0.12);   // 冷気の尾
    }, end() { fxIceBreak(ex, ey, ang); } });
  }
  const last = ICE_APPEAR + ICE_HOVER + ICE_N * ICE_GAP + ICE_MS_PER_TILE * Math.hypot(ex - sx, ey - sy);
  hits.slice(1).forEach((e, k) => addCfx({ delay: last + k * 40, dur: 10, draw() {}, end() { fxIceBreak(e.x + 0.5, e.y + 0.5, ang); } }));   // 貫通の2体目以降も砕ける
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
const VINE_UP = 0.68;                                                   // 1マスのうち地面の上に出ている割合（残りは地面の下を進む）
// (sx, sy)→(ex, ey) へ蔦が弧を連ねて進む。target がいれば、着いたら地面から蔦が這い上がる
function fxVine(sx, sy, ex, ey, target) {
  const dist = Math.max(0.6, Math.hypot(ex - sx, ey - sy)), ms = VINE_MS_PER_TILE * dist;
  const ux = (ex - sx) / dist, uy = (ey - sy) / dist, gy = 0.3;          // gy：地面の高さ（マスの中心から少し下）
  const ground = d => [sx + ux * d, sy + uy * d + gy];
  // 弧の高さ（d の位置）：1つの弧の中で 0→頂上→0。少しとがらせて ^ に近づける
  const arc = d => { const u = (d % VINE_HOP) / VINE_HOP; return u > VINE_UP ? null : VINE_ARC * Math.pow(Math.sin(u / VINE_UP * Math.PI), 0.75); };   // null＝地面の下
  const life = ms + 450;
  addCfx({ dur: life, draw(p, t) {
    const head = Math.min(dist, dist * t / ms);
    const fade = t > ms ? 1 - (t - ms) / 450 : 1;
    // 地面の出入り口（土）
    const holes = []; for (let d = 0; d <= head + 0.001; d += VINE_HOP) { holes.push(d); if (d + VINE_HOP * VINE_UP <= head) holes.push(d + VINE_HOP * VINE_UP); }
    for (const d of holes) {
      const [x, y] = ground(d);
      for (const [px, py, c] of [[-2, 1, VINE.dirt], [-1, 1, VINE.dirt2], [0, 1, VINE.dirt], [1, 1, VINE.dirt2], [2, 1, VINE.dirt], [-1, 2, VINE.dirt], [1, 2, VINE.dirt]]) cdot(x, y, px, py, c, fade);
    }
    // 弧（先端までのぶん）。太さは5ドット：上から明るい・中・中・暗い・暗い
    for (let d = 0; d < head; d += 0.025) {
      const h = arc(d); if (h == null) continue;                          // 地面の下を進んでいる
      const [x, y] = ground(d);
      cdot(x, y, 0, -h - 2, VINE.light, fade); cdot(x, y, 0, -h - 1, VINE.mid, fade); cdot(x, y, 0, -h, VINE.mid, fade);
      cdot(x, y, 0, -h + 1, VINE.dark, fade); cdot(x, y, 0, -h + 2, VINE.dark, fade * 0.7);
    }
    // 弧の頂上の葉（通り過ぎた弧だけ）
    for (let d = VINE_HOP * VINE_UP / 2; d < head; d += VINE_HOP) {
      const [x, y] = ground(d), h = arc(d);
      for (const [px, py] of [[-3, -3], [-2, -4], [-1, -4], [2, -4], [3, -4], [3, -3]]) cdot(x, y, px, -h + py, VINE.leaf, fade);
    }
    // 先端：少し明るく
    if (t < ms && arc(head) != null) { const [x, y] = ground(head), h = arc(head); cdot(x, y, 1, -h - 1, VINE.leaf); cdot(x, y, 1, -h, VINE.light); }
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

// ===== 火球：飛んだ後の地面が少し燃え、演出が終わると元に戻る =====
const FIRE_COL = ['#fff2b0', '#ffd060', '#ff9a30', '#e05a18', '#8a2a00'];
const FIRE_STEP = 0.36, FIRE_AFTER = 1000, FIRE_FADE = 350;
const FIRE_LEAN = 4, FIRE_LEAN_MS = 260;                                 // 燃え始めは火の玉の飛んだ向きに傾き（先端のずれ・ドット）、この時間で真上に戻る                // 炎の間隔（マス）、着いてから燃え続ける時間・消えていく時間（ms）
// (sx, sy)→(ex, ey) を flightMs かけて火の玉が飛ぶ。通った所から順に小さな炎が立つ
function fxFireTrail(sx, sy, ex, ey, flightMs) {
  const dist = Math.hypot(ex - sx, ey - sy); if (dist < 0.3) return;
  const flames = [];
  // 奥行き：進む向きと直角に、奥と手前の2列に散らす（横に撃つと上下に広がる）。奥の炎は少し小さく暗く
  const ux = (ex - sx) / dist, uy = (ey - sy) / dist, nx = -uy, ny = ux;
  for (let d = 0.35; d < dist - 0.1; d += FIRE_STEP) {
    const k = d / dist;
    for (const side of [-1, 1]) {
      const w = side * (0.1 + Math.random() * 0.1);                      // 列の中心からのずれ（マス）
      const x = sx + (ex - sx) * k + nx * w + ux * (Math.random() - 0.5) * 0.12;
      const y = sy + (ey - sy) * k + ny * w + 0.3;                       // 地面（マスの中心より少し下）
      flames.push({ x, y, at: flightMs * k + (side > 0 ? 0 : 25), ox: 0, back: y < sy + (ey - sy) * k + 0.3 - 0.01,
                    h: (y < sy + (ey - sy) * k + 0.29 ? 5 : 7) + Math.floor(Math.random() * 4), ph: Math.random() * 6 });
    }
  }
  flames.sort((a, b) => a.y - b.y);                                       // 奥（画面の上）から描いて、手前を上に重ねる
  const dur = flightMs + FIRE_AFTER;
  addCfx({ dur, draw(p, t) {
    const out = t > dur - FIRE_FADE ? (dur - t) / FIRE_FADE : 1;          // 最後に消えていく
    for (const f of flames) {
      if (t < f.at) continue;
      const grow = Math.min(1, (t - f.at) / 90);
      const lk = 1 - Math.min(1, (t - f.at) / FIRE_LEAN_MS), lean = FIRE_LEAN * lk * lk * ux;   // 火の玉に引っぱられて傾き、すぐ真上に戻る
      const h = Math.max(1, Math.round(f.h * grow * (0.75 + 0.25 * Math.sin(t / 55 + f.ph)) * out));   // ゆらめく
      // 焦げた地面
      for (const px of [-3, -2, -1, 0, 1, 2, 3]) cdot(f.x, f.y, f.ox + px, 1, '#3a1a0a', 0.55 * out);
      // 炎（下ほど赤く、上ほど明るい。先が左右に揺れる）
      for (let j = 0; j < h; j++) {
        const w = j < h * 0.35 ? 2 : j < h - 2 ? 1 : 0, sway = j >= h - 2 ? Math.round(Math.sin(t / 70 + f.ph + j)) : 0;
        const col = FIRE_COL[Math.min(4, Math.max(0, 3 - Math.floor(j / Math.max(1, h) * 4)))];
        const lx = Math.round(lean * j / Math.max(1, h - 1));             // 上ほど大きく傾く
        for (let px = -w; px <= w; px++) cdot(f.x, f.y, f.ox + px + sway + lx, -j, j === h - 1 ? FIRE_COL[0] : col, out * (f.back ? 0.8 : 1));
      }
    }
  } });
}
