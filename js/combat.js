// Endless Rogue Dungeon — 戦闘・撃破・ドロップ・耐久・被ダメージ
// 各ファイルは index.html の順に読み込まれ、トップレベルの宣言を共有する（ビルド不要）

// ===== 戦闘 =====
// ダメージ = 攻撃力 × 0.85〜1.15 − 防御力。ただし最低でも攻撃力の20%（最低1）は通る
const MIN_DMG_RATE = 0.2;
const calcDamage = (atk, def) => { const a = atk * (0.85 + Math.random() * 0.3); return Math.max(1, Math.round(Math.max(a * MIN_DMG_RATE, a - def))); };

function playerAttack(e, extra = false) {
  if (fearBlocks()) return;                                                       // 恐怖：攻撃できない（status.js）
  if (!(has('w_tec1') && chance(0.1 * R('w_tec1')))) wear('weapon'); // 武器は攻撃するたびに耐久が減る（手入れで減らないことも）
  if (Math.random() > PLAYER_HIT) { addLog(`${e.name}に攻撃したが外れた。`); sfx('miss'); popup(e.x, e.y, 'MISS', COL.fg); return; }
  if (e.eq.anklet && Math.random() < eAcc(e, 'anklet') * 0.05) { addLog(`${e.name}はひらりとかわした。`); sfx('miss'); popup(e.x, e.y, 'MISS', COL.fg); eWear(e, 'anklet'); return; }
  let d = calcDamage(effAtk(), Math.round(eDefVsPlayer(e) * (1 - fxPierce())));   // 貫通（gearfx.js）
  let mult = 1;
  const crit = chance(0.05 * R('w_str2') + fxCrit());                             // 会心（スキル＋装備の効果）                                        // 会心
  if (crit) mult *= 1.5;
  if (player.hp <= player.maxHp * 0.3) mult += 0.15 * R('w_fur2');                // 背水
  if (e.hp <= e.maxHp * 0.3) mult += 0.15 * R('w_int2');                          // 圧倒
  mult += 0.1 * R('w_str3b');                                                     // 一点突破
  if (player.fury) { mult += 0.1 * R('w_fur3b'); player.fury = false; }           // 闘魂
  d = Math.round(d * mult);
  d += fxElemExtra(e, d);                                                         // 武器の属性の追加ダメージ（gearfx.js）
  if (player.eq.bracelet) { d += accVal('bracelet'); wear('bracelet'); } // 力のブレスレット
  if (e.eq.belt) { d = Math.max(1, d - eAcc(e, 'belt')); eWear(e, 'belt'); }
  d = Math.round(d * staggerMul(e));                                              // 魔神の隙（bossmoves.js）
  e.hp -= d; popup(e.x, e.y, d, crit ? COL.accent : COL.fg);
  fxHit(e, e.x - player.x, e.y - player.y, crit);                                 // 命中の火花（pfx.js）
  fxAfterHit(d);                                                                  // 吸収（gearfx.js）
  ARMOR_SLOTS.forEach(k => eWear(e, k));
  for (let i = 0; i < R('w_tec5a'); i++) {                                        // 武器破壊
    const slots = Object.keys(e.eq).filter(k => e.eq[k]); if (slots.length) eWear(e, slots[rnd(0, slots.length - 1)]);
  }
  const pre = (extra ? '連撃！ ' : '') + (crit ? '会心の一撃！ ' : '');
  if (e.hp <= 0) killEnemy(e, `${pre}${e.name}に${d}のダメージ。`);
  else addLog(`${pre}${e.name}に${d}のダメージ。`);
  if (has('w_str3a')) cleave(e, Math.max(1, Math.round(d * (0.3 + 0.1 * (R('w_str3a') - 1)))));
  if (e.hp > 0 && enemies.includes(e) && chance(0.1 * R('w_int5b'))) inflictEnemy(e, 'fear', 3, '恐怖！ ');   // 恐怖
  if (!extra && e.hp > 0 && enemies.includes(e) && (chance(0.1 * R('w_str5a')) || fxMulti())) playerAttack(e, true); // 連撃（スキル＋装備の効果）
}
// 薙ぎ払い：攻撃した方向の左右45°のマスにいる敵にもダメージ
function cleave(target, d) {
  const di = DIRS.findIndex(([x, y]) => x === player.dir[0] && y === player.dir[1]);
  for (const off of [-1, 1]) {
    const [dx, dy] = DIRS[(di + off + 8) % 8];
    const e = enemyAt(player.x + dx, player.y + dy);
    if (!e || e === target || !canShoot(player.x, player.y, dx, dy)) continue;
    const dd = aoeScale(e, d);
    e.hp -= dd; popup(e.x, e.y, dd, aoeCol(e, COL.fg));
    if (e.hp <= 0) killEnemy(e, `薙ぎ払い！ ${e.name}に${dd}のダメージ。`); else addLog(`薙ぎ払い！ ${e.name}に${dd}のダメージ。`);
  }
}

// 敵を倒す：経験値と、ドロップ（装備中なら装備の1つを確定、装備なしなら一定確率）
function killEnemy(e, prefix = '') {
  enemies.splice(enemies.indexOf(e), 1);
  sfx('kill');
  addLog(`${prefix}${e.name}を倒した！`);
  const lastBoss = e.boss && !enemies.some(x => x.boss);                       // 影の群れ・二体の主は全員倒したら
  if (e.shadow) { startShadowFade(e); if (!e.small || lastBoss) addLog('魔神の魔力が霧散した……'); }   // 魔神の影（shadow.js）
  if (lastBoss) bossDefeated(e);
  dropLoot(e);
  if (isSpecial('gold') || chance(KILL_GOLD_RATE)) { const g = (rnd(2, 6) + floor) * (isSpecial('gold') || e.demon ? 2 : 1); player.gold += g; addLog(`${g}ゴールドを手に入れた。`); }   // 黄金のフロア・魔神の力（events.js）
  if (has('w_fur1')) { const h = 3 * R('w_fur1'); player.hp = Math.min(player.maxHp, player.hp + h); popup(player.x, player.y, '+' + h, COL.heal); } // 血の渇き
  const expMul = (1 + 0.1 * R('w_int3b') + 0.1 * R('c_sv5a')) * (e.demon ? DEMON.exp : 1);   // 挑発・経験豊富・魔神の力
  gainExp(Math.round(e.maxHp * 0.8 * expMul));
}
function dropLoot(e) {
  e.bag = e.bag || []; e.eq = e.eq || {};
  const gear = Object.values(e.eq).filter(Boolean);
  if (e.hero) { gear.forEach(g => placeDrop(e, g)); return; }                 // 堕ちた旅人：装備をすべて落とす
  let it = null;
  if (gear.length) {
    it = gear[rnd(0, gear.length - 1)];
    if (gear.length > 1 && chance(0.1 * R('w_tec5b'))) {                         // 戦利品：もう1つ
      const second = gear.filter(g => g !== it)[rnd(0, gear.length - 2)];
      placeDrop(e, second);
    }
  }
  else if (e.bag.length) it = e.bag[rnd(0, e.bag.length - 1)];   // 装備はないが持ち物があれば、それを落とす
  else if (Math.random() < DROP_RATE) {
    const pool = itemPool(floor);
    let roll = Math.random() * pool.reduce((a, t) => a + t.w, 0), t = pool[0];
    for (const tt of pool) { if (roll < tt.w) { t = tt; break; } roll -= tt.w; }
    it = makeItem(t.id, rnd);
  }
  if (!it) return;
  placeDrop(e, it);
}
function placeDrop(e, it) {
  if (it.slot && has('w_tec4')) it.durNow = Math.min(it.durMax, it.durNow + Math.round(it.durMax * 0.2 * R('w_tec4'))); // 剥ぎ取り
  // 倒した場所、空いていなければ周囲8マスの空いている床に落とす
  const free = (x, y) => walkable(x, y) && !itemAt(x, y) && !(x === stairs.x && y === stairs.y) && !(x === player.x && y === player.y);
  let spot = free(e.x, e.y) ? [e.x, e.y] : null;
  for (const [dx, dy] of DIRS) { if (spot) break; if (free(e.x + dx, e.y + dy)) spot = [e.x + dx, e.y + dy]; }
  if (!spot) return;
  it.x = spot[0]; it.y = spot[1]; items.push(it);
  addLog(`${e.name}は${itemLabel(it)}を落とした。`);
}

const brokenSlots = new Set(); // 装備画面を開くまで、装備バーに×を出す
function wear(slot) {
  const it = player.eq[slot];
  if (!it || fxSturdy(it)) return;                                                // 頑丈（gearfx.js）
  it.durNow--;
  if (it.durNow <= 0) {
    player.eq[slot] = null;
    brokenSlots.add(slot);
    player.inv.splice(player.inv.indexOf(it), 1);
    addLog(`${itemName(it)}が壊れてしまった！`);
    popup(player.x, player.y, 'BREAK', COL.hp); sfx('broke');
    interrupt = true;
  } else if (it.durNow === DUR_WARN) {
    if ((it.smith || 0) < R('c_sv4')) { it.smith = (it.smith || 0) + 1; it.durNow = Math.min(it.durMax, it.durNow + 10); addLog(`鍛冶の心得！ ${itemName(it)}の耐久が回復した。`); } // 鍛冶の心得
    else { addLog(`<span class="log-warn">${itemName(it)}が壊れそうだ！（残り${DUR_WARN}回）</span>`); popup(player.x, player.y, '!', COL.warn); }
  }
}

function gainExp(n) {
  player.exp += n;
  while (player.exp >= expToNext(player.lv)) {
    player.exp -= expToNext(player.lv);
    player.lv++; player.maxHp += LV_UP.hp; player.hp += LV_UP.hp; player.atk += Math.floor(player.lv * LV_UP.atk) - Math.floor((player.lv - 1) * LV_UP.atk); player.sp++; player.maxSt += LV_UP.st; player.st += LV_UP.st; player.maxMp += LV_UP.mp; player.mp += LV_UP.mp;
    addLog(`レベルが上がった！ Lv${player.lv}　スキルポイントを1獲得。`);
    if (!fx.some(f => f.text === 'LV UP')) popup(player.x, player.y, 'LV UP', COL.accent);   // 何レベルも上がっても表示は1つ
    fxLevelUp();
  }
}

// プレイヤーにダメージ。不屈なら各階1回だけHP1で踏みとどまる
// 受けるダメージの軽減（護身・粘り・要塞・障壁）。0もありうる
function reduceDamage(d) {
  if (player.barrier > 0) { player.barrier--; hitEl = null; addLog('障壁がダメージを防いだ。'); return 0; }  // 障壁
  let m = 1 - 0.03 * R('m_gd1');                                                  // 護身
  if (player.hp <= player.maxHp * 0.1) m -= 0.1 * R('c_sv3b');                   // 粘り
  if (player.fortify) { m -= 0.2 * R('w_def5b'); player.fortify = false; }        // 要塞
  if (player.rockGuard) { m -= 0.15 * player.rockGuard; player.rockGuard = 0; }   // 岩の守り（spells.js）
  if (hasSts(player, 'stone')) m *= 0.5;                                          // 石化中は受けるダメージ半分
  m *= fxGuardMul();                                                              // 守護・属性の耐性（gearfx.js）
  return Math.max(1, Math.round(d * Math.max(0.1, m)));
}
// HPを減らす。倒れるときは 不屈・延命（各階）→ 不死鳥・再起（1回の挑戦で1度）の順に踏みとどまる
function hurtPlayer(d) {
  if (d > 0) heroHurt(d);                                                        // 痛っの顔・大ダメージで揺れ（render.js）
  player.hp = Math.max(0, player.hp - d);
  if (player.hp > 0) return;
  if (player.guts > 0) { player.guts--; player.hp = 1; addLog('不屈！　HP1で踏みとどまった。'); popup(player.x, player.y, '不屈', COL.accent); return; }
  if (has('w_fur5b') && !player.phoenixUsed) { player.phoenixUsed = true; player.hp = Math.ceil(player.maxHp * 0.5); addLog('不死鳥！　炎の中からよみがえった。'); popup(player.x, player.y, '復活', COL.accent); return; }
  if (has('c_sv5b') && !player.reviveUsed) { player.reviveUsed = true; player.hp = Math.ceil(player.maxHp * 0.3); addLog('再起！　なんとか立ち上がった。'); popup(player.x, player.y, '再起', COL.accent); return; }
}
const dodgeBySkill = () => chance(0.03 * R('m_gd2'));                            // 見切り
// 反発：攻撃してきた敵を、プレイヤーから離れる向きに1マス押す
function knockBack(e) {
  const dx = Math.sign(e.x - player.x), dy = Math.sign(e.y - player.y);
  if (canStep(e.x, e.y, dx, dy) && !occupied(e.x + dx, e.y + dy)) { e.x += dx; e.y += dy; addLog(`反発！ ${e.name}を押し返した。`); slideOnIce(e, dx, dy); }
}
// 緊急転移：部屋のどこかへワープ
function emergencyWarp() {
  const r = warpRoom();
  for (let t = 0; t < 50; t++) {
    const x = rnd(r.x, r.x + r.w - 1), y = rnd(r.y, r.y + r.h - 1);
    if (!occupied(x, y) && plainFloor(x, y)) { player.x = x; player.y = y; addLog('緊急転移！　どこかへ飛んだ。'); computeVis(); return; }
  }
}

function enemyAttack(e) {
  eWear(e, 'weapon');
  if (Math.random() > e.hit - 0.05 * R('w_int1')) { addLog(`${e.name}の攻撃。しかし外れた。`); return; } // 威圧：隣の敵の命中率-5%
  if (player.eq.shield && chance(0.05 * R('w_def3a'))) { addLog(`${e.name}の攻撃。盾で完全に防いだ！`); popup(player.x, player.y, 'GUARD', COL.heal); return; } // 盾の心得
  if (player.eq.anklet && Math.random() < accVal('anklet') * 0.05) { // 疾風のアンクレット：効果量×5%で回避
    addLog(`${e.name}の攻撃。ひらりとかわした！`); sfx('miss'); popup(player.x, player.y, 'MISS', COL.heal);
    wear('anklet'); return;
  }
  if (dodgeBySkill()) { addLog(`${e.name}の攻撃。見切った！`); sfx('miss'); popup(player.x, player.y, 'MISS', COL.heal); return; }
  let d = calcDamage(eAtk(e), effDef());
  if (e.eq.bracelet) { d += eAcc(e, 'bracelet'); eWear(e, 'bracelet'); }
  if (player.eq.belt) { d = Math.max(1, d - accVal('belt')); wear('belt'); } // 守りのベルト
  d = reduceDamage(d);
  popup(player.x, player.y, d, COL.hp); fxHurt(e);                                // 殴ってきた方向から火花（pfx.js）
  addLog(`${e.name}の攻撃。${d}のダメージを受けた。`);
  hurtPlayer(d);
  if (e.drain) enemyDrain(e, d * e.drain);                                       // ヒル：吸血（etech.js）
  ARMOR_SLOTS.forEach(k => { if (!chance(0.1 * R('w_def2'))) wear(k); }); // 防具は被弾ごとに全部位の耐久が減る（頑丈で減らないことも）
  if (player.hp <= 0) return;
  if (has('w_fur3b')) player.fury = true;                                        // 闘魂
  if (chance(0.1 * R('w_def5a')) && enemies.includes(e)) {                       // 反撃
    const c = Math.max(1, Math.round(calcDamage(effAtk(), eDefVsPlayer(e)) * 0.5));
    e.hp -= c; popup(e.x, e.y, c, COL.fg);
    if (e.hp <= 0) killEnemy(e, `反撃！ ${e.name}に${c}のダメージ。`); else addLog(`反撃！ ${e.name}に${c}のダメージ。`);
  }
  if (enemies.includes(e) && chance(0.2 * R('m_gd3a'))) knockBack(e);           // 反発
  if (player.hp <= player.maxHp * 0.25 && chance(0.1 * R('m_gd4'))) emergencyWarp(); // 緊急転移
  interrupt = true; // ダメージを受けたら連続移動・自動移動を止める
}
