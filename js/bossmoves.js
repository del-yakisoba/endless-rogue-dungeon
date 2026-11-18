// Endless Rogue Dungeon — 魔神の魔法と技
// 各ファイルは index.html の順に読み込まれ、トップレベルの宣言を共有する（ビルド不要）
//
// 魔神（魔神の影のボス）は、元の敵の技に加えて
//   ・名前の属性の魔法（MP）：旅人の魔法と同じ形で撃つ
//   ・旅人の技を1つ（ST）：元の敵に合うもの
// を使う。ダメージはほかの敵の技と同じく旅人の防御で減る。状態異常は B26F から（inflictPlayer が判定）

// 魔法：range＝射程、mult＝倍率、line＝一直線の最初の相手（false は周り）、push＝押し流すマス、sts＝状態異常
const BOSS_SPELLS = {
  rock:    { name: '岩石落とし', mp: 12, range: 4,  mult: 1.2, line: true,  sfx: 'smash', col: '#c8a070' },
  ice:     { name: '氷の矢',     mp: 10, range: 6,  mult: 0.8, line: true,  sfx: 'bolt',  col: '#9fe6ff', sts: 'stun', p: 0.25 },   // 旅人には凍結の代わりに足止め
  water:   { name: '水流',       mp: 8,  range: 5,  mult: 0.6, line: true,  sfx: 'wave',  col: '#5aa8ff', push: 2 },
  fire:    { name: '火球',       mp: 10, range: 6,  mult: 0.8, line: true,  sfx: 'burn',  col: '#ff7a3a' },
  thunder: { name: '雷',         mp: 10, range: 10, mult: 1.0, line: true,  sfx: 'zap',   col: '#ffd84a' },
  wind:    { name: '旋風',       mp: 12, range: 2,  mult: 0.5, line: false, sfx: 'wave',  col: '#7fe0a0', push: 1 },
  wood:    { name: '茨',         mp: 10, range: 5,  mult: 0.7, line: true,  sfx: 'smash', col: '#7cc35a', sts: 'stun', p: 0.2, drain: 0.2 },
};
// 技：元の敵の種類ごと。ないときは強打
const BOSS_TECHS = {
  golem: { name: 'ぶちかまし',   st: 13, kind: 'slam', mult: 0.8 },    // 3マス吹き飛ばす。壁などにぶつかると追加ダメージ
  wolf:  { name: '突進',         st: 13, kind: 'rush', mult: 1.3 },    // 一直線2〜3マス先から踏み込んで攻撃
  frog:  { name: '飛び退き斬り', st: 10, kind: 'leap', mult: 1.0 },    // 攻撃してから1マス下がる
  raiju: { name: '突進',         st: 13, kind: 'rush', mult: 1.3 },    // 狼と同じ
};
const BOSS_TECH_DEFAULT = { name: '強打', st: 10, kind: 'smash', mult: 1.6 };
const BOSS_USES = 4.5;                        // 魔法・技をそれぞれ何回撃てるだけのMP・STを持たせるか
const BOSS_SPELL_RATE = 0.35, BOSS_TECH_RATE = 0.3;

const bossSpellOf = e => BOSS_SPELLS[e.elem] || null;
const HERO_TECH_TABLE = { smash: BOSS_TECH_DEFAULT, rush: BOSS_TECHS.wolf, slam: BOSS_TECHS.golem, leap: BOSS_TECHS.frog };   // 堕ちた旅人（bossgroup.js）
const bossTechOf = e => (e.bossTech && HERO_TECH_TABLE[e.bossTech]) || BOSS_TECHS[e.id] || BOSS_TECH_DEFAULT;

// 生まれたときに、魔法と技のぶんのMP・STを足す（giveEnemyGauge の後）
function giveBossGauge(e) {
  const sp = bossSpellOf(e), tc = bossTechOf(e);
  if (sp) { e.maxMp = (e.maxMp || 0) + Math.round(sp.mp * BOSS_USES); e.mp = e.maxMp; }
  e.maxSt = (e.maxSt || 0) + Math.round(tc.st * BOSS_USES); e.st = e.maxSt;
  return e;
}

// 魔神の番：使えたら 'zap'、使わなければ null（ふだんの動きへ）
function bossMove(e) {
  if (!e.shadow || e.small || !seenBy(e) || inWall(e)) return null;   // 影の群れの小さな影は使わない
  const dist = cheb(e.x, e.y, player.x, player.y);
  const dx = Math.sign(player.x - e.x), dy = Math.sign(player.y - e.y);
  const adjacent = dist === 1 && canStep(e.x, e.y, dx, dy);
  const tc = bossTechOf(e), sp = bossSpellOf(e);
  const canTech = (e.st || 0) >= tc.st, canSpell = sp && (e.mp || 0) >= sp.mp;
  // 隣にいるとき：技（突進以外）
  if (adjacent && canTech && tc.kind !== 'rush' && chance(BOSS_TECH_RATE)) return bossTech(e, tc, dx, dy);
  // 離れているとき：突進（狼）
  if (!adjacent && canTech && tc.kind === 'rush' && dist >= 2 && dist <= 3 && lineToPlayer(e, 3) && chance(BOSS_TECH_RATE + 0.1)) return bossTech(e, tc, dx, dy);
  // 魔法：一直線なら離れていても、周り（旋風）なら2マス以内で
  if (canSpell && !adjacent && chance(BOSS_SPELL_RATE)) {
    const ok = sp.line ? lineToPlayer(e, sp.range) : dist <= sp.range;
    if (ok) return bossSpell(e, sp, dx, dy);
  }
  if (canSpell && adjacent && !sp.line && chance(BOSS_SPELL_RATE)) return bossSpell(e, sp, dx, dy);   // 旋風は隣でも
  return null;
}

function bossSpell(e, sp, dx, dy) {
  e.mp -= sp.mp;
  sfx(sp.sfx);
  popup(e.x, e.y, sp.name, sp.col);
  const d = enemyRangedHit(e, sp.name, sp.mult, e.elem);
  if (d) {
    if (sp.drain) enemyDrain(e, d * sp.drain);
    if (sp.push && player.hp > 0) pushPlayer(dx, dy, sp.push, e, sp.line ? null : '吹き飛ばされた！');
    if (sp.sts && player.hp > 0) inflictPlayer(sp.sts, e, sp.p);
  }
  interrupt = true;
  return 'zap';
}

function bossTech(e, tc, dx, dy) {
  e.st -= tc.st;
  popup(e.x, e.y, tc.name, COL.hp);
  if (tc.kind === 'rush') {                                     // 旅人の隣まで踏み込む（最大2マス）
    sfx('rush');
    for (let n = 0; n < 2 && cheb(e.x, e.y, player.x, player.y) > 1; n++) {
      const nx = e.x + dx, ny = e.y + dy;
      if (!canStepE(e, e.x, e.y, dx, dy) || occupied(nx, ny)) break;
      e.x = nx; e.y = ny;
    }
    if (cheb(e.x, e.y, player.x, player.y) > 1) { addLog(`${e.name}の${tc.name}！ しかし届かなかった。`); interrupt = true; return 'zap'; }
  } else sfx(tc.kind === 'slam' ? 'smash' : 'blade');
  e.lunge = performance.now();
  const d = enemyRangedHit(e, tc.name, tc.mult);
  if (d && player.hp > 0) {
    if (tc.kind === 'slam') {
      const moved = pushPlayer(dx, dy, 3, e, '吹き飛ばされた！');
      if (moved < 3 && player.hp > 0) {                         // 途中でぶつかった
        const extra = Math.max(1, Math.round(d * 0.5));
        popup(player.x, player.y, extra, COL.hp); addLog(`壁に叩きつけられた！ ${extra}のダメージを受けた。`); hurtPlayer(extra);
      }
    }
  }
  if (tc.kind === 'leap') {                                     // 1マス下がる（旅人から離れる方）
    const back = DIRS.map(([sx, sy]) => [e.x + sx, e.y + sy, sx, sy])
      .filter(([nx, ny, sx, sy]) => canStepE(e, e.x, e.y, sx, sy) && !occupied(nx, ny) && cheb(nx, ny, player.x, player.y) >= 2)
      .sort((a, b) => Math.hypot(b[0] - player.x, b[1] - player.y) - Math.hypot(a[0] - player.x, a[1] - player.y))[0];
    if (back) { e.x = back[0]; e.y = back[1]; }
  }
  interrupt = true;
  return 'zap';
}

// 旅人を (dx,dy) の向きに最大 n マス押す。動けたマス数を返す
function pushPlayer(dx, dy, n, src, label) {
  let moved = 0;
  for (; moved < n; moved++) {
    const nx = player.x + dx, ny = player.y + dy;
    if (!canStep(player.x, player.y, dx, dy) || occupied(nx, ny)) break;
    player.x = nx; player.y = ny;
  }
  if (moved) { addLog(label || `${moved}マス押し流された！`); computeVis(); }
  return moved;
}

// ===== 予告つきの大技・隙・変身 =====
// 大技：力をためたターンに、次に当たるマスを赤く光らせる（render.js）。魔神の次の番に、そのマスにいれば大ダメージ
//   範囲は旅人のいた場所（風は魔神のまわり）を元に決まり、どれも1歩動けば避けられる形にしてある
// 隙：大技を撃った直後、魔神は次の番を休み、その間は受けるダメージが2倍（BIG_STAGGER_MUL）
// 変身：HPが半分を切ると、もやが膨れ上がる。大技が増え、50F以降は追いかける足も速くなる
const BIG_MULT = 1.8, BIG_STAGGER_MUL = 2;
const BIG_CHANCE = 0.2, BIG_CD = 6;                 // ふだん：使う確率・使ったあと何回の番は使わないか
const BIG_CHANCE_RAGE = 0.32, BIG_CD_RAGE = 4;      // 変身後
const BIG_LIMIT_10F = 2;                            // 10F のボスは1回の戦いで2回まで
const ring = (cx, cy, r0, r1) => { const out = []; for (let dy = -r1; dy <= r1; dy++) for (let dx = -r1; dx <= r1; dx++) { const d = Math.max(Math.abs(dx), Math.abs(dy)); if (d >= r0 && d <= r1) out.push([cx + dx, cy + dy]); } return out; };
const BIG_MOVES = {
  rock:    { name: '大落石',     tiles: (e, px, py) => { const t = [[px, py]], c = ring(px, py, 1, 2); for (let n = 0; n < 6 && c.length; n++) t.push(c.splice(rnd(0, c.length - 1), 1)[0]); return t; } },
  ice:     { name: '氷柱の嵐',   tiles: (e, px, py) => [[px, py], ...[1, 2, 3].flatMap(k => [[px + k, py], [px - k, py], [px, py + k], [px, py - k]])] },
  water:   { name: '大津波',     tiles: e => { const dx = Math.sign(player.x - e.x), dy = Math.sign(player.y - e.y), t = []; for (let k = 1; k <= 10; k++) t.push([e.x + dx * k, e.y + dy * k]); return t; } },
  wind:    { name: '暴風陣',     tiles: e => ring(e.x, e.y, 2, 3) },
  fire:    { name: '業火',       tiles: (e, px, py) => [[px, py], [px + 1, py], [px - 1, py], [px, py + 1], [px, py - 1], [px + 2, py], [px - 2, py], [px, py + 2], [px, py - 2]] },
  thunder: { name: '雷雨',       tiles: (e, px, py) => [[px, py], ...[1, 2, 3].flatMap(k => [[px + k, py + k], [px - k, py - k], [px + k, py - k], [px - k, py + k]])] },
  wood:    { name: '茨の海',     tiles: (e, px, py) => ring(px, py, 0, 2).filter(([x, y]) => (x - px + y - py) % 2 === 0) },
};
const BIG_DEFAULT = BIG_MOVES.fire;
const bigOf = e => BIG_MOVES[e.elem] || BIG_DEFAULT;
const staggerMul = e => (e && e.stagger > 0 ? BIG_STAGGER_MUL : 1);   // 隙の間に受けるダメージ（combat.js・techs.js・spells.js）

// 魔神の番の最初に呼ぶ。この番の行動を決めたら値を返す（'zap'＝見せる、'idle'＝何もしない）
function bossBigTurn(e) {
  if (!e.shadow || e.small) return null;
  if (e.phase2 && !e.enraged && e.hp <= e.maxHp / 2) {           // 変身
    e.enraged = true; if (floor >= 50) e.fast = true;
    addLog(`<span class="log-warn">${e.name}のもやが膨れ上がった！</span>`); popup(e.x, e.y, '!!', COL.hp); sfx('wave'); interrupt = true;
  }
  if (e.stagger > 0) { e.stagger--; if (seenBy(e)) popup(e.x, e.y, '隙', COL.accent); return 'idle'; }
  if (e.bigCd > 0) e.bigCd--;
  if (e.charge) {                                                 // ためていた大技を放つ
    const t = e.charge; e.charge = null;
    sfx('wave'); popup(e.x, e.y, t.name, COL.hp);
    if (t.tiles.some(([x, y]) => x === player.x && y === player.y)) {
      let d = calcDamage(eAtk(e) * BIG_MULT, effDef()); hitEl = e.elem; d = reduceDamage(d);
      popup(player.x, player.y, d, COL.hp); fxHurt(e);
      addLog(`${e.name}の${t.name}！ ${d}のダメージを受けた。`); hurtPlayer(d);
    } else addLog(`${e.name}の${t.name}！ うまくかわした。`);
    e.stagger = 1; e.bigCd = e.enraged ? BIG_CD_RAGE : BIG_CD;
    addLog(`${e.name}は体勢を崩した！（次の番まで、受けるダメージ${BIG_STAGGER_MUL}倍）`);
    interrupt = true;
    return 'zap';
  }
  const canBig = seenBy(e) && !(e.bigCd > 0) && e.bigLeft !== 0 && !inWall(e);
  if (canBig && chance(e.enraged ? BIG_CHANCE_RAGE : BIG_CHANCE)) {   // 力をためる
    const m = bigOf(e);
    const tiles = m.tiles(e, player.x, player.y).filter(([x, y]) => inb(x, y) && walkable(x, y) && !(x === e.x && y === e.y));
    if (!tiles.length) return null;
    e.charge = { name: m.name, tiles };
    if (e.bigLeft > 0) e.bigLeft--;
    addLog(`<span class="log-warn">${e.name}は力をためている……（赤いマスに大技が来る）</span>`); sfx('door'); interrupt = true;
    return 'zap';
  }
  return null;
}
// 予告のマスを描く（render.js から）
function drawBigWarn(ox, oy, ts, now) {
  const a = 0.42 + 0.14 * Math.sin(now / 120), g = Math.max(1, Math.round(ts / 24));
  for (const e of enemies) {
    if (!e.charge) continue;
    for (const [x, y] of e.charge.tiles) {
      if (!seen.has(idx(x, y))) continue;
      const px = ox + x * ts, py = oy + y * ts;
      ctx.fillStyle = `rgba(255,30,50,${a.toFixed(3)})`; ctx.fillRect(px + g, py + g, ts - g * 2, ts - g * 2);
      ctx.strokeStyle = 'rgba(255,90,100,0.95)'; ctx.lineWidth = g * 2; ctx.strokeRect(px + g * 2, py + g * 2, ts - g * 4, ts - g * 4);
    }
  }
}
