// Endless Rogue Dungeon — 技と技パネル
// 各ファイルは index.html の順に読み込まれ、トップレベルの宣言を共有する（ビルド不要）

// ===== 技 =====
const GAUGES = { st: { name: 'スタミナ', short: 'ST', max: 'maxSt' }, mp: { name: '魔力', short: 'MP', max: 'maxMp' } };
const techGauge = t => t.kind === 'magic' ? 'mp' : 'st';
const canPay = t => t.kind === 'magic' ? canCast(t.cost) : player[techGauge(t)] >= t.cost;   // 魔法は命を削るでHPでも払える（player.js）
// 技パネルに出す一覧：覚えた技（4つまで）＋属性魔法（spells.js）
const techList = () => [...player.techs, ...learnedSpells()];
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
  if (id === 'smash') return front;
  if (id === 'thrust') return front.length && canShoot(fx, fy, dx, dy) ? [[fx, fy], [fx + dx, fy + dy]] : front;
  if (id === 'rush') {
    const p = rushPath(dx, dy), [lx, ly] = p.length ? p[p.length - 1] : [player.x, player.y];
    return canStep(lx, ly, dx, dy) ? [...p, [lx + dx, ly + dy]] : p;
  }
  if (id === 'bolt') return rayTiles(dx, dy, 5);
  if (id === 'blade') return rayTiles(dx, dy, 3, true);
  if (TECHS[id] && TECHS[id].spell) return spellTiles(id, dx, dy);              // 属性魔法（spells.js）
  return [];
}
const BOOK_BOOST_MAX = 5;
const techBoost = id => 1 + 0.1 * ((player.techBook || {})[id] || 0);           // 技の書での強化（1冊ごとに+10%、5冊まで）
function techHit(e, mult, magic, label, aoe = false) {
  if (!e || !enemies.includes(e)) return;
  let base = effAtk() * mult;
  let d = calcDamage(base, magic ? 0 : eDefVsPlayer(e));
  if (aoe) d = aoeScale(e, d);                                                    // 範囲攻撃に強い敵（events.js）
  e.hp -= d; popup(e.x, e.y, d, aoe ? aoeCol(e, magic ? COL.heal : COL.accent) : magic ? COL.heal : COL.accent);
  if (e.hp <= 0) killEnemy(e, `${label}！ ${e.name}に${d}のダメージ。`);
  else addLog(`${label}！ ${e.name}に${d}のダメージ。`);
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
  targets.forEach((e, k) => techHit(e, mult, t.kind === 'magic', t.name, id === 'blade' || (id === 'thrust' && k > 0)));   // 鎌鼬と二段突きの奥は範囲攻撃
  if (id === 'rush') { pickUp(); stepTrap(); }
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
  for (let k = player.techs.length; k < TECH_MAX; k++) html += '<div class="empty">空き（技の書で覚える）</div>';
  const acts = Object.keys(ACTIVE_SKILLS).filter(has);                            // 手動で発動するスキル（status.js）
  for (const id of acts) { const a = ACTIVE_SKILLS[id], cd = (player.cd || {})[id] || 0; html += `<button type="button" data-active="${id}" ${cd > 0 ? 'disabled' : ''} class="activebtn"><span>${a.name}<em>${cd > 0 ? `あと${cd}ターン` : 'スキル'}</em></span><small>${a.desc}（クールタイム${a.cd()}ターン）</small></button>`; }
  document.getElementById('techGrid').innerHTML = html;
  document.getElementById('techNote').textContent = '技を使うと1ターン経過。物理の技はスタミナ、魔法は魔力を使う。スタミナと魔力は少しずつ自然に回復する（5ターンに1）。どちらも階を降りると最大値の1割、気力の水などで回復する。';
}
