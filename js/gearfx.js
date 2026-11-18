// Endless Rogue Dungeon — 装備のランダム性：補正の当たり・外れ、追加効果、名前つきのレア装備
// 各ファイルは index.html の順に読み込まれ、トップレベルの宣言を共有する（ビルド不要）
// 装備を作る makeItem（player.js）から rollGear を呼ぶ。効果の中身は it.fx（効果の id の配列）に持つ

// ===== ① 補正の当たり・外れ =====
const LUCK_GOOD = 0.1, LUCK_BAD = 0.1;   // 当たり：補正さらに+2〜+3／外れ：さらに-1〜-2
const LUCK_SHALLOW = 5;                  // この階までは控えめ：当たり+1〜+2／外れ-1（序盤に当たりの木の棒が鉄の斧並みにならないように）

// ===== ② 追加効果（武器と防具だけ。アクセサリーはもともと効果を持つので付かない） =====
// group が同じ効果は1つの装備に1つまで（属性・状態異常の耐性など）
const GEAR_FX = {
  // 武器
  crit:    { on: 'weapon', name: '会心', desc: '会心の確率+5%' },
  drain:   { on: 'weapon', name: '吸収', desc: '与えたダメージの5%だけHPが回復' },
  fire:    { on: 'weapon', name: '炎',   group: 'wel', el: 'fire',    desc: '火の追加ダメージ（攻撃の15%。火が弱点の敵には1.5倍）' },
  ice:     { on: 'weapon', name: '氷',   group: 'wel', el: 'ice',     desc: '氷の追加ダメージ（攻撃の15%。氷が弱点の敵には1.5倍）' },
  thunder: { on: 'weapon', name: '雷',   group: 'wel', el: 'thunder', desc: '雷の追加ダメージ（攻撃の15%。雷が弱点の敵には1.5倍）' },
  pierce:  { on: 'weapon', name: '貫通', desc: '敵の防御を10%無視' },
  multi:   { on: 'weapon', name: '連撃', desc: '5%で2回攻撃' },
  // 防具
  guard:   { on: 'armor', name: '守護', desc: '受けるダメージ-5%' },
  vital:   { on: 'armor', name: '活力', desc: '最大HP+10（装備している間）' },
  rfire:   { on: 'armor', name: '耐火', group: 'rel', el: 'fire',    desc: '火の攻撃のダメージ-30%' },
  rice:    { on: 'armor', name: '耐氷', group: 'rel', el: 'ice',     desc: '氷の攻撃のダメージ-30%' },
  rthunder:{ on: 'armor', name: '耐雷', group: 'rel', el: 'thunder', desc: '雷の攻撃のダメージ-30%' },
  rpoison: { on: 'armor', name: '耐毒', group: 'rst', sts: 'poison', desc: '毒にかかりにくい（+30%で防ぐ）' },
  rstun:   { on: 'armor', name: '不動', group: 'rst', sts: 'stun',   desc: '足止めにかかりにくい（+30%で防ぐ）' },
  rconf:   { on: 'armor', name: '明鏡', group: 'rst', sts: 'conf',   desc: '混乱にかかりにくい（+30%で防ぐ）' },
  sturdy:  { on: 'armor', name: '頑丈', desc: '30%で耐久が減らない' },
};
const FX_ONE = 0.3, FX_TWO = 0.1;                        // 1個つく確率・2個つく確率（深い階ほど2個が増える）
const fxTwoRate = f => FX_TWO + Math.min(0.1, f * 0.002); // 50F で最大の20%

// ===== ③ 名前つきのレア装備：基本の形はその階でいちばん強い同じ部位の装備（深い階でも使える） =====
const RARE_RATE = f => f >= 26 ? 0.02 : 0.01;
const RARE_GEAR = [
  { name: '風切りの剣',   slot: 'weapon', fx: ['crit', 'multi'] },
  { name: '紅蓮の刃',     slot: 'weapon', fx: ['fire', 'drain'] },
  { name: '雷鳴の槌',     slot: 'weapon', fx: ['thunder', 'pierce'] },
  { name: '魔女の外套',   slot: 'body',   fx: ['vital', 'rfire'] },
  { name: '旅人の守り',   slot: 'shield', fx: ['guard', 'sturdy'] },
  { name: '霜踏みの靴',   slot: 'feet',   fx: ['rice', 'rstun'] },
];
const RARE_BONUS = 3, RARE_DUR = 1.5;

const fxKind = slot => slot === 'weapon' ? 'weapon' : ARMOR_SLOTS.includes(slot) ? 'armor' : null;

// 装備を作るときの仕上げ（makeItem から）。レアになったら別の種類に差し替えた物を返す
function rollGear(it, t, rng) {
  const r = () => rng(0, 9999) / 10000;
  // ③ レア
  if (fxKind(t.slot) && r() < RARE_RATE(floor)) {
    const rare = RARE_GEAR[rng(0, RARE_GEAR.length - 1)];
    const base = bestGearType(rare.slot) || t;
    const ri = { ...base, name: rare.name, rare: true, fx: rare.fx.slice(), bonus: RARE_BONUS };
    ri.durMax = ri.durNow = Math.round(rng(base.dur[0], base.dur[1]) * RARE_DUR);
    ri.desc = `名のある装備。${base.name}と同じ形をしている。`;
    return ri;
  }
  // ① 当たり・外れ
  const lk = r();
  const shallow = floor <= LUCK_SHALLOW;
  if (lk < LUCK_GOOD) it.bonus += shallow ? rng(1, 2) : rng(2, 3);
  else if (lk < LUCK_GOOD + LUCK_BAD) it.bonus -= shallow ? 1 : rng(1, 2);
  // ② 追加効果
  const kind = fxKind(t.slot);
  if (kind) {
    const q = r(), n = q < fxTwoRate(floor) ? 2 : q < fxTwoRate(floor) + FX_ONE ? 1 : 0;
    const fx = [];
    for (let k = 0; k < n; k++) {
      const cand = Object.keys(GEAR_FX).filter(id => GEAR_FX[id].on === kind && !fx.includes(id) && !(GEAR_FX[id].group && fx.some(o => GEAR_FX[o].group === GEAR_FX[id].group)));
      if (cand.length) fx.push(cand[rng(0, cand.length - 1)]);
    }
    if (fx.length) it.fx = fx;
  }
  return it;
}

// ===== 表示 =====
const fxTag = it => it.fx && it.fx.length ? `【${it.fx.map(id => GEAR_FX[id].name).join('・')}】` : '';
const fxDesc = it => it.fx && it.fx.length ? it.fx.map(id => `${GEAR_FX[id].name}：${GEAR_FX[id].desc}`).join('／') : '';
// 持ち物の一覧用（補正を緑・赤、レアの名前を金色に）
function itemLabelHtml(it) {
  if (!it.slot) return itemLabel(it);
  const nm = it.rare ? `<span class="rare">${it.name}</span>` : it.name;
  const bn = it.bonus ? `<span class="${it.bonus > 0 ? 'bplus' : 'bminus'}">${sign(it.bonus)}</span>` : '';
  return `<span>${nm}${bn}${fxTag(it)}（耐久${it.durNow}）</span>`;   // 1つの塊にする（ボタンの中の間隔があかないように）
}

// ===== 効果の数：装備しているものから =====
function fxCount(id) {
  let n = 0;
  for (const s of SLOTS) { const e = player.eq[s.key]; if (e && e.fx && e.fx.includes(id)) n++; }
  return n;
}
// 攻撃のとき（combat.js の playerAttack）
const fxCrit = () => 0.05 * fxCount('crit');
const fxPierce = () => Math.min(0.5, 0.1 * fxCount('pierce'));
function fxElemExtra(e, d) {                                // 武器の属性の追加ダメージ
  const w = player.eq.weapon; if (!w || !w.fx) return 0;
  const id = w.fx.find(o => GEAR_FX[o].group === 'wel'); if (!id) return 0;
  return Math.max(1, Math.round(d * 0.15 * elemMul(e, GEAR_FX[id].el)));
}
function fxAfterHit(d) {                                    // 吸収
  const n = fxCount('drain'); if (!n || player.hp >= player.maxHp) return;
  const h = Math.min(player.maxHp - player.hp, Math.max(1, Math.round(d * 0.05 * n)));
  player.hp += h; popup(player.x, player.y - 0.4, '+' + h, COL.heal);
}
const fxMulti = () => chance(0.05 * fxCount('multi'));
// 受けるとき（combat.js の reduceDamage）。hitEl＝いま受けている攻撃の属性（攻撃する側が直前に入れる）
let hitEl = null;
function fxGuardMul() {
  let m = 1 - 0.05 * fxCount('guard');
  if (hitEl) for (const id of ['rfire', 'rice', 'rthunder']) if (GEAR_FX[id].el === hitEl) m -= 0.3 * fxCount(id);
  hitEl = null;
  return m;
}
const fxResist = k => 0.3 * fxCount({ poison: 'rpoison', stun: 'rstun', conf: 'rconf' }[k] || '-');
const fxSturdy = it => !!(it && it.fx && it.fx.includes('sturdy') && chance(0.3));
// 活力：最大HPに反映（装備・外す・壊れるのどれでも合うように、表示のたびに差分を足し引きする）
function syncVital() {
  if (!player) return;
  const want = 10 * fxCount('vital'), had = player.vitalHp || 0;
  if (want === had) return;
  player.maxHp += want - had; player.vitalHp = want;
  player.hp = Math.max(1, Math.min(player.hp, player.maxHp));
}
