// Endless Rogue Dungeon — 属性魔法：雷・火・氷・水・風・岩・木
// 各ファイルは index.html の順に読み込まれ、トップレベルの宣言を共有する（ビルド不要）
//
// ・スキルツリーの「属性魔法」の段にある各系統の1段目で、その属性の魔法を覚える（技の書では覚えない。技の4枠も使わない）
// ・どれも魔力（MP）を使う。基本ダメージは 12＋階数×1.5 に魔法ごとの倍率、1段目のランクごとに+10%。防御は無視
// ・魔法系のスキル（節約・命を削る・魔力暴走・呪術・生命変換・時の砂）はどの属性でも発動する
// ・技ボタンの右端には、最後に使った魔法が1つ出る。ほかの魔法は「技」パネルから選ぶ

const SPELLS = {
  bolt:    { tree: 'e_mb1', name: '魔力弾',     mp: 5,  cut: 'e_mb2', aim: true,  col: '#c9a0ff', desc: '最初の敵に0.5倍のダメージ。属性なし（射程5マス）' },
  thunder: { tree: 'm_th1', name: '雷',         mp: 10, cut: 'm_th2', aim: true,  col: '#ffd84a', desc: '向いた方向のいちばん近い敵に雷を落とす（射程10マス）' },
  fire:    { tree: 'e_fi1', name: '火球',       mp: 10, cut: 'e_fi2', aim: true,  col: '#ff7a3a', desc: '最初の敵に0.8倍のダメージ、3ターン燃焼（射程6マス）' },
  ice:     { tree: 'e_ic1', name: '氷の矢',     mp: 10,               aim: true,  col: '#9fe6ff', desc: '最初の敵に0.8倍のダメージ、25%で凍結（射程6マス）' },
  water:   { tree: 'e_wa1', name: '水流',       mp: 8,                aim: true,  col: '#5aa8ff', desc: '一直線の敵すべてに0.6倍、2マス押し流して濡らす（射程5マス）' },
  wind:    { tree: 'e_wi1', name: '旋風',       mp: 12, cut: 'e_wi2', aim: false, col: '#7fe0a0', desc: '周囲2マスの敵すべてに0.5倍、1マス吹き飛ばす' },
  rock:    { tree: 'e_ro1', name: '岩石落とし', mp: 12,               aim: true,  col: '#c8a070', desc: '最初の敵に1.2倍のダメージ（射程4マス）' },
  wood:    { tree: 'e_wo1', name: '茨',         mp: 10,               aim: true,  col: '#7cc35a', desc: '最初の敵に0.7倍、20%吸収、20%で足止め（射程5マス）' },
};
const SPELL_IDS = Object.keys(SPELLS);
// 魔法は技と同じ4つの枠を使う（技と魔法を合わせて4つまで。忘れられない）
const slotsUsed = () => player.techs.length + learnedSpells().length;
const slotsFull = () => slotsUsed() >= TECH_MAX;
// ・MPあたりの火力はおおむねそろえる（基本×倍率÷MP ≒ 0.1）。火球・氷・茨は追加効果、水流・旋風は複数に当たるぶん低め
for (const id of SPELL_IDS) {
  const sp = SPELLS[id];
  TECHS[id] = { name: sp.name, kind: 'magic', aim: sp.aim, spell: true, desc: sp.desc, get cost() { return sp.mp - (sp.cut ? R(sp.cut) : 0); } };
}
const learnedSpells = () => SPELL_IDS.filter(id => has(SPELLS[id].tree));
// 技ボタンの右端に出す魔法：最後に使ったもの（まだなら覚えている最初のもの）
function currentSpell() { const l = learnedSpells(); return l.includes(player.spell) ? player.spell : (l[0] || null); }

// ===== 基本ダメージと射程 =====
// 魔法の基本ダメージ：12＋階数×1.5（スキルなしなら技より少し上、戦士系のスキルを取れば近接が上回るくらい）
const SPELL_BASE = () => 12 + floor * 1.5;
const spellBase = (id, mult) => Math.round(SPELL_BASE() * mult * (1 + 0.1 * R(SPELLS[id].tree)));
const inGrove = () => { const b = biomeIndex(floor); return b === 1 || b === 2; };      // 森林・沼地
function spellTiles(id, dx, dy) {
  if (id === 'thunder') return rayTiles(dx, dy, staffRange(), has('m_th3a'));
  if (id === 'fire') return rayTiles(dx, dy, 6, has('e_fi5a'));
  if (id === 'ice') return rayTiles(dx, dy, 6, has('e_ic3a'));
  if (id === 'water') return rayTiles(dx, dy, 5, true);
  if (id === 'rock') return rayTiles(dx, dy, 4 + (has('e_ro5a') ? 3 : 0));
  if (id === 'wood') return rayTiles(dx, dy, 5);
  if (id === 'bolt') return rayTiles(dx, dy, 5 + 2 * R('e_mb3b'), has('e_mb3a'));
  return [];
}
const windRadius = () => 2 + (has('e_wi3a') ? 1 : 0);

// ===== 使う（techs.js の useTech から） =====
function castSpell(id, dir) {
  if (id === 'thunder') { castEl = 'thunder'; try { if (castThunder(dir)) player.spell = id; } finally { castEl = null; } return; }   // 雷は player.js（極大雷つき）
  if (!payMagic(TECHS[id].cost)) return;
  player.spell = id;
  const run = () => { fxSpellCast(id, dir); spellFxQuiet = id !== 'bolt'; castEl = id; try { SPELL_RUN[id](dir); } finally { spellFxQuiet = false; castEl = null; } };
  run();
  if (chance(0.1 * R('m_mp5a'))) { addLog('魔力暴走！'); run(); }                   // 魔力暴走
  afterMagic();
}
// 魔法を使ったあと：生命変換・時の砂
function afterMagic() {
  if (has('m_gd5b')) { const h = 3 * R('m_gd5b'); player.hp = Math.min(player.maxHp, player.hp + h); popup(player.x, player.y, '+' + h, COL.heal); } // 生命変換
  if (chance(0.05 * R('m_tm1'))) { skipEnemyTurn = true; addLog('時の砂！　時間が止まった。'); } // 時の砂
}

// ===== 当たったとき（雷の boltHit もここを通る）。呪術（弱体・吸収・死の宣告・石化・鈍化・混乱）を含む =====
// o.verb：'fall'＝「○が△に落ちた」、それ以外は「○！ △に…」／o.pal：エフェクトの色
let castEl = null;                                                         // いま使っている魔法の属性（魔力弾は属性なし）
const elemOf = e => ENEMY_ELEM[e.id] || { weak: [], resist: [] };
function elemMul(e, el) {
  if (!el || el === 'bolt') return 1;
  const t = elemOf(e);
  return t.weak.includes(el) ? ELEM_WEAK : t.resist.includes(el) ? ELEM_RESIST : 1;
}
function spellHit(e, d, label, o = {}) {
  if (!enemies.includes(e)) return false;
  const em = elemMul(e, o.el || castEl);
  if (em !== 1) d = Math.max(1, Math.round(d * em));
  const tag = em > 1 ? '（弱点！）' : em < 1 ? '（いまひとつ…）' : '';
  d = Math.round(d * staggerMul(e));                                              // 魔神の隙（bossmoves.js）
  e.hp -= d; popup(e.x, e.y, d, o.col || COL.accent); (o.fx || fxSpell)(e, o.pal);
  if (has('m_cu1')) { e.weak = Math.max(e.weak || 0, R('m_cu1')); if (e.hp > 0) fxWeak(e); }   // 弱体
  if (has('m_cu3b')) { const h = Math.max(1, Math.round(d * 0.05 * R('m_cu3b'))); player.hp = Math.min(player.maxHp, player.hp + h); } // 吸収
  if (e.hp > 0 && !e.boss && has('m_cu5b') && e.hp <= e.maxHp * 0.2) { e.hp = 0; addLog(`死の宣告！ ${e.name}は倒れた。`); fxDoom(e); } // 死の宣告
  const msg = (o.verb === 'fall' ? `${label}が${e.name}に落ちた。${d}のダメージ。` : `${label}！ ${e.name}に${d}のダメージ。`) + tag;
  if (em > 1) popup(e.x, e.y - 0.4, '弱点', '#ffd84a');
  if (e.hp <= 0) { killEnemy(e, msg); return false; }
  addLog(msg);
  if (chance(0.02 * R('m_cu5a'))) { inflictEnemy(e, 'stone', 1, '石化！ '); return false; }  // 石化
  if (chance(0.1 * R('m_cu2'))) inflictEnemy(e, 'slow', SLOW_TURNS, '鈍化！ ');        // 鈍化
  if (chance(0.1 * R('m_cu3a'))) inflictEnemy(e, 'conf', statusDuration('conf'), '混乱！ '); // 混乱
  return enemies.includes(e);                                                      // まだ生きているか
}
const PAL_FIRE = ['#1a0600', '#4a1000', '#8a2a00', '#d85a10', '#ff9a30', '#ffd070', '#fff4d0', '#ffffff'];
const PAL_ICE = ['#021018', '#06304a', '#0d5a80', '#3a9ac8', '#7fd0f0', '#c0f0ff', '#f0fcff', '#ffffff'];
const PAL_ROCK = ['#120c06', '#3a2810', '#6a4a24', '#9a7448', '#c8a070', '#e8d0a8', '#fff4e0', '#ffffff'];
const PAL_WOOD = ['#061206', '#103a10', '#1f6a24', '#3a9a3a', '#7cc35a', '#c0e8a0', '#f0ffe0', '#ffffff'];
let spellFxQuiet = false;   // 飛んでいく演出（fxSpellCast）が当たりの火花も出すので、そのあいだは spellHit の火花を出さない
function fxSpell(e, pal) { sfx('bolt'); if (PFX_ON && !spellFxQuiet) spawnPfx(PixelFX.FX.hitSpark, e.x + 0.5, e.y + 0.5, { aim: -Math.PI / 2, height: 7, light: 0.9, palette: pal || PAL_ARCANE }, [0, -7]); }
// ===== 魔法の演出：飛んでいく弾・走る波・渦・落ちる岩など（pixelfx の素材を属性の色で使う） =====
function fxSpellCast(id, dir) {
  if (!PFX_ON || id === 'bolt') return;                              // 魔力弾は fxTech('bolt')
  playerFxUntil = performance.now() + 400;
  const F = PixelFX.FX, [dx, dy] = dir || player.dir, o = pfxDirOpts(dx, dy);
  const tiles = spellTiles(id, dx, dy), hits = hitsOn(tiles), t = hits[0];
  const px = player.x + 0.5, py = player.y + 0.5;
  const [lx, ly] = tiles.length ? tiles[tiles.length - 1] : [player.x, player.y];
  const ex = t ? t.x + 0.5 : lx + 0.5 + dx * 0.45, ey = t ? t.y + 0.5 : ly + 0.5 + dy * 0.45;
  const dist = Math.max(0.5, Math.max(Math.abs(ex - px), Math.abs(ey - py)));
  const shot = (pal, impact) => spawnPfx(F.energyDisc, px, py, { ...o, light: 0.9, palette: pal }, [0, 0], { move: { x: ex, y: ey, ms: 60 * dist, then: impact } });
  if (id === 'fire') {                                               // 火球：火の玉が飛んで、当たると炸裂
    const pierce = has('e_fi5a') ? hits : [t].filter(Boolean);
    shot(PAL_FIRE, () => { pierce.forEach((e, k) => spawnPfx(F.critHit, e.x + 0.5, e.y + 0.5, { light: 0.9, palette: PAL_FIRE }, [0, -27], { delay: k * 50, speed: 1.3 }));
      if (!t) spawnPfx(F.hitSpark, ex, ey, { aim: Math.atan2(-dy, -dx), height: 5, light: 0.8, palette: PAL_FIRE }, [0, -5]); });
  } else if (id === 'ice') {                                         // 氷の矢：冷たい弾が飛んで、氷の破片が散る
    const pierce = has('e_ic3a') ? hits : [t].filter(Boolean);
    shot(PAL_ICE, () => { pierce.forEach((e, k) => { spawnPfx(F.hitSpark, e.x + 0.5, e.y + 0.5, { height: 8, light: 0.9, palette: PAL_ICE }, [0, -8], { delay: k * 50 }); spawnPfx(F.collectBurst, e.x + 0.5, e.y + 0.5, { light: 0.8, palette: PAL_ICE }, [0, -32], { delay: k * 50, speed: 1.6 }); });
      if (!t) spawnPfx(F.hitSpark, ex, ey, { aim: Math.atan2(-dy, -dx), height: 5, light: 0.8, palette: PAL_ICE }, [0, -5]); });
  } else if (id === 'water') {                                       // 水流：水の刃が一直線に押し寄せる
    tiles.forEach(([x, y], k) => spawnPfx(F.doubleSlash, x + 0.5, y + 0.5, { ...o, light: 0.8, palette: PAL_MANA }, [30, -24], { delay: k * 55 }));
    hits.forEach(e => spawnPfx(F.hitSpark, e.x + 0.5, e.y + 0.5, { aim: Math.atan2(dy, dx), height: 7, light: 0.8, palette: PAL_MANA }, [0, -7], { delay: 120 }));
  } else if (id === 'wind') {                                        // 旋風：自分を中心に風が渦巻く
    const r = windRadius();
    spawnPfx(F.spinSlash, px, py, { radius: 14 + 12 * r, light: 0.9, palette: PAL_WIND }, [0, -18]);
    spawnPfx(F.manaBurst, px, py, { light: 0.7, palette: PAL_WIND }, [0, -33], { delay: 80 });
    visibleEnemies().filter(e => cheb(e.x, e.y, player.x, player.y) <= r).forEach((e, k) => spawnPfx(F.hitSpark, e.x + 0.5, e.y + 0.5, { height: 6, light: 0.8, palette: PAL_WIND }, [0, -6], { delay: 150 + k * 30 }));
  } else if (id === 'rock') {                                        // 岩石落とし：岩が上から落ちてきて砕ける
    const fall = (x, y, delay) => spawnPfx(F.energyDisc, x, y - 1.6, { angle: Math.PI / 2, light: 0.7, palette: PAL_ROCK }, [0, 0],
      { delay, move: { x, y, ms: 160, then: () => { spawnPfx(F.bluntHit, x, y, { light: 0.9, palette: PAL_ROCK }, [0, -24]); sfx('smash'); } } });
    if (t) fall(t.x + 0.5, t.y + 0.5, 0); else fall(ex, ey, 0);
  } else if (id === 'wood') {                                        // 茨：地面を這う茨が伸びて、からみつく
    tiles.forEach(([x, y], k) => spawnPfx(F.thrust, x + 0.5 - dx, y + 0.5 - dy, { ...o, reach: 26, light: 0.8, palette: PAL_WOOD }, [0, -21], { delay: k * 50 }));
    if (t) spawnPfx(F.hexSigil, ex, ey, { light: 0.7, palette: PAL_WOOD }, [0, -47], { delay: tiles.length * 50, life: 700 });
  }
}

const nearOf = (e, skip = []) => DIRS.map(([dx, dy]) => enemyAt(e.x + dx, e.y + dy)).filter(n => n && !skip.includes(n));
const hitsOn = tiles => tiles.map(([x, y]) => enemyAt(x, y)).filter(Boolean);
const noHit = name => addLog(`${name}！ しかし何にも当たらなかった。`);
// 押す：from から離れる向きに n マス。ぶつかったら true（範囲攻撃に強い敵は動かない）
function pushAway(e, fx, fy, n, ignoreRes = false) {
  if (e.aoeRes && !ignoreRes) return false;
  const dx = Math.sign(e.x - fx), dy = Math.sign(e.y - fy);
  for (let k = 0; k < n; k++) {
    if (!enemies.includes(e)) return false;
    if (!canStepE(e, e.x, e.y, dx, dy) || occupied(e.x + dx, e.y + dy)) return true;
    e.x += dx; e.y += dy;
  }
  slideOnIce(e, dx, dy);
  return false;
}

const SPELL_RUN = {
  // 火球：燃焼。爆炎（周り）・業火（燃焼のターン）・火柱（貫通）・焦熱（燃えている敵に強い）
  fire(dir) {
    sfx('burn');
    const hits = hitsOn(spellTiles('fire', ...dir)); if (!hits.length) return noHit('火球');
    const tgt = has('e_fi5a') ? hits : [hits[0]], base = spellBase('fire', 0.8);
    const first = hits[0], fx = first.x, fy = first.y;
    tgt.forEach((e, k) => {
      let d = base;
      if (hasSts(e, 'burn') && has('e_fi5b')) d = Math.round(d * (1.3 + 0.1 * (R('e_fi5b') - 1)));   // 焦熱
      if (k > 0) d = aoeScale(e, d);
      if (spellHit(e, d, '火球', { col: SPELLS.fire.col, pal: PAL_FIRE })) inflictEnemy(e, 'burn', 3 + R('e_fi3b'));
    });
    if (has('e_fi3a')) {                                                           // 爆炎
      const c = 0.4 + 0.1 * (R('e_fi3a') - 1);
      for (const [ox, oy] of DIRS) { const n = enemyAt(fx + ox, fy + oy); if (n && !tgt.includes(n)) spellHit(n, aoeScale(n, Math.max(1, Math.round(base * c))), '爆炎', { col: SPELLS.fire.col, pal: PAL_FIRE }); }
    }
  },
  // 氷の矢：凍結。冷気（確率）・氷柱（貫通）・霜（鈍足）・凍てつく（長さ）・吹雪（周り）・砕氷（凍った敵に2倍）
  ice(dir) {
    sfx('bolt');
    const freezeTry = e => {
      if (!enemies.includes(e)) return;
      const p = 0.25 + 0.1 * R('e_ic2');                                          // ボスは inflictEnemy でさらに半分（status.js）
      if (chance(p)) inflictEnemy(e, 'freeze', rnd(1, 2) + R('e_ic4'));
      if (has('e_ic3b') && enemies.includes(e) && chance(0.3 + 0.1 * (R('e_ic3b') - 1))) inflictEnemy(e, 'slow', SLOW_TURNS, '霜！ ');
    };
    const hits = hitsOn(spellTiles('ice', ...dir));
    const tgt = has('e_ic3a') ? hits : hits.slice(0, 1), base = spellBase('ice', 0.8);
    if (!tgt.length && !has('e_ic5a')) return noHit('氷の矢');
    tgt.forEach((e, k) => {
      let d = base;
      if (has('e_ic5b') && hasSts(e, 'freeze')) { d *= 2; e.sts.freeze = 0; }       // 砕氷
      if (k > 0) d = aoeScale(e, d);
      if (spellHit(e, d, '氷の矢', { col: SPELLS.ice.col, pal: PAL_ICE })) freezeTry(e);
    });
    if (has('e_ic5a')) {                                                            // 吹雪
      const around = DIRS.map(([dx, dy]) => enemyAt(player.x + dx, player.y + dy)).filter(n => n && !tgt.includes(n));
      if (around.length) addLog('吹雪！');
      for (const n of around) if (spellHit(n, aoeScale(n, Math.round(base * 0.5)), '吹雪', { col: SPELLS.ice.col, pal: PAL_ICE })) freezeTry(n);
    }
  },
  // 水流：一直線の敵すべてを押し流して濡らす。激流（距離）・水圧（ぶつかると追加）・癒しの水・水浸し・津波（周り）・渦潮（足止め）
  water(dir) {
    sfx('slide');
    const hits = hitsOn(spellTiles('water', ...dir)), base = spellBase('water', 0.6), dist = 2 + R('e_wa2');
    const wash = (e, d) => {
      if (!spellHit(e, d, '水流', { col: SPELLS.water.col, pal: PAL_MANA })) return;
      inflictEnemy(e, 'wet', 5 + 3 * R('e_wa4'));
      const bumped = pushAway(e, player.x, player.y, dist);
      if (bumped && has('e_wa3a') && enemies.includes(e)) spellHit(e, Math.max(1, Math.round(d * 0.25 * R('e_wa3a'))), '水圧', { col: SPELLS.water.col, pal: PAL_MANA });
      if (has('e_wa5b') && enemies.includes(e) && chance(0.1 * R('e_wa5b'))) inflictEnemy(e, 'stun', rnd(1, 2), '渦潮！ ');
    };
    if (!hits.length && !has('e_wa5a')) noHit('水流');
    hits.slice().reverse().forEach((e, k, arr) => wash(e, arr.length - 1 - k > 0 ? aoeScale(e, base) : base));   // 奥から押す（手前の敵に詰まらないように）
    if (has('e_wa5a')) {                                                            // 津波
      const around = DIRS.map(([dx, dy]) => enemyAt(player.x + dx, player.y + dy)).filter(n => n && !hits.includes(n));
      if (around.length) addLog('津波！');
      for (const n of around) wash(n, aoeScale(n, base));
    }
    if (has('e_wa3b')) { const h = Math.max(1, Math.round(player.maxHp * 0.03 * R('e_wa3b'))); player.hp = Math.min(player.maxHp, player.hp + h); popup(player.x, player.y, '+' + h, COL.heal); }   // 癒しの水
  },
  // 旋風：周りの敵すべて（範囲攻撃）。竜巻（範囲）・鎌風（ダメージ）・天空（飛ぶ敵）・暴風（距離＋足止め）・真空（耐性無視）
  wind() {
    sfx('spin');
    const r = windRadius(), vac = has('e_wi5b');
    const tgt = visibleEnemies().filter(e => cheb(e.x, e.y, player.x, player.y) <= r && !e.dormant && !inWall(e))
      .sort((a, b) => cheb(b.x, b.y, player.x, player.y) - cheb(a.x, a.y, player.x, player.y));   // 遠い敵から（押し出しが詰まらないように）
    if (!tgt.length) return noHit('旋風');
    const base = spellBase('wind', 0.5 * (1 + 0.15 * R('e_wi3b')));
    for (const e of tgt) {
      let d = base;
      if (e.fly) d = Math.round(d * (1 + 0.5 * R('e_wi4')));                      // 天空
      if (!vac) d = aoeScale(e, d);
      if (!spellHit(e, d, '旋風', { col: SPELLS.wind.col, pal: PAL_WIND })) continue;
      const bumped = pushAway(e, player.x, player.y, 1 + (has('e_wi5a') ? 1 : 0), vac);
      if (bumped && has('e_wi5a') && enemies.includes(e)) inflictEnemy(e, 'stun', 1, '暴風！ ');
    }
  },
  // 岩石落とし：最初の敵に大ダメージ。岩砕き（防具）・落石（周り）・岩の守り・衝撃（足止め）・隕石（射程・威力）・石化の呪い
  rock(dir) {
    sfx('smash');
    const hits = hitsOn(spellTiles('rock', ...dir)); if (!hits.length) return noHit('岩石落とし');
    const e = hits[0], base = spellBase('rock', 1.2 * (has('e_ro5a') ? 1.3 : 1)), ex = e.x, ey = e.y;
    for (let n = 0; n < 2 * R('e_ro2'); n++) ARMOR_SLOTS.forEach(k => eWear(e, k));    // 岩砕き
    const alive = spellHit(e, base, '岩石落とし', { col: SPELLS.rock.col, pal: PAL_ROCK });
    if (alive && has('e_ro5b') && !e.boss && chance(0.05 + 0.03 * (R('e_ro5b') - 1))) inflictEnemy(e, 'stone', 1, '石化の呪い！ ');
    else if (alive && has('e_ro4') && chance(0.3 + 0.1 * (R('e_ro4') - 1))) inflictEnemy(e, 'stun', 1, '衝撃！ ');
    if (has('e_ro3a')) {                                                           // 落石
      const c = 0.3 + 0.1 * (R('e_ro3a') - 1);
      for (const [ox, oy] of DIRS) { const n = enemyAt(ex + ox, ey + oy); if (n && n !== e) spellHit(n, aoeScale(n, Math.max(1, Math.round(base * c))), '落石', { col: SPELLS.rock.col, pal: PAL_ROCK }); }
    }
    if (has('e_ro3b')) player.rockGuard = R('e_ro3b');                             // 岩の守り（combat.js の reduceDamage）
  },
  // 茨：吸収と足止め。生命樹（吸収）・茨の鞭（隣へ）・根縛り（確率）・森の加護・毒の棘・再生
  wood(dir) {
    sfx('blade');
    const hits = hitsOn(spellTiles('wood', ...dir));
    if (hits.length) {
      const e = hits[0], base = spellBase('wood', 0.7 * (has('e_wo4') && inGrove() ? 1.3 : 1));
      const sap = d => { const h = Math.max(1, Math.round(d * (0.2 + 0.1 * R('e_wo2')))); player.hp = Math.min(player.maxHp, player.hp + h); popup(player.x, player.y, '+' + h, COL.heal); };
      const nb = nearOf(e)[0];
      if (spellHit(e, base, '茨', { col: SPELLS.wood.col, pal: PAL_WOOD })) {
        if (chance(0.2 + 0.15 * R('e_wo3b'))) inflictEnemy(e, 'stun', rnd(1, 2), '根が絡みついた！ ');
        if (has('e_wo5a') && enemies.includes(e) && chance(0.3 + 0.1 * (R('e_wo5a') - 1))) inflictEnemy(e, 'poison', statusDuration('poison'), '毒の棘！ ');
      }
      sap(base);
      if (has('e_wo3a') && nb) spellHit(nb, aoeScale(nb, Math.round(base * (0.7 + 0.1 * (R('e_wo3a') - 1)))), '茨の鞭', { col: SPELLS.wood.col, pal: PAL_WOOD });   // 茨の鞭
    } else noHit('茨');
    if (has('e_wo5b')) { const h = Math.max(1, Math.round(player.maxHp * (0.02 + 0.01 * (R('e_wo5b') - 1)))); player.hp = Math.min(player.maxHp, player.hp + h); popup(player.x, player.y, '+' + h, COL.heal); }   // 再生
  },
  // 魔力弾（無属性）：攻撃力で決まる。貫通弾・遠当て・連射・拡散・狙い撃ち
  bolt(dir) {
    const tiles = spellTiles('bolt', ...dir), hits = hitsOn(tiles), tgt = has('e_mb3a') ? hits : hits.slice(0, 1);
    fxTech('bolt', dir, tiles, tgt);                                               // 光の円盤（pfx.js）
    if (!tgt.length) return noHit('魔力弾');
    const shots = 1 + (has('e_mb4') && chance(0.15 + 0.05 * (R('e_mb4') - 1)) ? 1 : 0);
    if (shots > 1) addLog('連射！');
    const first = tgt[0], fx0 = first.x, fy0 = first.y;
    for (let n = 0; n < shots; n++) tgt.forEach((e, k) => {
      if (!enemies.includes(e)) return;
      let d = spellBase('bolt', 0.5);                                               // 階数で決まる（MPあたりの火力はほかの魔法とそろえる）
      if (has('e_mb5b') && e.hp >= e.maxHp) d = Math.round(d * (1.3 + 0.1 * (R('e_mb5b') - 1)));   // 狙い撃ち
      if (k > 0) d = aoeScale(e, d);
      spellHit(e, d, '魔力弾', { col: COL.heal, fx: () => {} });
    });
    if (has('e_mb5a')) {                                                           // 拡散
      const base = Math.round(spellBase('bolt', 0.5) * 0.5);
      for (const [ox, oy] of DIRS) { const n = enemyAt(fx0 + ox, fy0 + oy); if (n && !tgt.includes(n)) spellHit(n, aoeScale(n, Math.max(1, base)), '拡散', { col: COL.heal, pal: PAL_ARCANE }); }
    }
  },
};
