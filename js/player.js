// Endless Rogue Dungeon — プレイヤーの行動・アイテム・方向指定
// 各ファイルは index.html の順に読み込まれ、トップレベルの宣言を共有する（ビルド不要）

// ===== プレイヤーの行動 =====
let interrupt = false;
function act(dx, dy) {
  if (enemyBusy) return;                 // 敵の攻撃を見せている間は受け付けない（interrupt はそのまま残して連続移動を止める）
  interrupt = false;
  if (dead || paused) return;
  if (dx || dy) {
    if (hasSts(player, 'conf')) { [dx, dy] = confDir(dx, dy); if (!canStep(player.x, player.y, dx, dy) && !enemyAt(player.x + dx, player.y + dy)) { player.dir = [dx, dy]; addLog('混乱してよろけた。'); endTurn(false); return; } }
    player.dir = [dx, dy];           // 壁に向かって押しても向きは変わる
    const e = enemyAt(player.x + dx, player.y + dy);
    if (e && canShoot(player.x, player.y, dx, dy)) { fxSwing(dx, dy); playerAttack(e); } // 敵がいれば攻撃（1ターン消費）。水・溶岩の上を飛ぶ敵にも届く
    else if (!canStep(player.x, player.y, dx, dy)) { interrupt = true; draw(); return; }
    else if (knownTrapAt(player.x + dx, player.y + dy) && (repeatT || (walkT && !(walkTarget && walkTarget.x === player.x + dx && walkTarget.y === player.y + dy)))) { interrupt = true; addLog('罠の手前で止まった。'); draw(); return; } // 連続移動・自動移動は見つけた罠を踏まない（events.js）
    else { player.x += dx; player.y += dy; heroStepped(); if (slideOnIce(player, dx, dy)) { interrupt = true; cancelWalk(); } pickUp(); stepTrap(); }
  }
  if (!dx && !dy && has('w_def5b')) player.fortify = true; // 要塞：足踏みで次のダメージを軽減
  if (!dx && !dy && chance(0.05 * R('m_tm3b'))) { const vs = visibleEnemies(); if (vs.length) { addLog('停滞！ 時の流れが淀んだ。'); vs.forEach(e => inflictEnemy(e, 'stop', 1)); } } // 停滞
  endTurn(!!(dx || dy));
}

// 攻撃ボタン：指定方向に攻撃。敵がいなければ空振り（1ターン消費）
function attack(dx, dy) {
  if (enemyBusy) return;
  interrupt = false;
  if (dead || paused) return;
  cancelWalk();
  [dx, dy] = confDir(dx, dy);                                                   // 混乱：でたらめな方向（status.js）
  player.dir = [dx, dy];
  fxSwing(dx, dy);                                                              // 斬撃の演出（pfx.js）
  const e = enemyAt(player.x + dx, player.y + dy);
  if (e && canShoot(player.x, player.y, dx, dy)) playerAttack(e);              // 水・溶岩の上を飛ぶ敵にも届く
  else if (!disarmTrap(dx, dy)) addLog('空振りした。');                   // 罠外し（events.js）
  endTurn(false);
}

// ===== アイテム =====
const itemAt = (x, y) => items.find(it => it.x === x && it.y === y);
const sign = n => (n >= 0 ? '+' : '') + n;
const itemName = it => it.slot ? `${it.name}${it.bonus ? sign(it.bonus) : ''}` : it.name;
const itemLabel = it => it.id === 'gold' ? it.name : it.charges != null ? `${it.name}［${it.charges}］` : it.slot ? `${itemName(it)}（耐久${it.durNow}）` : it.name;
const isEquipped = it => !!it.slot && player.eq[it.slot] === it;
const eqPow = it => it ? it.pow + it.bonus : 0;
const accVal = k => player.eq[k] ? Math.max(1, eqPow(player.eq[k])) : 0; // アクセサリーの効果量（最低1）
const R = id => (player && player.skills && player.skills.get(id)) || 0; // スキルのランク（未習得は0）
const has = id => R(id) > 0;
const chance = p => p > 0 && Math.random() < p;
const armorCount = () => ARMOR_SLOTS.filter(k => player.eq[k]).length;
function effAtk() {
  const w = player.eq.weapon, sh = player.eq.shield;
  let a = player.atk + 2 * R('w_str1');
  if (w) {
    a += eqPow(w) + R('w_str4');                                               // 武器の達人
    if (!sh && has('w_tec3b')) a += Math.floor(eqPow(w) * 0.2 * R('w_tec3b'));   // 両手持ち
  }
  if (sh && has('w_tec3a')) a += Math.floor(eqPow(sh) * 0.25 * R('w_tec3a'));    // 盾殴り
  let m = 1 + 0.1 * R('w_fur4');                                                 // 捨て身
  if (has('w_fur3a')) m += Math.floor((1 - player.hp / player.maxHp) * 10) * 0.02 * R('w_fur3a'); // 狂化
  return Math.round(a * m);
}
function effDef() {
  let d = player.def + ARMOR_SLOTS.reduce((a, k) => a + eqPow(player.eq[k]), 0) + 2 * R('w_def1') + Math.floor(0.5 * R('w_def3b') * armorCount());
  if (has('w_fur4')) d = Math.floor(d / 2);                                      // 捨て身
  return d;
}
const invMax = () => INV_MAX + 2 * R('c_ex3a');
const staffKept = () => has('m_mp3a') || has('m_mp5b');                         // 命を削る・秘術があれば、回数0の杖も残る                                  // 収納上手

function makeItem(typeId, rng) {
  const t = ITEM_TYPES.find(t => t.id === typeId);
  const it = { ...t };
  if (t.id === 'thunder') it.charges = rng(3, 5);
  if (t.id === 'book') {
    it.tech = TECH_IDS[rng(0, TECH_IDS.length - 1)];
    const tt = TECHS[it.tech];
    it.name = `技の書：${tt.name}`;
    it.desc = `読むと技「${tt.name}」を覚える。もう覚えていれば威力+10%（技の書での強化は5回まで）。${tt.desc}（コスト${tt.cost}）。覚えられる技は4つまで（忘れることはできない）。`;
  }
  if (t.slot) {
    const [lo, hi] = bonusRange(floor);
    it.bonus = rng(lo, hi);
    it.durMax = it.durNow = rng(t.dur[0], t.dur[1]);
  }
  return it;
}

// 杖を手に入れたときの回数ボーナス（同じ杖には1回だけ）
// 手に入れたときのボーナス（同じアイテムには1回ずつ）。充填はランクが上がった分だけ追加で入る
function boostStaff(it) {
  if (it.slot && has('c_ex3b') && !it.appraised) { it.bonus += R('c_ex3b'); it.appraised = true; }   // 目利き
  if (it.charges == null) return;
  const add = R('m_th2') - (it.chargeBoost || 0);                                                     // 充填
  if (add > 0) { it.charges += add; it.chargeBoost = R('m_th2'); }
}

function pickUp() {
  const it = itemAt(player.x, player.y);
  if (!it) return;
  interrupt = true; // 連続移動・自動移動はアイテムの上で止まる
  if (it.id === 'gold') {                                                        // ゴールドは持ち物を使わない
    items.splice(items.indexOf(it), 1); player.gold += it.amount;
    addLog(`${it.amount}ゴールドを拾った。（所持 ${player.gold}G）`); popup(player.x, player.y, '+' + it.amount + 'G', COL.acc); sfx('coin');
    return;
  }
  if (it.id === 'heart') {                                                       // 大きなハート（ボスの後）：その場で全快
    items.splice(items.indexOf(it), 1);
    player.hp = player.maxHp; player.st = player.maxSt; player.mp = player.maxMp; curePlayer();
    addLog('大きなハートを手に入れた。HP・スタミナ・魔力が全回復した！'); startHeartAnim(player.x, player.y); fxHeal('big');
    bossHeartStory();                                                            // 初めて拾ったときだけストーリー（story.js）
    return;
  }
  if (player.inv.length >= invMax()) { addLog(`${itemLabel(it)}がある。持ち物がいっぱいだ。`); return; }
  items.splice(items.indexOf(it), 1);
  delete it.x; delete it.y;
  boostStaff(it);
  player.inv.push(it);
  addLog(`${itemLabel(it)}を拾った。`); sfx('pickup');
}

function useItem(i) {
  const it = player.inv[i];
  let consumed = true;
  if (it.slot) {
    consumed = false;
    if (isEquipped(it)) { player.eq[it.slot] = null; addLog(`${itemName(it)}を外した。`); }
    else {
      const prev = player.eq[it.slot];
      player.eq[it.slot] = it; sfx('equip');
      addLog(prev ? `${itemName(prev)}を外して、${itemName(it)}を装備した。` : `${itemName(it)}を装備した。`);
    }
  } else if (it.id === 'ether') {
    const a = restoreGauge('st', 10), b = restoreGauge('mp', 10);
    addLog(`気力の水を飲んだ。スタミナが${a}、魔力が${b}回復した。`); popup(player.x, player.y, '+ST/MP', COL.heal); fxHeal('stmp');
  } else if (it.id === 'elixir') {
    player.maxSt += 2; player.st = player.maxSt; player.maxMp += 2; player.mp = player.maxMp;
    addLog('気力の秘薬を飲んだ。スタミナと魔力が全回復し、最大値がそれぞれ2上がった。'); popup(player.x, player.y, '+ST/MP', COL.heal); fxHeal('stmp');
  } else if (it.id === 'book') {
    const tt = TECHS[it.tech];
    if (player.techs.includes(it.tech)) {                                         // 覚えている技なら強化（最大5回）
      player.techBook = player.techBook || {};
      const n = player.techBook[it.tech] || 0;
      if (n >= BOOK_BOOST_MAX) { consumed = false; addLog(`「${tt.name}」は技の書でこれ以上強化できない。`); }
      else { player.techBook[it.tech] = n + 1; addLog(`技の書を読んだ。「${tt.name}」の威力が上がった！（+${Math.round((techBoost(it.tech) - 1) * 100)}%）`); }
    }
    else if (player.techs.length >= TECH_MAX) { consumed = false; addLog(`技はもう${TECH_MAX}つ覚えている。これ以上は覚えられない。`); }
    else { player.techs.push(it.tech); addLog(`技の書を読んだ。技「${tt.name}」を覚えた！`); }
  } else if (it.id === 'herb') {
    if (player.hp >= player.maxHp) { player.maxHp++; player.hp++; addLog('薬草を飲んだ。最大HPが1上がった。'); }
    else { const h = Math.min(Math.round(25 * (1 + 0.2 * R('c_sv3a'))), player.maxHp - player.hp); player.hp += h; addLog(`薬草を飲んだ。HPが${h}回復した。`); } // 薬師
    popup(player.x, player.y, '+HP', COL.heal); fxHeal('hp');
  } else if (it.id === 'cure') {
    const n = curePlayer();
    if (n) { addLog('万能草を飲んだ。状態異常がすべて治った。'); popup(player.x, player.y, '回復', COL.heal); fxHeal('hp'); }
    else { const h = Math.min(10, player.maxHp - player.hp); player.hp += h; addLog(`万能草を飲んだ。HPが${h}回復した。`); popup(player.x, player.y, '+HP', COL.heal); fxHeal('hp'); }
  } else if (it.id === 'potion') {
    player.maxHp += 2 + Math.floor(2 * 0.2 * R('c_sv3a')); player.hp = player.maxHp;      // 薬師で最大HPの伸びも少し増える
    const cured = curePlayer();                                                  // 状態異常も治る
    addLog(`回復の薬を飲んだ。HPが全回復し、最大HPが2上がった。${cured ? '状態異常も治った。' : ''}`); popup(player.x, player.y, '+HP', COL.heal); fxHeal('big');
  } else if (it.id === 'blast') {
    const boom = () => {
      sfx('blast');
      const targets = visibleEnemies();
      addLog(targets.length ? '爆発の巻物を読んだ。部屋が爆発した！' : '爆発の巻物を読んだ。しかし何もいなかった。');
      for (const e of targets) {
        const d = aoeScale(e, Math.round(BLAST_DMG * (1 + 0.2 * R('m_mp2'))));     // 固定ダメージ（階数で伸びない。増幅で増える）。範囲攻撃に強い敵には効きにくい
        e.hp -= d; popup(e.x, e.y, d, aoeCol(e, COL.fg));
        if (e.hp <= 0) killEnemy(e);
      }
    };
    boom();
    if (chance(0.1 * R('m_mp5a')) && visibleEnemies().length) { addLog('魔力暴走！'); boom(); } // 魔力暴走
  } else if (it.id === 'warp') {
    const r = warpRoom();
    for (let t = 0; t < 50; t++) {
      const x = rnd(r.x, r.x + r.w - 1), y = rnd(r.y, r.y + r.h - 1);
      if (!occupied(x, y) && plainFloor(x, y)) { player.x = x; player.y = y; break; }
    }
    addLog('ワープの巻物を読んだ。どこかへ飛ばされた。'); sfx('warp');
    computeVis(); pickUp();
  } else if (it.id === 'trapscroll') {
    const n = traps.filter(t => !t.shown).length;
    traps.forEach(t => { t.shown = true; seen.add(idx(t.x, t.y)); });
    addLog(traps.length ? `罠探しの巻物を読んだ。このフロアの罠が見えるようになった。${n ? `（新しく${n}個）` : ''}` : '罠探しの巻物を読んだ。このフロアに罠はないようだ。'); sfx('warp');
  } else if (it.id === 'thunder') {
    consumed = false;
    let canZap = it.charges > 0;
    const hpCost = Math.max(1, 5 - (R('m_mp3a') - 1));
    if (!canZap && has('m_mp3a') && player.hp > hpCost) { player.hp -= hpCost; canZap = true; addLog(`命を削って杖を振った。（HP-${hpCost}）`); } // 命を削る
    if (!canZap) { addLog('雷の杖を振った。しかし何も起きなかった。'); }
    else {
      let power = 1;
      if (has('m_th5b') && it.charges >= 2) { it.charges--; power = 2 + 0.2 * (R('m_th5b') - 1); addLog('極大雷！'); } // 極大雷：回数をもう1使う
      if (it.charges > 0 && !chance(0.05 * R('m_mp1'))) it.charges--;              // 節約
      zap(player.dir, power);
      if (chance(0.1 * R('m_mp5a'))) { addLog('魔力暴走！'); zap(player.dir, power); } // 魔力暴走
      if (it.charges <= 0 && !staffKept()) { player.inv.splice(player.inv.indexOf(it), 1); addLog(`${it.name}は力を使い果たして砕け散った。`); sfx('broke'); } // 使い切った杖はなくなる
      if (has('m_gd5b')) { const h = 3 * R('m_gd5b'); player.hp = Math.min(player.maxHp, player.hp + h); popup(player.x, player.y, '+' + h, COL.heal); } // 生命変換
      if (chance(0.05 * R('m_tm1'))) { skipEnemyTurn = true; addLog('時の砂！　時間が止まった。'); } // 時の砂
    }
  }
  if (consumed && it.icon === 'scroll' && chance(0.1 * R('m_mp4'))) { consumed = false; addLog(`巻物の達人！ ${it.name}は消えなかった。`); } // 巻物の達人
  if (consumed) player.inv.splice(i, 1);
}

// 自分から一直線に進むマス。壁の手前か、最初の敵のマスで止まる
// pierce＝敵を貫通して壁まで進む
function rayTiles(dx, dy, max, pierce = false) {
  const out = []; let x = player.x, y = player.y;
  for (let n = 0; n < max; n++) {
    if (!canShoot(x, y, dx, dy) || isDoor(x + dx, y + dy)) break;   // 水・溶岩の上は通る。扉の向こうへは届かない
    x += dx; y += dy; out.push([x, y]);
    if (enemyAt(x, y) && !pierce) break;
  }
  return out;
}
const staffDamage = () => Math.round((18 + floor * 2) * (1 + 0.1 * R('m_th1')));
const staffRange = () => 10 + 2 * R('m_th4');                                    // 射程
// アイテムの効果範囲（方向を選ぶ間だけ表示）
const itemRange = (it, dx, dy) => it.id === 'thunder' ? rayTiles(dx, dy, staffRange(), has('m_th3a')) : [[player.x + dx, player.y + dy]];

// 雷を1回落とす：貫く雷・連鎖雷・落雷・弱体・吸収・死の宣告を含む
function zap(dir, power) {
  const [dx, dy] = dir;
  const ray = rayTiles(dx, dy, staffRange(), has('m_th3a'));
  sfx('zap');
  const hits = ray.map(([x, y]) => enemyAt(x, y)).filter(Boolean);
  if (!hits.length) addLog('雷の杖を振った。雷は何にも当たらなかった。');
  const base = Math.round(staffDamage() * power);
  hits.forEach((hit, k) => {
    const d = k === 0 ? base : aoeScale(hit, Math.round(base * (0.7 + 0.1 * (R('m_th3a') - 1)))); // 貫く雷：2体目以降（範囲攻撃）
    boltHit(hit, d, '雷');
  });
  if (hits[0] && has('m_th3b')) {                                                 // 連鎖雷
    const c = Math.max(1, Math.round(base * (0.3 + 0.1 * (R('m_th3b') - 1))));
    for (const [ox, oy] of DIRS) { const n = enemyAt(hits[0].x + ox, hits[0].y + oy); if (n && !hits.includes(n)) boltHit(n, aoeScale(n, c), '連鎖雷'); }
  }
  if (chance(0.1 * R('m_th5a'))) {                                                // 落雷
    const others = visibleEnemies().filter(e => !hits.includes(e));
    if (others.length) boltHit(others[rnd(0, others.length - 1)], base, '落雷');
  }
}
function boltHit(e, d, label) {
  if (!enemies.includes(e)) return;
  e.hp -= d; popup(e.x, e.y, d, COL.accent); fxZap(e);
  if (has('m_cu1')) { e.weak = Math.max(e.weak || 0, R('m_cu1')); if (e.hp > 0) fxWeak(e); }   // 弱体
  if (has('m_cu3b')) { const h = Math.max(1, Math.round(d * 0.05 * R('m_cu3b'))); player.hp = Math.min(player.maxHp, player.hp + h); } // 吸収
  if (e.hp > 0 && !e.boss && has('m_cu5b') && e.hp <= e.maxHp * 0.2) { e.hp = 0; addLog(`死の宣告！ ${e.name}は倒れた。`); fxDoom(e); } // 死の宣告
  if (e.hp <= 0) { killEnemy(e, `${label}が${e.name}に落ちた。${d}のダメージ。`); return; }
  addLog(`${label}が${e.name}に落ちた。${d}のダメージ。`);
  if (chance(0.02 * R('m_cu5a'))) { inflictEnemy(e, 'stone', 1, '石化！ '); return; }  // 石化
  if (chance(0.1 * R('m_cu2'))) inflictEnemy(e, 'slow', SLOW_TURNS, '鈍化！ ');        // 鈍化
  if (chance(0.1 * R('m_cu3a'))) inflictEnemy(e, 'conf', statusDuration('conf'), '混乱！ '); // 混乱
}

function dropItem(i) {
  if (itemAt(player.x, player.y) || (player.x === stairs.x && player.y === stairs.y)) { addLog('ここには置けない。'); return false; }
  const it = player.inv.splice(i, 1)[0];
  if (isEquipped(it)) player.eq[it.slot] = null;
  it.x = player.x; it.y = player.y; items.push(it);
  addLog(`${itemLabel(it)}を足元に置いた。`);
  return true;
}

// ===== 方向指定アイテム：使う → 方向を選ぶ → 発動 =====
// 十字キー／マップのタップ／攻撃ボタン（フリック可）で方向を決める。中央・自分・攻撃ボタンのタップは今の向き
let pendingAim = null;
function startAim(i) {
  pendingAim = { kind: 'item', i };
  aimDir = player.dir;
  addLog(`${itemLabel(player.inv[i])}：方向を選んでください。`);
  document.getElementById('aimCancel').hidden = false;
  draw();
}
function finishAim() { pendingAim = null; aimDir = null; document.getElementById('aimCancel').hidden = true; }
function startTechAim(id) {
  pendingAim = { kind: 'tech', id };
  aimDir = player.dir;
  addLog(`${TECHS[id].name}：方向を選んでください。`);
  document.getElementById('aimCancel').hidden = false;
  draw();
}
function resolveAim(dx, dy) {
  if (enemyBusy) return;
  const pa = pendingAim; finishAim();
  if (dx || dy) player.dir = confDir(dx, dy);                                   // 混乱：でたらめな方向
  if (pa.kind === 'tech') { useTech(pa.id, player.dir); endTurn(false); return; }
  useItem(pa.i); endTurn(false);
}
function cancelAim() { if (!pendingAim) return; finishAim(); addLog('使うのをやめた。'); draw(); }
