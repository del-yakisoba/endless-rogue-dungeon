// Endless Rogue Dungeon — 技と技パネル
// 各ファイルは index.html の順に読み込まれ、トップレベルの宣言を共有する（ビルド不要）

// ===== 技 =====
const GAUGES = { st: { name: 'スタミナ', short: 'ST', max: 'maxSt' }, mp: { name: '魔力', short: 'MP', max: 'maxMp' } };
const techGauge = t => t.kind === 'magic' ? 'mp' : 'st';
const canPay = t => t.kind === 'magic' ? canCast(t.cost) : player[techGauge(t)] >= t.cost;   // 魔法は命を削るでHPでも払える（player.js）
// 技パネルに出す一覧：覚えた技（4つまで）＋属性魔法（spells.js）
// 覚えた順に並べる（新しく覚えたものは右に足す。押す位置が変わらないように）。並びは player.tbOrder に残す
function techList() {
  const have = [...player.techs, ...learnedSpells()];
  const order = (player.tbOrder || []).filter(id => have.includes(id));
  for (const id of have) if (!order.includes(id)) order.push(id);
  player.tbOrder = order;
  return order;
}
function restoreGauge(g, n) { const max = player[GAUGES[g].max]; const h = Math.max(0, Math.min(n, max - player[g])); player[g] += h; return h; }
function rushPath(dx, dy) {                       // 突進：踏み込めるマス（最大2）
  const out = []; let x = player.x, y = player.y;
  for (let n = 0; n < 2; n++) {
    if (!canStep(x, y, dx, dy) || occupied(x + dx, y + dy)) break;
    x += dx; y += dy; out.push([x, y]);
  }
  return out;
}
// 効果範囲（方向を選ぶ間だけ表示）。最後のマスに敵がいれば当たる敵として枠を付ける
function techRange(id, dx, dy) {
  // 近接の技も、水・溶岩の上を飛ぶ敵には届く（投擲物と同じ通り方）
  const fx = player.x + dx, fy = player.y + dy, front = canShoot(player.x, player.y, dx, dy) ? [[fx, fy]] : [];
  if (id === 'smash' || TECH_FRONT.includes(id)) return front;
  if (id === 'knife') return rayTiles(dx, dy, 4);
  if (id === 'thrust') return front.length && canShoot(fx, fy, dx, dy) ? [[fx, fy], [fx + dx, fy + dy]] : front;
  if (id === 'rush') {
    const p = rushPath(dx, dy), [lx, ly] = p.length ? p[p.length - 1] : [player.x, player.y];
    return canStep(lx, ly, dx, dy) ? [...p, [lx + dx, ly + dy]] : p;
  }
  if (id === 'blade') return rayTiles(dx, dy, 3, true);
  if (TECHS[id] && TECHS[id].spell) return spellTiles(id, dx, dy);              // 属性魔法（spells.js）
  return [];
}
const TECH_FRONT = ['trip', 'helm', 'flurry', 'slam', 'leap', 'desperate', 'reckless'];   // 正面1マスの技
const BOOK_BOOST_MAX = 5;
const techBoost = id => 1 + 0.1 * ((player.techBook || {})[id] || 0);           // 技の書での強化（1冊ごとに+10%、5冊まで）
// 当てる。defMul＝敵の防御をどれだけ効かせるか（兜割りは0.5）。与えたダメージを返す
function techHit(e, mult, magic, label, aoe = false, defMul = 1) {
  if (!e || !enemies.includes(e)) return 0;
  let base = effAtk() * mult * (magic ? 1 : 1 + 0.1 * R('w_str3b'));             // 一点突破は物理の技にも乗る
  let d = calcDamage(base, magic ? 0 : Math.round(eDefVsPlayer(e) * defMul));
  if (aoe) d = aoeScale(e, d);                                                    // 範囲攻撃に強い敵（events.js）
  d = Math.round(d * staggerMul(e));                                              // 魔神の隙（bossmoves.js）
  e.hp -= d; popup(e.x, e.y, d, aoe ? aoeCol(e, magic ? COL.heal : COL.accent) : magic ? COL.heal : COL.accent);
  if (e.hp <= 0) killEnemy(e, `${label}！ ${e.name}に${d}のダメージ。`);
  else addLog(`${label}！ ${e.name}に${d}のダメージ。`);
  return d;
}
function useTech(id, dir) {
  const t = TECHS[id];
  const gk = techGauge(t);
  if (fearBlocks()) return;                                                       // 恐怖：技も出せない（status.js）
  if (t.spell) { castSpell(id, dir); return; }                                  // 属性魔法（spells.js）
  if (!canPay(t)) { addLog(`${GAUGES[gk].name}が足りない。`); return; }
  if (t.kind === 'magic') { if (!payMagic(t.cost)) return; } else player[gk] -= t.cost;
  if (t.kind === 'phys' && !(has('w_tec1') && chance(0.1 * R('w_tec1')))) wear('weapon');
  const [dx, dy] = dir;
  const around = () => DIRS.filter(([ax, ay]) => canShoot(player.x, player.y, ax, ay)).map(([ax, ay]) => enemyAt(player.x + ax, player.y + ay)).filter(Boolean);
  const hitsBefore = enemies.length;
  if (id === 'spin' || id === 'wave') {
    const targets = around();
    fxTech(id, dir, [], targets);                                                  // 演出（pfx.js）
    if (!targets.length) addLog(`${t.name}！　しかし周りに敵はいなかった。`);
    for (const e of targets) {
      techHit(e, (id === 'spin' ? 1.0 : 0.9) * techBoost(id), t.kind === 'magic', t.name, true);
      if (id === 'wave' && enemies.includes(e) && !e.aoeRes) {                      // 押し返す（範囲攻撃に強い敵は動かない）
        const px = Math.sign(e.x - player.x), py = Math.sign(e.y - player.y);
        if (canStep(e.x, e.y, px, py) && !occupied(e.x + px, e.y + py)) { e.x += px; e.y += py; slideOnIce(e, px, py); }
      }
    }
    return;
  }
  if (TECH_FRONT.includes(id) || id === 'knife') { useFrontTech(id, t, dx, dy); return; }   // 追加の技（下）
  if (id === 'rush') {
    const p = rushPath(dx, dy);
    if (p.length) { [player.x, player.y] = p[p.length - 1]; computeVis(); }
  }
  const tiles = id === 'rush' ? (canShoot(player.x, player.y, dx, dy) ? [[player.x + dx, player.y + dy]] : []) : techRange(id, dx, dy);
  const mult = { smash: 1.6, rush: 1.3, thrust: 1.2, bolt: 1.4, blade: 1.0 }[id] * techBoost(id);
  const targets = (id === 'smash' || id === 'rush' || id === 'bolt') ? [enemyAt(...(tiles[tiles.length - 1] || [-1, -1]))].filter(Boolean)
    : tiles.map(([x, y]) => enemyAt(x, y)).filter(Boolean);
  fxTech(id, [dx, dy], tiles, targets);                                           // 演出（pfx.js）
  if (!targets.length) addLog(`${t.name}！　しかし何にも当たらなかった。`);
  targets.forEach((e, k) => techHit(e, mult, t.kind === 'magic', t.name, id === 'blade' || (id === 'thrust' && k > 0)));   // 斬撃と二段突きの奥は範囲攻撃
  if (id === 'rush') { pickUp(); stepTrap(); }
}

// ===== 追加の技：足払い・兜割り・乱れ突き・ぶちかまし・投げナイフ・飛び退き斬り・渾身の一撃・捨て身 =====
function useFrontTech(id, t, dx, dy) {
  const tiles = techRange(id, dx, dy);
  const e = id === 'knife' ? tiles.map(([x, y]) => enemyAt(x, y)).find(Boolean) : enemyAt(...(tiles[0] || [-1, -1]));
  fxTech(id, [dx, dy], tiles, e ? [e] : []);                                      // 演出（pfx.js）
  const b = techBoost(id);
  if (!e && id !== 'leap') { addLog(`${t.name}！　しかし何にも当たらなかった。`); return; }
  if (id === 'trip') { if (techHit(e, 0.8 * b, false, t.name) && enemies.includes(e)) inflictEnemy(e, 'stun', rnd(1, 2), '足払い！ '); }
  else if (id === 'helm') techHit(e, 1.4 * b, false, t.name, false, 0.5);
  else if (id === 'flurry') { for (let n = 0; n < 3 && enemies.includes(e); n++) techHit(e, 0.5 * b, false, t.name); }
  else if (id === 'slam') {
    const d = techHit(e, 0.8 * b, false, t.name);
    if (d && enemies.includes(e) && pushAway(e, player.x, player.y, 3) && enemies.includes(e)) techHit(e, 0.4 * b, false, 'ぶつかった');   // 吹き飛ばし（spells.js）
  }
  else if (id === 'knife') techHit(e, 0.9 * b, false, t.name);
  else if (id === 'leap') {
    if (e) techHit(e, 1.0 * b, false, t.name); else addLog(`${t.name}！`);
    if (canStep(player.x, player.y, -dx, -dy) && !occupied(player.x - dx, player.y - dy)) { player.x -= dx; player.y -= dy; computeVis(); pickUp(); stepTrap(); }   // 1マス下がる
  }
  else if (id === 'desperate') techHit(e, (1 + 1.5 * (1 - player.hp / player.maxHp)) * b, false, t.name);
  else if (id === 'reckless') {
    techHit(e, 2.0 * b, false, t.name);
    const s = Math.min(player.hp - 1, Math.max(1, Math.ceil(player.maxHp * 0.05)));
    if (s > 0) { player.hp -= s; popup(player.x, player.y, s, COL.hp); addLog(`反動で${s}のダメージを受けた。`); }
  }
}

// ===== 技パネル：4つの技から選ぶ／技の書で5つ目を覚えるときに忘れる技を選ぶ =====
let techMode = null;
function openTechPanel() {
  if (dead || enemyBusy) return;
  cancelWalk(); stopRepeat();
  techMode = 'use'; paused = true;
  renderTechPanel();
  document.getElementById('techPanel').hidden = false;
}
function closeTechPanel() { document.getElementById('techPanel').hidden = true; if (techMode) paused = false; techMode = null; }
function renderTechPanel() {
  document.getElementById('techGauge').textContent = `ST ${player.st}/${player.maxSt}　MP ${player.mp}/${player.maxMp}`;
  const card = (id, attr, dis) => { const t = TECHS[id]; return `<button type="button" ${attr}="${id}" ${dis ? 'disabled' : ''}><span>${t.name}${techBoost(id) > 1 ? ` +${Math.round((techBoost(id) - 1) * 100)}%` : ''}<em>${GAUGES[techGauge(t)].short} ${t.cost}</em></span><small>${t.desc}</small></button>`; };
  document.getElementById('techTitle').textContent = '技';
  let html = '';
  const ls = learnedSpells();                                                     // 属性魔法（使うと技ボタンの右端に出る）
  if (ls.length) html += `<div class="empty" style="grid-column:1/-1;border:none">属性魔法</div>` + ls.map(id => card(id, 'data-tech', !canPay(TECHS[id]))).join('');
  if (ls.length) html += `<div class="empty" style="grid-column:1/-1;border:none">技</div>`;
  html += player.techs.map(id => card(id, 'data-tech', !canPay(TECHS[id]))).join('');
  for (let k = slotsUsed(); k < TECH_MAX; k++) html += '<div class="empty">空き（技の書・属性魔法で覚える）</div>';
  const acts = Object.keys(ACTIVE_SKILLS).filter(has);                            // 手動で発動するスキル（status.js）
  for (const id of acts) { const a = ACTIVE_SKILLS[id], cd = (player.cd || {})[id] || 0; html += `<button type="button" data-active="${id}" ${cd > 0 ? 'disabled' : ''} class="activebtn"><span>${a.name}<em>${cd > 0 ? `あと${cd}ターン` : 'スキル'}</em></span><small>${a.desc}（クールタイム${a.cd()}ターン）</small></button>`; }
  document.getElementById('techGrid').innerHTML = html;
  document.getElementById('techNote').textContent = '技を使うと1ターン経過。物理の技はスタミナ、魔法は魔力を使う。スタミナと魔力は少しずつ自然に回復する（5ターンに1）。どちらも階を降りると最大値の1割、気力の水などで回復する。';
}
