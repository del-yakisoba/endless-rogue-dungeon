// Endless Rogue Dungeon — 状態異常（旅人と敵の両方）
// 各ファイルは index.html の順に読み込まれ、トップレベルの宣言を共有する（ビルド不要）
//
// 状態は 対象.sts = { 種類: 残りターン } に持つ（旅人は player.sts、敵は e.sts）
// 動けない系（足止め・時間停止・石化）は短く：足止め・時間停止は0〜2ターン、旅人の石化は1〜3ターン
// 鈍足は「動ける→動けない→動ける→動けない」で治る（4ターン）
// 敵が旅人に状態異常をかけるのは B26F（25階のボスの次）から

const STATUS = {
  stun:   { name: '足止め',   ch: '止', col: '#e9a33e' },
  slow:   { name: '鈍足',     ch: '鈍', col: '#7fb0e0' },
  conf:   { name: '混乱',     ch: '混', col: '#d99ae0' },
  fear:   { name: '恐怖',     ch: '怖', col: '#b0a0ff' },
  poison: { name: '毒',       ch: '毒', col: '#7ac35a' },
  stone:  { name: '石化',     ch: '石', col: '#a8a39a' },
  stop:   { name: '時間停止', ch: '時', col: '#8fd0ff' },
  haste:  { name: '加速',     ch: '速', col: '#4cc3a0', good: true },
  // 属性魔法で敵にかかる状態（spells.js）
  burn:   { name: '燃焼',     ch: '燃', col: '#ff7a3a' },
  freeze: { name: '凍結',     ch: '凍', col: '#9fe6ff' },
  wet:    { name: '濡れ',     ch: '濡', col: '#5aa8ff' },
};
const ELEM_STS = { fire: 'burn', ice: 'freeze', water: 'wet', rock: 'stone' };   // 属性ごとの状態異常（その属性の魔神には効かない）
const BOSS_HALF_STS = ['stun', 'stop', 'slow', 'freeze'];                         // ボスにかかる確率が半分になる、動けない系
const STATUS_FROM_FLOOR = 26;                       // 敵の状態異常はここから
const SLOW_TURNS = 4;
const stsOf = t => (t.sts = t.sts || {});
const hasSts = (t, k) => ((t && t.sts && t.sts[k]) || 0) > 0;
const statusDuration = k => ({ stun: rnd(0, 2), stop: rnd(0, 2), slow: SLOW_TURNS, conf: rnd(3, 5), fear: 3, poison: rnd(5, 10), stone: rnd(1, 3) }[k] || 0);
const blocksMove = t => hasSts(t, 'stun') || hasSts(t, 'stop') || hasSts(t, 'stone') || hasSts(t, 'freeze') || (hasSts(t, 'slow') && t.sts.slow % 2 === 1);

// ===== 敵にかける（旅人のスキルなど） =====
// 石化は、かかったらその場で石になって倒れる（経験値なし）。ボスは石化しない
function inflictEnemy(e, k, turns = statusDuration(k), label = '') {
  if (!e || !enemies.includes(e) || e.hp <= 0) return false;
  if (k === 'stone') {
    if (e.boss) return false;
    enemies.splice(enemies.indexOf(e), 1);
    addLog(`${label}${e.name}は石になった！`); popup(e.x, e.y, '石化', STATUS.stone.col); sfx('broke');
    return true;
  }
  if (k === 'fear' && e.boss) return false;                                     // ボスは逃げない
  if (e.elem && ELEM_STS[e.elem] === k) {                                       // 魔神は名前の属性の状態異常にかからない
    if (seenBy(e)) addLog(`${label}${e.name}に${STATUS[k].name}は効かない。`);
    return false;
  }
  if (e.boss && BOSS_HALF_STS.includes(k) && !chance(0.5)) {                     // ボスは動けない系にかかりにくい（半分）
    if (seenBy(e)) addLog(`${label}${e.name}は${STATUS[k].name}をはねのけた。`);
    return false;
  }
  const s = stsOf(e);
  if (k === 'stun' || k === 'stop') { if (turns <= 0) { if (seenBy(e)) addLog(`${e.name}はすぐに動き出した。`); return false; } }
  s[k] = Math.max(s[k] || 0, turns);
  if (seenBy(e)) { addLog(`${label}${e.name}は${STATUS[k].name}になった。`); popup(e.x, e.y, STATUS[k].name, STATUS[k].col); }
  return true;
}

// ===== 旅人にかける（敵の技） =====
// 耐性系のスキル：心頭滅却（全部-3%）・不動（足止め・鈍足-15%）・明鏡止水（混乱-15%）・石の心（石化-15%、石化しても1ターンで治る）
// 早期回復（続くターン-1）・浄化（5%ですぐ治る）・反射（10%で同じ状態異常を返す）
function resistChance(k) {
  let r = 0.03 * R('c_rs1');
  if (k === 'stun' || k === 'slow') r += 0.15 * R('c_rs3a');
  if (k === 'conf') r += 0.15 * R('c_rs3b');
  if (k === 'stone') r += 0.15 * R('c_rs5a');
  r += fxResist(k);                                                             // 装備の耐毒・不動・明鏡（gearfx.js）
  return r;
}
function inflictPlayer(k, src, chanceBase = 1, force = false) {
  if (floor < STATUS_FROM_FLOOR && !force) return false;                        // 罠（force）はどの階でも
  if (!chance(chanceBase)) return false;
  if (chance(resistChance(k))) { addLog(`${STATUS[k].name}を防いだ！`); popup(player.x, player.y, 'RESIST', COL.heal); return false; }
  let turns = statusDuration(k);
  if (k === 'slow') turns = SLOW_TURNS - 2 * Math.min(1, R('c_rs2'));         // 鈍足は「動けない」が1回減る
  else turns = Math.max(0, turns - R('c_rs2'));                                 // 早期回復
  if (k === 'stone' && has('c_rs5a')) turns = 1;                                // 石の心
  if (src && chance(0.1 * R('c_rs5b'))) inflictEnemy(src, k, statusDuration(k), '反射！ ');   // 反射
  if (turns <= 0) { addLog(k === 'stun' ? 'ふらついたが、すぐに立て直した。' : `${STATUS[k].name}にはならなかった。`); return false; }
  if (chance(0.05 * R('c_rs4'))) { addLog(`浄化！ ${STATUS[k].name}がすぐに治った。`); return false; }   // 浄化
  const s = stsOf(player);
  s[k] = Math.max(s[k] || 0, turns);
  addLog(`${STATUS[k].name}になった！`); popup(player.x, player.y, STATUS[k].name, STATUS[k].col);
  interrupt = true;
  return true;
}
function curePlayer(all = true) {
  const s = stsOf(player); let n = 0;
  for (const k in s) if (s[k] > 0 && !(STATUS[k] && STATUS[k].good)) { s[k] = 0; n++; }
  return n;
}

// ===== 旅人の毎ターン（endTurn の最初に呼ぶ）。毒は少しずつ減るがHP1より下にはならない =====
function tickPlayerStatus() {
  const s = stsOf(player);
  if (s.poison > 0 && player.hp > 1) {
    const d = Math.min(player.hp - 1, Math.max(1, Math.floor(player.maxHp * 0.03)));
    player.hp -= d; popup(player.x, player.y, d, STATUS.poison.col);
  }
  for (const k in s) if (s[k] > 0) { s[k]--; if (s[k] === 0 && !STATUS[k].good && k !== 'slow') addLog(`${STATUS[k].name}が治った。`); }
}
// 敵の番の後、旅人が動けない（足止め・石化・鈍足の休み）なら、自動でターンを進める
function playerBlocked() { return blocksMove(player); }
let autoPassT = 0;
function autoPassIfBlocked() {
  if (dead || player.hp <= 0 || !playerBlocked()) return false;
  const s = player.sts, k = s.stone > 0 ? 'stone' : s.stun > 0 ? 'stun' : 'slow';
  addLog(k === 'slow' ? '体が重くて動けない…' : k === 'stone' ? '石になって動けない…' : '動けない！');
  clearTimeout(autoPassT);
  autoPassT = setTimeout(() => { if (!dead && !paused && player.hp > 0) endTurn(false); }, ENEMY_ATTACK_MS ? 350 : 0);
  return true;
}
// 混乱：移動・攻撃の方向がでたらめになる
const confDir = (dx, dy) => hasSts(player, 'conf') ? DIRS[rnd(0, 7)] : [dx, dy];
// 恐怖：攻撃できない
function fearBlocks() { if (!hasSts(player, 'fear')) return false; addLog('怖くて攻撃できない！'); popup(player.x, player.y, '恐怖', STATUS.fear.col); return true; }

// ===== 敵の番の最初に呼ぶ。動けなければ true（その番は何もしない） =====
function enemyStatusTurn(e) {
  const s = e.sts; if (!s) return false;
  if (s.poison > 0) {
    const d = Math.max(1, Math.floor(e.maxHp * 0.05));
    e.hp -= d; if (seenBy(e)) popup(e.x, e.y, d, STATUS.poison.col);
    if (e.hp <= 0) { killEnemy(e, `${e.name}は毒で`); return true; }
  }
  if (s.burn > 0) {                                                              // 燃焼（火球）：毎ターン火球のダメージの25%＋延焼（最大HPの割合にするとボスに強すぎるので）
    const d = Math.max(1, Math.round(spellBase('fire', 0.25 + 0.1 * R('e_fi4')) * elemMul(e, 'fire')));   // 火の弱点・耐性も効く
    e.hp -= d; if (seenBy(e)) { popup(e.x, e.y, d, STATUS.burn.col); fxBurn(e); }
    if (e.hp <= 0) { killEnemy(e, `${e.name}は燃え尽きた。`); return true; }
  }
  const blocked = blocksMove(e);
  for (const k in s) if (s[k] > 0) s[k]--;
  return blocked;
}
// 恐怖の敵：旅人から離れる方へ1歩
function fleeStep(e) {
  let best = null, bd = cheb(e.x, e.y, player.x, player.y);
  for (const [dx, dy] of DIRS) {
    const nx = e.x + dx, ny = e.y + dy;
    if (!canStepE(e, e.x, e.y, dx, dy) || occupied(nx, ny)) continue;
    const d = cheb(nx, ny, player.x, player.y) + 0.01 * Math.hypot(nx - player.x, ny - player.y);
    if (d > bd) { bd = d; best = [dx, dy]; }
  }
  if (best) { e.x += best[0]; e.y += best[1]; slideOnIce(e, best[0], best[1]); }
}
// 混乱の敵：でたらめな方向へ。そこに旅人がいれば殴り、別の敵がいればその敵を殴る
function confusedStep(e) {
  const [dx, dy] = DIRS[rnd(0, 7)], nx = e.x + dx, ny = e.y + dy;
  if (nx === player.x && ny === player.y && canStep(e.x, e.y, dx, dy)) return 'attack';
  const o = enemyAt(nx, ny);
  if (o) {
    const d = calcDamage(eAtk(e), eDef(o));
    o.hp -= d; if (seenBy(o)) { popup(o.x, o.y, d, COL.fg); addLog(`${e.name}は混乱して${o.name}を攻撃した！ ${d}のダメージ。`); }
    if (o.hp <= 0) { enemies.splice(enemies.indexOf(o), 1); if (seenBy(o)) addLog(`${o.name}は倒れた。`); dropLoot(o); }
    return;
  }
  if (canStepE(e, e.x, e.y, dx, dy) && !occupied(nx, ny)) { e.x = nx; e.y = ny; slideOnIce(e, dx, dy); }
}

// ===== 表示：敵の頭上に小さな字、旅人は上のバーに =====
function drawEnemyStatus(e, px, py, ts) {
  const s = e.sts; if (!s) return;
  const ks = Object.keys(s).filter(k => s[k] > 0); if (!ks.length) return;
  const sz = Math.max(11, Math.round(ts * 0.34));
  ctx.save(); ctx.font = `${sz}px DotGothic16, sans-serif`; ctx.textBaseline = 'top';
  ks.slice(0, 3).forEach((k, i) => {
    const x = px + i * (sz + 1), y = py - sz * 0.25;
    ctx.fillStyle = 'rgba(0,0,0,0.75)'; ctx.fillRect(x, y, sz, sz);
    ctx.fillStyle = STATUS[k].col; ctx.fillText(STATUS[k].ch, x, y);
  });
  ctx.restore();
}
function renderPlayerStatus() {
  const el = document.getElementById('stsBar'); if (!el || !player) return;
  const s = player.sts || {}, ks = Object.keys(s).filter(k => s[k] > 0 && STATUS[k]);
  el.hidden = !ks.length;
  el.innerHTML = ks.map(k => `<span class="sts" style="--c:${STATUS[k].col}">${STATUS[k].name} ${k === 'slow' ? Math.ceil(s[k] / 2) + '回' : s[k]}</span>`).join('');
}

// ===== 階に降りたときのスキル：雄叫び（見えている敵を足止め）・加速（最初の数ターン2回行動） =====
function floorStartSkills() {
  if (has('w_int3a')) {
    const p = Math.min(1, 0.4 + 0.3 * (R('w_int3a') - 1)), vs = visibleEnemies().filter(e => !e.boss || e.awake);
    if (vs.length) { addLog('雄叫び！'); vs.forEach(e => { if (chance(p)) inflictEnemy(e, 'stun', statusDuration('stun')); }); }
  }
  if (has('m_tm3a')) { stsOf(player).haste = 2 * (3 + 2 * (R('m_tm3a') - 1)); addLog('加速！ 体が軽い。'); }
  takeFloorSnap();
}

// ===== 巻き戻し：倒れたとき、その階に降りた直後まで戻る（1回の挑戦で1度） =====
let floorSnap = null;                       // 階に降りた直後の状態（中断セーブにも入れる）
function takeFloorSnap() { try { floorSnap = JSON.stringify(snapshotRun()); } catch (_) { floorSnap = null; } }
function tryRewind() {
  if (!has('m_tm5b') || player.rewindUsed || !floorSnap) return false;
  const snap = floorSnap, d = JSON.parse(snap);
  d.player.rewindUsed = true;
  dead = false;
  applyRunData(d); floorSnap = snap;
  sfx('warp'); addLog(`巻き戻し！ B${floor}F に降りた直後まで時が戻った。`); popup(player.x, player.y, '巻き戻し', COL.accent);
  draw(); saveRun();
  return true;
}

// ===== 手動で発動するスキル：一喝・時間停止（技パネルから使う。1ターン経過） =====
const ACTIVE_SKILLS = {
  w_int5a: { name: '一喝', cd: () => Math.max(5, 20 - 3 * (R('w_int5a') - 1)), desc: '隣の敵全員を1マス押し返し、1ターン動けなくする' },
  m_tm5a: { name: '時間停止', cd: () => Math.max(20, 60 - 10 * (R('m_tm5a') - 1)), desc: '見えている敵が2ターン止まる' },
};
const activeReady = id => has(id) && !((player.cd || {})[id] > 0);
function useActive(id) {
  if (!activeReady(id)) return false;
  player.cd = player.cd || {}; player.cd[id] = ACTIVE_SKILLS[id].cd();
  if (id === 'w_int5a') {
    const adj = DIRS.map(([dx, dy]) => enemyAt(player.x + dx, player.y + dy)).filter(Boolean);
    addLog(adj.length ? '一喝！' : '一喝！ しかし周りに敵はいなかった。'); sfx('wave');
    for (const e of adj) {
      const px = Math.sign(e.x - player.x), py = Math.sign(e.y - player.y);
      if (canStep(e.x, e.y, px, py) && !occupied(e.x + px, e.y + py)) { e.x += px; e.y += py; slideOnIce(e, px, py); }
      inflictEnemy(e, 'stun', 1);
    }
  } else if (id === 'm_tm5a') {
    const vs = visibleEnemies();
    addLog(vs.length ? '時間停止！ 時が止まった。' : '時間停止！ しかし見える敵はいなかった。'); sfx('warp');
    vs.forEach(e => inflictEnemy(e, 'stop', 2));
  }
  return true;
}
