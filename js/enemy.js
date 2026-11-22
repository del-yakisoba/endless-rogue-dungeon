// Endless Rogue Dungeon — 敵の行動・装備・アイテム使用・追跡
// 各ファイルは index.html の順に読み込まれ、トップレベルの宣言を共有する（ビルド不要）

// ===== 敵の行動 =====
function stepToward(e, tx, ty) {
  let best = null, bestScore = cheb(e.x, e.y, tx, ty) + 0.01 * Math.hypot(e.x - tx, e.y - ty);
  for (const [dx, dy] of DIRS) {
    const nx = e.x + dx, ny = e.y + dy;
    if (!canStepE(e, e.x, e.y, dx, dy) || occupied(nx, ny)) continue;
    const s = cheb(nx, ny, tx, ty) + 0.01 * Math.hypot(nx - tx, ny - ty);
    if (s < bestScore) { bestScore = s; best = [nx, ny]; }
  }
  if (best) { const sx = best[0] - e.x, sy = best[1] - e.y; e.x = best[0]; e.y = best[1]; slideOnIce(e, sx, sy); return true; }
  return false;
}

function wander(e) {
  if (!e.dir || Math.random() < 0.15) e.dir = DIRS[rnd(0, 7)];
  for (let t = 0; t < 8; t++) {
    const [dx, dy] = e.dir;
    if (canStepE(e, e.x, e.y, dx, dy) && !occupied(e.x + dx, e.y + dy)) { e.x += dx; e.y += dy; slideOnIce(e, dx, dy); return; }
    e.dir = DIRS[rnd(0, 7)];
  }
}

// ===== 敵の装備 =====
const DROP_RATE = 0.12; // 装備していない敵がアイテムを落とす確率
const canWear = (e, it) => !!it.slot && (e.gear === 'all' || (e.gear === 'acc' && ACC_SLOTS.includes(it.slot)));
const wantsGear = (e, it) => canWear(e, it) && (!e.eq[it.slot] || eqPow(it) > eqPow(e.eq[it.slot]));
const wantsBag = (e, it) => !!e.uses && e.uses.includes(it.id) && e.bag.length < e.bagMax && !(it.charges === 0);
const wantsItem = (e, it) => wantsGear(e, it) || wantsBag(e, it);
function eAtk(e) {
  let m = 1 - 0.05 * (e.weak || 0);                                   // 弱体（雷が当たった敵、その階の間）
  if (seenBy(e)) m -= 0.04 * R('w_int4');                             // 王者の風格
  return Math.max(1, Math.round((e.atk + eqPow(e.eq.weapon)) * Math.max(0.2, m)));
}
function eDef(e) {
  let d = e.def + ARMOR_SLOTS.reduce((a, k) => a + eqPow(e.eq[k]), 0);
  if (seenBy(e)) d -= R('m_cu4');                                     // 呪いの目
  return Math.max(0, d);
}
const eDefVsPlayer = e => Math.max(0, Math.round(eDef(e) * (1 - 0.15 * R('w_str5b')))); // 破壊者
const eAcc = (e, k) => e.eq[k] ? Math.max(1, eqPow(e.eq[k])) : 0;
const seenBy = e => vis.has(idx(e.x, e.y));
function eWear(e, slot) {
  const it = e.eq[slot]; if (!it) return;
  if (--it.durNow <= 0) { e.eq[slot] = null; if (seenBy(e)) addLog(`${e.name}の${itemName(it)}が壊れた。`); }
}
// 近く（6マス以内）にある、使えてより強い装備
function findGear(e) {
  let best = null, bd = 7;
  for (const it of items) {
    const d = cheb(e.x, e.y, it.x, it.y);
    if (d < bd && wantsItem(e, it)) { best = it; bd = d; }
  }
  return best;
}
// 足元の装備を拾って装備する。今の装備より弱ければ拾わない。付け替えたら古い装備はその場に置く
function enemyPickUp(e) {
  const it = itemAt(e.x, e.y);
  if (!it || !wantsItem(e, it)) return;
  items.splice(items.indexOf(it), 1);
  if (!it.slot) { // 消耗品は持ち物に
    e.bag.push(it);
    if (seenBy(e)) { addLog(`${e.name}は${itemLabel(it)}を拾った！`); interrupt = true; }
    return;
  }
  const old = e.eq[it.slot];
  e.eq[it.slot] = it;
  if (old) { old.x = e.x; old.y = e.y; items.push(old); }
  if (seenBy(e)) { addLog(`${e.name}は${itemName(it)}を拾って装備した！`); interrupt = true; }
}

// 回復：HPが減ったら薬草・回復の薬を使う
function enemyHeal(e) {
  if (e.hp > e.maxHp * ENEMY_HEAL_AT) return false;
  const i = e.bag.findIndex(it => it.id === 'herb' || it.id === 'potion');
  if (i < 0) return false;
  const it = e.bag.splice(i, 1)[0];
  const h = it.id === 'potion' ? e.maxHp - e.hp : Math.min(25, e.maxHp - e.hp);
  e.hp += h;
  if (seenBy(e)) { addLog(`${e.name}は${it.name}を使った。HPが${h}回復した。`); popup(e.x, e.y, '+HP', COL.heal); interrupt = true; }
  return true;
}
// 敵が今、雷をプレイヤーに当てられる位置にいるか（予知の表示にも使う）
function canZapPlayer(e) {
  if (!e.zapper || (e.mp || 0) < ENEMY_ZAP_MP || !seenBy(e) || turn + 1 < (e.zapAt || 0)) return false;   // 次の敵の番に撃てるか
  const ddx = player.x - e.x, ddy = player.y - e.y, dist = cheb(e.x, e.y, player.x, player.y);
  if (dist < 2 || dist > 10 || !(ddx === 0 || ddy === 0 || Math.abs(ddx) === Math.abs(ddy))) return false;
  const sx = Math.sign(ddx), sy = Math.sign(ddy);
  let x = e.x, y = e.y;
  for (let n = 0; n < dist; n++) {
    if (!canShoot(x, y, sx, sy) || isDoor(x + sx, y + sy)) return false;
    x += sx; y += sy;
    if (x === player.x && y === player.y) return true;
    if (enemyAt(x, y)) return false;
  }
  return false;
}
const ENEMY_ZAP_CD = 1;   // 敵が雷を撃ったあと、次に撃てるまで休むターン数
const ENEMY_ZAP_MP = 3;   // 敵の雷の消費MP（敵のMPは自然回復しない）
// 雷の魔法（骸骨兵の一部）：プレイヤーと一直線（縦・横・斜め）に並び、間に障害物がなく、2〜10マス離れていれば撃つ
function enemyZap(e) {
  if (turn < (e.zapAt || 0)) return false;                          // 撃った次のターンは撃たない（連発で一気に削られないように）
  if (!e.zapper || (e.mp || 0) < ENEMY_ZAP_MP || !seenBy(e)) return false;
  const ddx = player.x - e.x, ddy = player.y - e.y, dist = cheb(e.x, e.y, player.x, player.y);
  if (dist < 2 || dist > 10 || !(ddx === 0 || ddy === 0 || Math.abs(ddx) === Math.abs(ddy))) return false;
  const sx = Math.sign(ddx), sy = Math.sign(ddy);
  let x = e.x, y = e.y;
  for (let n = 0; n < dist; n++) {
    if (!canShoot(x, y, sx, sy) || isDoor(x + sx, y + sy)) return false;
    x += sx; y += sy;
    if (x === player.x && y === player.y) break;
    if (enemyAt(x, y)) return false;
  }
  e.mp -= ENEMY_ZAP_MP; e.zapAt = turn + 1 + ENEMY_ZAP_CD;
  if (player.eq.anklet && Math.random() < accVal('anklet') * 0.05) {
    addLog(`${e.name}は雷を放った！　ひらりとかわした。`); sfx('miss'); popup(player.x, player.y, 'MISS', COL.heal); wear('anklet');
  } else if (dodgeBySkill()) {
    addLog(`${e.name}は雷を放った！　見切った。`); sfx('miss'); popup(player.x, player.y, 'MISS', COL.heal);
  } else if (chance(0.1 * R('m_gd5a'))) {                                       // 鏡の守り
    const d = Math.floor((18 + floor * 2) / 2);
    e.hp -= d; popup(e.x, e.y, d, COL.aim);
    if (e.hp <= 0) killEnemy(e, `鏡の守り！ 雷を跳ね返し、${e.name}に${d}のダメージ。`); else addLog(`鏡の守り！ 雷を跳ね返し、${e.name}に${d}のダメージ。`);
  } else {
    hitEl = 'thunder'; const d = reduceDamage(Math.floor((18 + floor * 2) / 2));
    popup(player.x, player.y, d, COL.aim); fxZap(player);
    addLog(`${e.name}は雷を放った！　雷が落ちて${d}のダメージを受けた。`);
    hurtPlayer(d);
  }
  interrupt = true;
  return true;
}

// 追跡：壁や角に引っかからないよう、最短経路の1歩目を求める（見つからなければ直線的に寄る）
function chaseStep(e, tx, ty) {
  const start = idx(e.x, e.y), goal = idx(tx, ty);
  const prev = new Int32Array(W * H).fill(-1); prev[start] = start;
  const q = [start];
  for (let h = 0; h < q.length; h++) {
    const k = q[h]; if (k === goal) break;
    const x = k % W, y = (k / W) | 0;
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy, nk = idx(nx, ny);
      if (prev[nk] !== -1 || !canStepE(e, x, y, dx, dy)) continue;
      if (nk !== goal && occupied(nx, ny)) continue;
      prev[nk] = k; q.push(nk);
    }
  }
  if (prev[goal] === -1) return stepToward(e, tx, ty);
  let k = goal; while (prev[k] !== start) k = prev[k];
  const nx = k % W, ny = (k / W) | 0;
  if (occupied(nx, ny)) return false;
  const sx = nx - e.x, sy = ny - e.y;
  e.x = nx; e.y = ny; slideOnIce(e, sx, sy); return true;
}

// 追いかけて1歩。狼は毎ターン、毒ガエルは1ターンおきに、もう1歩（隣に着いたらそこで止まる）
function chaseMove(e) {
  if (!chaseStep(e, player.x, player.y)) return;
  const extra = e.fast || (e.hop && (e.hopT = !e.hopT));
  if (extra && cheb(e.x, e.y, player.x, player.y) > 1) chaseStep(e, player.x, player.y);
}
// 木の精が正体を現す（このターンは動かない）
function wakeMimic(e) {
  e.dormant = false;
  if (seenBy(e)) { addLog(`木が動き出した！ ${e.name}だ！`); popup(e.x, e.y, '!', COL.hp); interrupt = true; }
}
// すり抜ける敵：壁の中から、旅人の隣の空いた床へ出る
function leaveWall(e) {
  for (const [dx, dy] of DIRS) {
    const nx = e.x + dx, ny = e.y + dy;
    if (walkable(nx, ny) && !occupied(nx, ny) && cheb(nx, ny, player.x, player.y) === 1) { e.x = nx; e.y = ny; return true; }
  }
  return false;
}

// 敵の攻撃の見せ方：殴る敵が主人公へ踏み込み（ENEMY_LUNGE_MS で当たる）、少し間をあけて次の敵へ（ENEMY_ATTACK_MS）
// 移動だけの敵はすぐ動く。ENEMY_ATTACK_MS を 0 にすると一瞬で全員が動く（ゲームスピード「一瞬」と自動テスト）
// 実際の値はメニューのゲームスピードで決まる（options.js の applyGameSpeed）
const ENEMY_LUNGE_BASE = 150, ENEMY_ATTACK_BASE = 500;
let ENEMY_LUNGE_MS = ENEMY_LUNGE_BASE, ENEMY_ATTACK_MS = ENEMY_ATTACK_BASE, ENEMY_HOLD_MUL = 1;
// 敵を1体ずつ動かす。攻撃する敵がいたら、そこで間をあけてから続きを動かし、全員が終わったら done() を呼ぶ
function enemiesAct(done = () => {}) {
  const list = enemies.slice();
  let i = 0;
  const wait = (ms, next) => {
    if (!ENEMY_ATTACK_MS || ms <= 0) { next(); return; }
    enemyBusy = true; moveAnimUntil = Math.max(moveAnimUntil, performance.now() + ms);
    if (!fxRaf) fxRaf = requestAnimationFrame(fxLoop);
    setTimeout(next, ms);
  };
  const finish = () => {
    enemyBusy = false; done();
    if (queuedSheet) { const m = queuedSheet; queuedSheet = null; if (!dead && !paused && player.hp > 0) openInv(m); }   // 演出中に押された持ち物などを開く（sheets.js）
  };
  const step = () => {
    while (i < list.length) {
      const e = list[i++];
      if (!enemies.includes(e)) continue;
      const ox = e.x, oy = e.y;
      const r = enemyTurn(e);
      if (enemies.includes(e) && (e.x !== ox || e.y !== oy)) enemyStepTrap(e);   // 罠使い（events.js）
      if (r === 'attack') {
        const hold = ENEMY_ATTACK_MS ? Math.max(0, playerFxUntil - performance.now()) * ENEMY_HOLD_MUL : 0;   // 主人公の攻撃の演出が落ち着くまで待つ
        wait(hold, () => { e.lunge = performance.now();             // 描画：主人公の方へ踏み込む
        wait(ENEMY_LUNGE_MS, () => {
          if (enemies.includes(e) && player.hp > 0) { e.tx = player.x; e.ty = player.y; enemyAttack(e); draw(); }
          if (player.hp <= 0) { finish(); return; }
          wait(ENEMY_ATTACK_MS - ENEMY_LUNGE_MS, step);
        }); });
        return;
      }
      if (r === 'zap') { draw(); if (player.hp <= 0) { finish(); return; } wait(ENEMY_ATTACK_MS, step); return; }
    }
    finish();
  };
  step();
}
// 敵1体の番。'attack'（隣から殴る。実際の攻撃は enemiesAct が少し遅らせて行う）、'zap'（雷を振った）、それ以外は移動など
function enemyTurn(e) {
  e.bag = e.bag || []; e.eq = e.eq || {};
  if (e.boss && !e.awake) { bossWaveCheck(e); return; }             // ボスはボス部屋に入るまで動かない（影の群れの遅れ組は後で起きる）
  if (e.sleep) { sleepTurn(e); return; }                            // 眠っている（モンスターハウス・静寂のフロア。events.js）
  if (e.dormant) { if (cheb(e.x, e.y, player.x, player.y) <= 1 || e.hp < e.maxHp) wakeMimic(e); return; } // 木に化けている（木の精）
  if (enemyStatusTurn(e) || !enemies.includes(e)) return;           // 状態異常：毒・足止め・時間停止・鈍足の休み（status.js）
  if (sanctTurn(e)) return;                                         // 聖域の結界（scrolls.js）
  if (hasSts(e, 'fear')) { fleeStep(e); return; }                   // 恐怖：逃げる
  if (hasSts(e, 'conf')) return confusedStep(e);                    // 混乱：でたらめに動く
  if (e.slow && (e.rest = !e.rest)) return;                        // 鈍足：1ターンおきに休む
  if (e.eq.pendant && turn % REGEN_TURNS === 0 && e.hp < e.maxHp) { e.hp = Math.min(e.maxHp, e.hp + 1 + eAcc(e, 'pendant')); eWear(e, 'pendant'); }
  if (enemyHeal(e)) return;
  const bb = bossBigTurn(e); if (bb) return bb;                      // 魔神の大技・隙・変身（bossmoves.js）
  const br = bossMove(e); if (br) return br;                         // 魔神の魔法と技（bossmoves.js）
  const tr = enemyTech(e); if (tr) return tr;                       // 敵の技（etech.js）
  if (e.shoot) { const r = archerTurn(e); if (r === 'zap') return r; if (r) { enemyPickUp(e); return; } } // ゴブリン弓兵：矢・下がる（etech.js）
  if (e.phase && inWall(e) && cheb(e.x, e.y, player.x, player.y) === 1) { leaveWall(e); return; }   // 壁の中から旅人の隣へ出てくる
  const dx = Math.sign(player.x - e.x), dy = Math.sign(player.y - e.y);
  const adjacent = cheb(e.x, e.y, player.x, player.y) === 1 && canStep(e.x, e.y, dx, dy) && !inWall(e);
  if (!adjacent && enemyZap(e)) return 'zap';
  if (adjacent) return 'attack';
  if (e.boss) { chaseMove(e); return; }                            // 目覚めたボスはどこまでも追いかける
  if (e.erratic && Math.random() < 0.4) { wander(e); enemyPickUp(e); return; } // ふらふら移動（隣にいるときは必ず攻撃）
  // 見えている間は追跡を続け、見失っても CHASE_TURNS ターンはプレイヤーの居場所に向かう
  if (seenBy(e)) e.chase = CHASE_TURNS; else if (e.chase > 0) e.chase--;
  if (e.chase > 0) {
    chaseMove(e);
  } else {
    const want = (e.gear || e.uses) ? findGear(e) : null;           // プレイヤーを追っていないときは、近くの装備を拾いに行く
    if (want) stepToward(e, want.x, want.y); else wander(e);
  }
  enemyPickUp(e);
}
