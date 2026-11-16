// Endless Rogue Dungeon — フロアの出来事：モンスターハウス・特殊フロア・罠・範囲攻撃に強い敵
// 各ファイルは index.html の順に読み込まれ、トップレベルの宣言を共有する（ビルド不要）
//
// ・どれもシード＋階数で決まる（同じシードなら同じ階に同じ出来事・同じ罠）。乱数は '#ev' 専用の列を使うので、
//   これまでのマップ・敵・アイテムの配置は変わらない
// ・ボス階には何も起きない
// ・状態は floorEvent と traps に持ち、中断セーブ・救助待ち・巻き戻しの記録に入れる（save.js）

// ===== 特殊フロア（超低確率・その階だけ） =====
const SPECIAL_FROM = 5, SPECIAL_CHANCE = 0.02;
const SPECIALS = {
  demon: { name: '魔神の力',     col: '#ff5a5a', tint: [170, 20, 30, 0.30], sfx: 'omen',
           intro: 'このフロアは魔神の魔力に満ちている……', desc: '敵のHP1.5倍・攻撃1.3倍。経験値とゴールドは2倍' },
  dark:  { name: '暗闇のフロア', col: '#a8aed0', tint: [0, 0, 12, 0.45], sfx: 'omen',
           intro: 'このフロアは闇が深いようだ……', desc: '部屋でも周囲2マスしか見えない。アイテムが多い' },
  gold:  { name: '黄金のフロア', col: '#ffd36b', tint: [255, 200, 60, 0.16], sfx: 'coin',
           intro: 'このフロアは黄金の輝きに包まれている……', desc: 'ゴールドの山が多く、敵は必ずゴールドを落とす（2倍）' },
  quiet: { name: '静寂のフロア', col: '#8fd0ff', tint: [60, 120, 200, 0.18], sfx: 'omen',
           intro: 'このフロアはしんと静まり返っている……', desc: '敵は眠っていて、新しく湧かない' },
};
const DEMON = { hp: 1.5, atk: 1.3, exp: 2, gold: 2 };

// ===== モンスターハウス =====
const MH_FROM = 51, MH_CHANCE = 0.07;                // 50階のボスを倒したあとから

// ===== 罠：踏むまで見えない。一度踏むと見えるようになり、その後も踏めば作動する。敵は踏まない =====
const TRAPS = {
  pit:    { name: '落とし穴',     ch: '穴', col: '#c9a26a', from: 51, w: 3 },
  warp:   { name: 'ワープの罠',   ch: '飛', col: '#6fa8ff', from: 51, w: 3 },
  mine:   { name: '地雷',         ch: '爆', col: '#ff6a4a', from: 53, w: 2 },
  rust:   { name: '錆びの罠',     ch: '錆', col: '#c07a3a', from: 55, w: 3 },
  arrow:  { name: '毒矢の罠',     ch: '毒', col: '#7ac35a', from: 57, w: 3 },
  sleep:  { name: '眠りガスの罠', ch: '眠', col: '#d99ae0', from: 60, w: 2 },
  summon: { name: '召喚の罠',     ch: '召', col: '#e0d060', from: 65, w: 2 },
};
const TRAP_FROM = 51;                       // 罠も50階のボスを倒したあとから
const TRAP_MAX = 10, TRAP_MAX_AT = 151;     // フロアの罠の上限：51Fの2個から少しずつ増え、151Fで最大10個。実際の数は0〜上限からランダム
const trapsPerFloor = f => f < TRAP_FROM ? 0 : Math.min(TRAP_MAX, 2 + Math.floor((f - TRAP_FROM) * (TRAP_MAX - 2) / (TRAP_MAX_AT - TRAP_FROM)));
const MINE_DMG = 30;                        // 地雷の周りの敵へのダメージ（範囲攻撃）
const RUST_WEAR = 3;                        // 錆びの罠で減る耐久

let floorEvent = null;                      // { special, mh: 部屋番号, mhWoke }
let traps = [];                             // [{ x, y, id, shown }]
let trapFell = false;                       // 落とし穴で階が変わった（このターンの残りの処理を飛ばす）
let dbgNextEvent = null;                    // デバッグ：次の階の出来事を指定
const isSpecial = k => !!(floorEvent && floorEvent.special === k);
const trapAt = (x, y) => traps.find(t => t.x === x && t.y === y);
const knownTrapAt = (x, y) => { const t = trapAt(x, y); return t && t.shown ? t : null; };

// ===== 階に降りたときに決める（enterFloor から。敵・アイテム・ゴールドを置いたあと） =====
function setupFloorEvents(startRoom) {
  floorEvent = {}; traps = [];
  const saved = genRand;
  genRand = mulberry32(hashStr(seed + '#' + floor + '#ev'));
  try {
    const specialRoll = genRand(), specialPick = genRand(), mhRoll = genRand();   // 先に引いておく（スキルや持ち物で結果が変わらないように）
    const ks = Object.keys(SPECIALS);
    if (floor >= SPECIAL_FROM && specialRoll < SPECIAL_CHANCE) floorEvent.special = ks[Math.floor(specialPick * ks.length)];
    let wantMh = floor >= MH_FROM && mhRoll < MH_CHANCE;
    if (dbgNextEvent) { if (dbgNextEvent.special) floorEvent.special = dbgNextEvent.special; if (dbgNextEvent.mh) wantMh = true; dbgNextEvent = null; }
    if (floorEvent.special) applySpecial(floorEvent.special);
    if (wantMh) {
      const cand = rooms.map((_, i) => i).filter(i => i !== startRoom && rooms[i].w * rooms[i].h >= 12);
      if (cand.length) { floorEvent.mh = cand[grnd(0, cand.length - 1)]; fillMonsterHouse(floorEvent.mh); }
    }
    placeTraps();
  } finally { genRand = saved; }
}

function freeTilesIn(r) {
  const out = [];
  for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++)
    if (plainFloor(x, y) && !occupied(x, y) && !itemAt(x, y) && !trapAt(x, y) && !(x === stairs.x && y === stairs.y)) out.push({ x, y });
  return out;
}
function randomFloorItem(p) {
  const pool = itemPool(floor), total = pool.reduce((a, t) => a + t.w, 0);
  let roll = grnd(0, total - 1), t = pool[0];
  for (const tt of pool) { if (roll < tt.w) { t = tt; break; } roll -= tt.w; }
  return { ...makeItem(t.id, grnd), x: p.x, y: p.y };
}
const goldItem = (p, amount) => ({ id: 'gold', icon: 'gold', col: 'acc', name: `${amount}ゴールド`, amount, x: p.x, y: p.y });
function scatter(n, make) {                                          // ランダムな部屋の空いている床に n 個
  for (let k = 0, tries = 0; k < n && tries < n * 20; tries++) {
    const r = rooms[grnd(0, rooms.length - 1)];
    const p = { x: grnd(r.x, r.x + r.w - 1), y: grnd(r.y, r.y + r.h - 1) };
    if (!plainFloor(p.x, p.y) || itemAt(p.x, p.y) || occupied(p.x, p.y) || (p.x === stairs.x && p.y === stairs.y)) continue;
    items.push(make(p)); k++;
  }
}

function demonize(e) {
  if (e.demon) return;
  e.demon = true;
  e.maxHp = e.hp = Math.round(e.maxHp * DEMON.hp);
  e.atk = Math.round(e.atk * DEMON.atk);
}
function applySpecial(k) {
  if (k === 'demon') enemies.forEach(demonize);                      // これから湧く敵も spawnEnemy で強化される
  if (k === 'dark') scatter(3, randomFloorItem);
  if (k === 'gold') scatter(grnd(4, 6), p => goldItem(p, goldPile(floor, grnd)));
  if (k === 'quiet') enemies.forEach(e => { if (!e.dormant) e.sleep = 'near'; });
}

// モンスターハウス：部屋に眠った敵とアイテムをぎっしり。旅人が部屋に入ると一斉に目を覚ます
function fillMonsterHouse(ri) {
  const free = gshuffle(freeTilesIn(rooms[ri]));
  const n = Math.min(Math.floor(free.length * 0.45), 6 + Math.floor(floor / 8), 12);
  for (let i = 0; i < n && free.length; i++) {
    const e = spawnEnemy(free.pop());
    if (!e.dormant) e.sleep = 'mh';
    enemies.push(e);
  }
  for (let i = grnd(3, 5); i > 0 && free.length; i--) items.push(randomFloorItem(free.pop()));
  for (let i = grnd(1, 2); i > 0 && free.length; i--) items.push(goldItem(free.pop(), goldPile(floor, grnd)));
}

function placeTraps() {
  const pool = Object.entries(TRAPS).filter(([, t]) => t.from <= floor);
  if (!pool.length) return;
  const total = pool.reduce((a, [, t]) => a + t.w, 0);
  const pick = () => { let roll = grnd(0, total - 1); for (const [id, t] of pool) { if ((roll -= t.w) < 0) return id; } return pool[0][0]; };
  const put = r => {
    for (let t = 0; t < 30; t++) {
      const x = grnd(r.x, r.x + r.w - 1), y = grnd(r.y, r.y + r.h - 1);
      if (!plainFloor(x, y) || trapAt(x, y) || itemAt(x, y) || enemyAt(x, y) || (x === stairs.x && y === stairs.y) || cheb(x, y, player.x, player.y) <= 1) continue;
      traps.push({ x, y, id: pick(), shown: false }); return;
    }
  };
  if (floorEvent.mh != null) { put(rooms[floorEvent.mh]); put(rooms[floorEvent.mh]); }
  for (let i = grnd(0, trapsPerFloor(floor)); i > 0; i--) put(rooms[grnd(0, rooms.length - 1)]);   // 0〜上限のどれか（同じ確率）
}

// 降り立ったときの知らせ（特殊フロア）
function announceFloorEvent() {
  if (!floorEvent || !floorEvent.special) return;
  const s = SPECIALS[floorEvent.special];
  addLog(`<span class="log-special" style="--c:${s.col}">${s.intro}</span>`);                // 特別な通知ログ（枠つき）
  eventBanner(s.name, s.col); sfx(s.sfx);
}
const floorEventLine = () => floorEvent && floorEvent.special ? `<br><span style="color:${SPECIALS[floorEvent.special].col}">${SPECIALS[floorEvent.special].name}</span>：${SPECIALS[floorEvent.special].desc}` : '';

// ===== 毎ターン（endTurn から）：モンスターハウスの部屋に入ったか =====
function monsterHouseCheck() {
  if (!floorEvent || floorEvent.mh == null || floorEvent.mhWoke) return;
  if (roomOf[player.y][player.x] !== floorEvent.mh) return;
  floorEvent.mhWoke = true;
  for (const e of enemies) if (e.sleep === 'mh') delete e.sleep;
  addLog('<span class="log-event" style="color:#ff7a5a">モンスターハウスだ！</span>');
  eventBanner('モンスターハウスだ！', '#ff7a5a'); sfx('alarm');
  interrupt = true;
}

// 眠っている敵の番：傷つけられるか（静寂のフロアでは隣に来られて5割で）目を覚ます。起きたターンは動かない
function sleepTurn(e) {
  const near = e.sleep === 'near' && cheb(e.x, e.y, player.x, player.y) <= 1 && chance(0.5);
  if (e.hp < e.maxHp || near) {
    delete e.sleep;
    if (seenBy(e)) { addLog(`${e.name}が目を覚ました！`); popup(e.x, e.y, '!', COL.hp); interrupt = true; }
  }
}

// ===== 範囲攻撃に強い敵（aoeRes＝範囲攻撃のダメージを減らす割合）。押し返しも効かない =====
// 範囲攻撃：回転斬り・衝撃波・鎌鼬・爆発の巻物・地雷・連鎖雷・薙ぎ払い、二段突きと貫く雷の2体目以降
function aoeScale(e, d) {
  if (!e.aoeRes) return d;
  if (!e.aoeNoted && seenBy(e)) { e.aoeNoted = true; addLog(`${e.name}は甲羅に身を縮めた。範囲攻撃が効きにくい！`); }
  return Math.max(1, Math.round(d * (1 - e.aoeRes)));
}
const aoeCol = (e, col) => e.aoeRes ? COL.muted : col;               // 減ったダメージは灰色で出す

// ===== 罠を踏む（プレイヤーが移動し終えたマスで）。落とし穴で階が変わったら true =====
function stepTrap() {
  const t = trapAt(player.x, player.y);
  if (!t || dead) return false;
  const T = TRAPS[t.id];
  t.shown = true; interrupt = true; cancelWalk(); stopRepeat();
  if (chance(0.1 * R('c_tr2'))) { addLog(`身のこなし！ ${T.name}をかわした。`); popup(player.x, player.y, 'かわした', COL.heal); return false; }
  sfx('trap'); popup(player.x, player.y, T.ch, T.col);
  addLog(`<span style="color:${T.col}">${T.name}</span>を踏んだ！`);
  if (t.id === 'pit') {
    const d = Math.min(player.hp - 1, trapDmg(Math.max(1, Math.ceil(player.maxHp * 0.05))));
    if (d > 0) { hurtPlayer(d); }
    addLog(`穴に落ちた！${d > 0 ? ` ${d}のダメージを受けた。` : ''}`);
    floor++; sfx('stairs'); trapFell = true;
    enterFloor();
    return true;
  }
  if (t.id === 'warp') {
    const r = warpRoom();
    for (let n = 0; n < 50; n++) {
      const x = rnd(r.x, r.x + r.w - 1), y = rnd(r.y, r.y + r.h - 1);
      if (!occupied(x, y) && plainFloor(x, y) && !trapAt(x, y)) { player.x = x; player.y = y; break; }
    }
    addLog('どこかへ飛ばされた。'); sfx('warp'); computeVis(); pickUp();
  } else if (t.id === 'mine') {
    sfx('blast');
    const d = trapDmg(Math.floor(player.hp / 2));                      // HPが半分に（倒れはしない。受け身で減る）
    if (d > 0) { popup(player.x, player.y, d, COL.hp); hurtPlayer(d); }
    addLog(`爆発した！${d > 0 ? `${d}のダメージを受けた。` : ''}`);
    for (const [dx, dy] of DIRS) {
      const e = enemyAt(player.x + dx, player.y + dy); if (!e) continue;
      const ed = aoeScale(e, MINE_DMG);
      e.hp -= ed; popup(e.x, e.y, ed, aoeCol(e, COL.fg)); fxBurn(e);
      if (e.hp <= 0) killEnemy(e, `爆風で${e.name}に${ed}のダメージ。`); else addLog(`爆風で${e.name}に${ed}のダメージ。`);
    }
  } else if (t.id === 'rust') {
    const slots = ['weapon', ...ARMOR_SLOTS].filter(k => player.eq[k]);
    if (!slots.length) addLog('しかし錆びる物を身につけていなかった。');
    else {
      const k = slots[rnd(0, slots.length - 1)], it = player.eq[k];
      addLog(`${itemName(it)}が錆びた！ 耐久が${RUST_WEAR}減った。`);
      for (let n = 0; n < RUST_WEAR && player.eq[k] === it; n++) wear(k);
    }
  } else if (t.id === 'arrow') {
    const d = reduceDamage(trapDmg(3 + Math.floor(floor / 5)));
    popup(player.x, player.y, d, COL.hp); addLog(`矢が刺さった！ ${d}のダメージを受けた。`); hurtPlayer(d);
    if (player.hp > 0) inflictPlayer('poison', null, 1, true);
  } else if (t.id === 'sleep') {
    addLog('眠りガスを吸い込んだ……');
    inflictPlayer('stun', null, 1, true);
  } else if (t.id === 'summon') {
    let n = rnd(2, 3), made = 0;
    for (const [dx, dy] of gshuffleR(DIRS.slice())) {
      if (n <= 0) break;
      const x = player.x + dx, y = player.y + dy;
      if (!plainFloor(x, y) || occupied(x, y) || !canStep(player.x, player.y, dx, dy)) continue;
      const e = spawnEnemy({ x, y }); e.dormant = false; enemies.push(e); n--; made++;
    }
    addLog(made ? '魔物が呼び寄せられた！' : 'しかし何も現れなかった。');
  }
  return false;
}
const gshuffleR = arr => { for (let i = arr.length - 1; i > 0; i--) { const j = rnd(0, i); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };

const trapDmg = d => d <= 0 ? d : Math.max(1, Math.round(d * Math.max(0, 1 - 0.2 * R('c_tr3b'))));   // 受け身

// ===== 罠のスキル（共通系統「罠」） =====
function revealTrap(t) { if (t.shown) return false; t.shown = true; seen.add(idx(t.x, t.y)); return true; }
// 罠察知（周囲Nマス）・見透かし（いる部屋の罠すべて）。computeVis のたびに呼ぶ
function senseTraps() {
  if (!traps.length || !player) return;
  const r = R('c_tr1'), rid = has('c_tr5b') && inb(player.x, player.y) ? roomOf[player.y][player.x] : -1;
  if (!r && rid < 0) return;
  let n = 0;
  for (const t of traps) {
    if (t.shown) continue;
    if ((r && cheb(t.x, t.y, player.x, player.y) <= r) || (rid >= 0 && roomOf[t.y][t.x] === rid)) { revealTrap(t); n++; }
  }
  if (n) { addLog(`${has('c_tr5b') && rid >= 0 ? '見透かし' : '罠察知'}！ 罠を見つけた。`); interrupt = true; }
}
// 罠の勘：階に降りたとき、まだ見えていない罠をランクの数だけ見つける
function trapIntuition() {
  let n = 0;
  for (let k = 0; k < R('c_tr4'); k++) { const hid = traps.filter(t => !t.shown); if (!hid.length) break; revealTrap(hid[rnd(0, hid.length - 1)]); n++; }
  if (n) addLog(`罠の勘！ 罠を${n}個見つけた。`);
}
// 罠外し：見つけた罠に向かって攻撃する（敵がいないとき）。外せたら／試したら true
function disarmTrap(dx, dy) {
  const t = knownTrapAt(player.x + dx, player.y + dy);
  if (!t || !has('c_tr3a')) return false;
  if (chance(0.5 + 0.1 * (R('c_tr3a') - 1))) { traps.splice(traps.indexOf(t), 1); addLog(`罠外し！ ${TRAPS[t.id].name}を外した。`); popup(t.x, t.y, '解除', COL.heal); sfx('equip'); }
  else addLog(`${TRAPS[t.id].name}を外そうとしたが、うまくいかなかった。`);
  return true;
}
// 罠使い：見つけた罠を敵が踏むと作動する（召喚の罠は作動しない）
function enemyStepTrap(e) {
  if (!has('c_tr5a') || e.fly || e.phase) return;
  const t = knownTrapAt(e.x, e.y);
  if (!t || t.id === 'summon') return;
  const T = TRAPS[t.id], seenIt = seenBy(e);
  if (seenIt) { addLog(`罠使い！ ${e.name}が<span style="color:${T.col}">${T.name}</span>を踏んだ！`); popup(e.x, e.y, T.ch, T.col); sfx('trap'); }
  if (t.id === 'pit') {
    if (e.boss) return;
    enemies.splice(enemies.indexOf(e), 1);
    if (seenIt) addLog(`${e.name}は穴に落ちていった。`);
  } else if (t.id === 'warp') {
    const r = rooms[rnd(0, rooms.length - 1)];
    for (let n = 0; n < 50; n++) { const x = rnd(r.x, r.x + r.w - 1), y = rnd(r.y, r.y + r.h - 1); if (plainFloor(x, y) && !occupied(x, y)) { e.x = x; e.y = y; break; } }
  } else if (t.id === 'mine') {
    sfx('blast');
    const hit = [e, ...DIRS.map(([dx, dy]) => enemyAt(e.x + dx, e.y + dy)).filter(Boolean)];
    for (const o of hit) {
      const d = o === e ? Math.max(1, Math.floor(o.hp / 2)) : aoeScale(o, MINE_DMG);
      o.hp -= d; popup(o.x, o.y, d, aoeCol(o, COL.fg)); fxBurn(o);
      if (o.hp <= 0) killEnemy(o, `爆発で${o.name}に${d}のダメージ。`);
    }
    if (cheb(e.x, e.y, player.x, player.y) <= 1 && player.hp > 0) { const d = trapDmg(Math.floor(player.hp / 4)); if (d > 0) { popup(player.x, player.y, d, COL.hp); addLog(`爆風に巻き込まれて${d}のダメージを受けた。`); hurtPlayer(d); } }
  } else if (t.id === 'rust') {
    const slots = ['weapon', ...ARMOR_SLOTS].filter(k => e.eq[k]);
    if (slots.length) { const k = slots[rnd(0, slots.length - 1)]; for (let n = 0; n < RUST_WEAR; n++) eWear(e, k); }
  } else if (t.id === 'arrow') {
    const d = 3 + Math.floor(floor / 5);
    e.hp -= d; popup(e.x, e.y, d, COL.fg);
    if (e.hp <= 0) killEnemy(e, `矢が${e.name}に刺さった。`); else inflictEnemy(e, 'poison', statusDuration('poison'));
  } else if (t.id === 'sleep') {
    inflictEnemy(e, 'stun', rnd(1, 2));
  }
}

// ===== フロアの滞在上限：同じ階に STAY_LIMIT ターンいると力尽きる（ボス階は数えない） =====
// 予兆は3回（STAY_OMENS のターン）。世界観「深く潜るほど世界から命が吸い取られていく」に合わせた文
const STAY_LIMIT = 1000;
const STAY_OMENS = [
  [700, 'どこからか、命を吸われるような気配がする……'],
  [800, '足元の闇がざわめいている。この階に長く居すぎたようだ……'],
  [900, '命が吸い取られていく……早くこの階を離れなければ。'],
];
const STAY_COL = '#c08cff';
function stayCheck() {
  if (dead || player.hp <= 0 || isReturnFloor(floor)) return false;
  const omen = STAY_OMENS.find(([t]) => t === floorTurns);
  if (omen) { addLog(`<span class="log-special" style="--c:${STAY_COL}">${omen[1]}</span>`); sfx('omen'); interrupt = true; return false; }
  if (floorTurns < STAY_LIMIT) return false;
  addLog(`<span class="log-special" style="--c:${STAY_COL}">この階に命を吸い尽くされた……</span>`);
  eventBanner('命を吸い尽くされた', STAY_COL);
  player.hp = 0;                                                     // 不屈・不死鳥・再起でも踏みとどまれない（巻き戻しは効く）
  return true;
}
// 救助されて復活したとき：上限で倒れていたら、残り300ターン（最初の予兆の時点）まで戻す
function stayAfterRevive() { if (floorTurns >= STAY_OMENS[0][0]) floorTurns = STAY_OMENS[0][0]; }

// ===== 表示 =====
// 見つけた罠：床に小さな板と字
function drawTraps(ox, oy, ts) {
  if (!traps.length) return;
  ctx.save();
  ctx.font = `${Math.round(ts * 0.42)}px DotGothic16, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const t of traps) {
    if (!t.shown || !seen.has(idx(t.x, t.y))) continue;
    const T = TRAPS[t.id], px = ox + t.x * ts, py = oy + t.y * ts;
    ctx.globalAlpha = vis.has(idx(t.x, t.y)) ? 1 : 0.5;
    ctx.fillStyle = 'rgba(20,14,26,0.78)'; ctx.fillRect(px + ts * 0.18, py + ts * 0.18, ts * 0.64, ts * 0.64);
    ctx.strokeStyle = T.col; ctx.lineWidth = Math.max(1, ts / 24); ctx.strokeRect(px + ts * 0.18, py + ts * 0.18, ts * 0.64, ts * 0.64);
    ctx.fillStyle = T.col; ctx.fillText(T.ch, px + ts / 2, py + ts / 2 + 1);
  }
  ctx.restore();
}
function drawTrapsMini(mx, my, s) {
  for (const t of traps) if (t.shown && seen.has(idx(t.x, t.y))) { ctx.fillStyle = TRAPS[t.id].col; ctx.fillRect(mx + t.x * s, my + t.y * s, s, s); }
}
// 眠っている敵の頭の上の「z」
function drawSleepMark(e, px, py, ts) {
  if (!e.sleep) return;
  const t = performance.now() / 600, sz = Math.max(10, Math.round(ts * 0.3));
  ctx.save(); ctx.font = `${sz}px DotGothic16, sans-serif`; ctx.textBaseline = 'bottom';
  ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillText('z', px + ts * 0.7 + 1, py + ts * 0.2 - (t % 1) * 3 + 1);
  ctx.fillStyle = '#cfe6ff'; ctx.fillText('z', px + ts * 0.7, py + ts * 0.2 - (t % 1) * 3);
  ctx.restore();
}
// 特殊フロアの色：画面のふちを薄く染める
function drawEventTint(cw, ch) {
  if (!floorEvent || !floorEvent.special) return;
  const [r, g, b, a] = SPECIALS[floorEvent.special].tint;
  const pulse = floorEvent.special === 'demon' ? 0.85 + 0.15 * Math.sin(performance.now() / 700) : 1;
  const grad = ctx.createRadialGradient(cw / 2, ch / 2, Math.min(cw, ch) * 0.25, cw / 2, ch / 2, Math.max(cw, ch) * 0.7);
  grad.addColorStop(0, `rgba(${r},${g},${b},0)`); grad.addColorStop(1, `rgba(${r},${g},${b},${a * pulse})`);
  ctx.fillStyle = grad; ctx.fillRect(0, 0, cw, ch);
}
// 画面中央に大きく出る知らせ
let bannerT = 0;
function eventBanner(text, col) {
  const el = document.getElementById('evBanner'); if (!el) return;
  el.textContent = text; el.style.color = col;
  el.hidden = false; el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
  clearTimeout(bannerT); bannerT = setTimeout(() => { el.hidden = true; el.classList.remove('show'); }, 2600);
}
function renderEventTag() {
  const el = document.getElementById('eventTag'); if (!el) return;
  const s = floorEvent && floorEvent.special ? SPECIALS[floorEvent.special] : null;
  el.hidden = !s; if (s) { el.textContent = s.name; el.style.color = el.style.borderColor = s.col; }
}

// ===== デバッグ =====
function debugNextEvent(ev) {
  dbgNextEvent = ev; hideOverlay(); cancelWalk();
  let f = floor + 1; while (isReturnFloor(f)) f++;
  floor = f; enterFloor();
}
function debugRevealTraps() { traps.forEach(t => { t.shown = true; seen.add(idx(t.x, t.y)); }); hideOverlay(); draw(); }
