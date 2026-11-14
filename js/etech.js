// Endless Rogue Dungeon — 敵の技
// 各ファイルは index.html の順に読み込まれ、トップレベルの宣言を共有する（ビルド不要）
//
// 敵はスタミナ（ST）・魔力（MP）を持ち、技を使うと減る。自然には回復せず、気力の水などのアイテムを使ったときだけ回復する
// 技の状態異常は B26F から（STATUS_FROM_FLOOR）。それより浅い階では、技はダメージなどだけ

const ENEMY_TECHS = {
  slime:  { name: '溶解液',   g: 'st', cost: 3, range: 1, mult: 1.0, rate: 0.3, sfx: 'burn',  acid: 2 },              // 防具の耐久を余分に削る
  bat:    { name: '超音波',   g: 'mp', cost: 3, range: 2, mult: 0.6, rate: 0.35, sfx: 'bolt', sts: 'conf', p: 0.4 },
  goblin: { name: '足払い',   g: 'st', cost: 3, range: 1, mult: 0.8, rate: 0.3, sfx: 'smash', sts: 'stun', p: 0.35 },
  skel:   { name: '呪いの剣', g: 'mp', cost: 4, range: 1, mult: 1.1, rate: 0.3, sfx: 'blade', sts: 'poison', p: 0.4 },
  golem:  { name: '石の眼',   g: 'mp', cost: 5, range: 4, mult: 0.7, rate: 0.25, sfx: 'wave', sts: 'stone', p: 0.15 },
};
const DEEP_TECH_RATE = 0.15;   // 状態異常が出る階（B26F〜）では、技を使う確率がこれだけ上がる
// 敵が生まれたときのST・MP（深い階ほど多い。ボスは3倍）
const ENEMY_GAUGE = { slime: 6, bat: 6, goblin: 6, skel: 8, golem: 10 };
function giveEnemyGauge(e) {
  const t = ENEMY_TECHS[e.id]; if (!t) return e;
  const n = Math.round((ENEMY_GAUGE[e.id] || 6) * (1 + 0.05 * (floor - 1)) * (e.boss ? 3 : 1));
  e.maxSt = e.st = t.g === 'st' ? n : 0;
  e.maxMp = e.mp = t.g === 'mp' ? n : 0;
  return e;
}
// 縦・横・斜めの一直線で、間に障害物や他の敵がなく、range マス以内に旅人がいるか（扉の向こうへは届かない）
function lineToPlayer(e, range) {
  const ddx = player.x - e.x, ddy = player.y - e.y, dist = cheb(e.x, e.y, player.x, player.y);
  if (dist < 1 || dist > range || !(ddx === 0 || ddy === 0 || Math.abs(ddx) === Math.abs(ddy))) return false;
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
// 気力の水・気力の秘薬：技に足りないときだけ飲む
function enemyDrink(e, t) {
  if ((e[t.g] || 0) >= t.cost) return false;
  const i = (e.bag || []).findIndex(it => it.id === 'ether' || it.id === 'elixir'); if (i < 0) return false;
  const it = e.bag.splice(i, 1)[0];
  if (it.id === 'elixir') { e.maxSt += 2; e.maxMp += 2; e.st = e.maxSt; e.mp = e.maxMp; } else { e.st = Math.min(e.maxSt, e.st + 10); e.mp = Math.min(e.maxMp, e.mp + 10); }
  if (seenBy(e)) { addLog(`${e.name}は${it.name}を飲んだ。`); popup(e.x, e.y, '+ST/MP', COL.heal); interrupt = true; }
  return true;
}
// 敵の技：使えたら 'zap'（見せ方は雷と同じ：描画して少し間をあける）を返す
function enemyTech(e) {
  const t = ENEMY_TECHS[e.id]; if (!t || !seenBy(e)) return null;
  if (!lineToPlayer(e, t.range)) return null;
  if (enemyDrink(e, t)) return 'zap';
  if ((e[t.g] || 0) < t.cost || !chance(t.rate + (floor >= STATUS_FROM_FLOOR ? DEEP_TECH_RATE : 0))) return null;
  e[t.g] -= t.cost;
  sfx(t.sfx);
  if (Math.random() > e.hit - 0.05 * R('w_int1')) { addLog(`${e.name}の${t.name}！ しかし外れた。`); return 'zap'; }
  if (player.eq.anklet && Math.random() < accVal('anklet') * 0.05) { addLog(`${e.name}の${t.name}！ ひらりとかわした。`); popup(player.x, player.y, 'MISS', COL.heal); wear('anklet'); return 'zap'; }
  if (dodgeBySkill()) { addLog(`${e.name}の${t.name}！ 見切った。`); popup(player.x, player.y, 'MISS', COL.heal); return 'zap'; }
  let d = calcDamage(eAtk(e) * t.mult, effDef());
  if (player.eq.belt) { d = Math.max(1, d - accVal('belt')); wear('belt'); }
  d = reduceDamage(d);
  popup(player.x, player.y, d, COL.hp); fxHurt(e);
  addLog(`${e.name}の${t.name}！ ${d}のダメージを受けた。`);
  hurtPlayer(d);
  if (t.acid) { for (let n = 0; n < t.acid; n++) ARMOR_SLOTS.forEach(k => wear(k)); if (ARMOR_SLOTS.some(k => player.eq[k])) addLog('防具が溶かされた！'); }
  if (player.hp > 0 && t.sts) inflictPlayer(t.sts, e, t.p);
  interrupt = true;
  return 'zap';
}
