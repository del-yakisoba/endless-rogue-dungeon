// Endless Rogue Dungeon — 新規ゲーム・階の生成・メニュー
// 各ファイルは index.html の順に読み込まれ、トップレベルの宣言を共有する（ビルド不要）

// ===== 新規ゲーム／次の階 =====
// ===== 最高到達階（端末に保存） =====
const BEST_KEY = 'erd.bestFloor';
function loadBest() { try { return Math.max(1, parseInt(localStorage.getItem(BEST_KEY), 10) || 1); } catch (_) { return 1; } }
function saveBest() { try { localStorage.setItem(BEST_KEY, String(best)); } catch (_) {} }

// ===== メニュー／ゲームオーバー画面 =====
function showOverlay(mode) {
  paused = true; cancelWalk(); stopRepeat();
  const over = mode === 'over';
  document.getElementById('overTitle').textContent = over ? '力尽きた…' : 'ダンジョン';
  document.getElementById('overText').innerHTML = over
    ? `B${floor}F・Lv${player.lv}・${turn}ターン　` + (newRecord ? '<span class="record">最高記録更新！</span>' : `最高 B${best}F`)
    : `いま B${floor}F／最高 B${best}F`;
  document.getElementById('overSeed').textContent = seed;
  renderCharSel();
  document.getElementById('charSel').hidden = !over;      // キャラの切り替えはゲームオーバー時だけ
  document.getElementById('charInfo').hidden = !over;
  document.getElementById('retrySame').textContent = over ? '同じシードでもう一度' : '同じシードで最初から';
  document.getElementById('retryNew').classList.toggle('primary', over);
  document.getElementById('closeOver').hidden = over;
  document.getElementById('over').classList.toggle('menu', !over);
  document.getElementById('menuBtn').classList.add('front');
  document.getElementById('seedInput').value = '';
  document.getElementById('over').hidden = false;
}
function hideOverlay() { document.getElementById('over').hidden = true; paused = false; document.getElementById('menuBtn').classList.remove('front'); }

function newGame(s) {
  skillBranch = 0;
  cancelWalk(); stopRepeat(); hideOverlay(); closeInv(); closeTechPanel(); if (pendingAim) finishAim();
  seed = s ? normSeed(s) : newSeed();
  floor = 1; turn = 0; logs = []; dead = false; fx = []; newRecord = false;
  const ch = CHARS[charSel];
  player = { x: -1, y: -1, dir: [0, 1], lv: 1, exp: 0, inv: [], eq: {}, sp: 0, skills: new Map(),
             guts: 0, barrier: 0, phoenixUsed: false, reviveUsed: false, fury: false, fortify: false,
             char: charSel, maxHp: ch.maxHp, hp: ch.maxHp, atk: ch.atk, def: ch.def,
             maxSt: ch.st, st: ch.st, maxMp: ch.mp, mp: ch.mp, techs: [...ch.techs], techBook: {} };
  for (const id of ch.start) { const it = makeItem(id, rnd); boostStaff(it); player.inv.push(it); }
  brokenSlots.clear();
  addLog(`${ch.name}でシード ${seed} のダンジョンに挑む。`);
  enterFloor();
}

function enterFloor() {
  genRand = mulberry32(hashStr(seed + '#' + floor)); // この階の形はシードと階数だけで決まる
  bagRand = mulberry32(hashStr(seed + '#' + floor + '#bag')); // 敵の初期の持ち物
  if (floor > best) { best = floor; newRecord = true; saveBest(); }
  player.guts = R('w_def4') + R('m_tm4');   // 不屈・延命：各階の回数
  player.barrier = R('m_gd3b');             // 障壁：各階の回数
  if (floor > 1) {
    const a = restoreGauge('st', Math.ceil(player.maxSt * 0.1)), b = restoreGauge('mp', Math.ceil(player.maxMp * 0.1)); // 階を降りると最大値の1割回復
    if (a || b) addLog(`スタミナが${a}、魔力が${b}回復した。`);
    if (has('w_tec2')) for (const k in player.eq) { const it = player.eq[k]; if (it) it.durNow = Math.min(it.durMax, it.durNow + 2 * R('w_tec2')); } // 修理術
    if (has('m_mp3b')) { const st = player.inv.filter(i => i.charges != null); for (let n = 0; n < R('m_mp3b') && st.length; n++) st[rnd(0, st.length - 1)].charges++; } // 魔力の泉
  }
  generate();
  seen = new Set(); enemies = []; items = [];
  player.x = player.y = -1; stairs = { x: -1, y: -1 };
  const order = gshuffle(rooms.map((_, i) => i));
  const pr = order[0];
  Object.assign(player, randomInRoom(pr));
  stairs = stairsSpot(order[1]); // 階段はスタートと別の部屋、通路の出入口の前は避ける
  const others = order.slice(1);
  const count = Math.min(9, ENEMY_BASE + Math.floor((floor - 1) / 3));
  for (let i = 0; i < count; i++) {
    const p = randomInRoom(others[i % others.length]);
    if (p) enemies.push(spawnEnemy(p));
  }
  // アイテム（敵の後に決めるので、既存シードのマップと敵は変わらない）
  const pool = ITEM_TYPES.filter(t => (t.from || 1) <= floor);
  const totalW = pool.reduce((a, t) => a + t.w, 0);
  for (let i = 0; i < itemsPerFloor(floor); i++) {
    const r = rooms[grnd(0, rooms.length - 1)];
    const x = grnd(r.x, r.x + r.w - 1), y = grnd(r.y, r.y + r.h - 1);
    let roll = grnd(0, totalW - 1), t = pool[0];
    for (const tt of pool) { if (roll < tt.w) { t = tt; break; } roll -= tt.w; }
    const it = makeItem(t.id, grnd);
    if (!itemAt(x, y) && !(x === stairs.x && y === stairs.y) && !(x === player.x && y === player.y)) items.push({ ...it, x, y });
  }
  // 宝探し：ランクの数だけアイテムを追加（シードの基本配置のあとに置くので、基本配置は変わらない）
  for (let i = 0; i < R('c_ex2'); i++) {
    const r = rooms[grnd(0, rooms.length - 1)];
    const x = grnd(r.x, r.x + r.w - 1), y = grnd(r.y, r.y + r.h - 1);
    let roll = grnd(0, totalW - 1), t = pool[0];
    for (const tt of pool) { if (roll < tt.w) { t = tt; break; } roll -= tt.w; }
    if (!itemAt(x, y) && !(x === stairs.x && y === stairs.y) && !(x === player.x && y === player.y)) items.push({ ...makeItem(t.id, grnd), x, y });
  }
  // 掘り出し物：装備の補正値が+2以上になることがある
  if (has('c_ex5a')) for (const it of items) if (it.slot && it.bonus < 2 && chance(0.1 * R('c_ex5a'))) it.bonus = 2 + (chance(0.3) ? 1 : 0);
  computeVis();
  document.getElementById('descend').hidden = true;
  addLog(`B${floor}F に降り立った。`);
  draw();
}

// 8方向のどこかに通路（部屋に属さない床）が接しているか
function nearCorridor(x, y) {
  for (const [dx, dy] of DIRS) { const nx = x + dx, ny = y + dy; if (walkable(nx, ny) && roomOf[ny][nx] < 0) return true; }
  return false;
}
function stairsSpot(i) {
  const r = rooms[i], cand = [];
  for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) if (!nearCorridor(x, y) && !occupied(x, y)) cand.push({ x, y });
  return cand.length ? cand[grnd(0, cand.length - 1)] : randomInRoom(i);
}

function spawnEnemy(pos) {
  const pool = ENEMY_TYPES.filter(t => t.from <= floor).slice(-3);
  const t = pool[grnd(0, pool.length - 1)];
  const hp = Math.round(t.hp * (1 + HP_SCALE * (floor - 1)));
  const atk = Math.round(t.atk * (1 + ATK_SCALE * (floor - 1)));
  const e = { ...t, ...pos, hp, maxHp: hp, atk, tx: null, ty: null, eq: {}, bag: [], chase: 0 };
  if (t.start && bagRand() < t.start[1]) e.bag.push(makeItem(t.start[0], (a, b) => a + Math.floor(bagRand() * (b - a + 1))));
  return e;
}

function descend() {
  if (dead || player.x !== stairs.x || player.y !== stairs.y) return;
  cancelWalk(); stopRepeat();
  floor++;
  enterFloor();
}
