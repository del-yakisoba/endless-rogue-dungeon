// 砂の魔女 — 新規ゲーム・階の生成・メニュー
// 各ファイルは index.html の順に読み込まれ、トップレベルの宣言を共有する（ビルド不要）

// ===== 新規ゲーム／次の階 =====
// ===== 最高到達階（端末に保存） =====
const BEST_KEY = 'erd.bestFloor';
function loadBest() { try { return Math.max(1, parseInt(localStorage.getItem(BEST_KEY), 10) || 1); } catch (_) { return 1; } }
function saveBest() { try { localStorage.setItem(BEST_KEY, String(best)); } catch (_) {} }

// ===== メニュー／ゲームオーバー画面 =====
// mode: 'menu'（遊んでいる途中）／'over'（倒れた）／'return'（帰還した）／'choice'（帰還地点で選ぶ）
let overMode = null, giveUpArmed = false;
function showOverlay(mode) {
  cancelWalk(); stopRepeat(); closeInv(); closeTechPanel();
  paused = true;                                                       // closeInv などが paused を戻すので、その後で止める
  clearPfx();                                                          // 演出は打ち切る（pfx.js）
  overMode = mode; giveUpArmed = false;
  const $ = id => document.getElementById(id);
  const title = { menu: 'メニュー', over: '力尽きた…', return: '帰還した', choice: `B${floor}F 帰還地点`, sos: '救助依頼', rescued: '救助成功！' }[mode];
  $('overTitle').textContent = title;
  const rec = newRecord ? '<span class="record">最高記録更新！</span>' : `最高 B${best}F`;
  const deaths = player.deaths ? `<br>この挑戦で倒れた回数 ${player.deaths}${player.rescues ? `・救助された回数 ${player.rescues}/${RESCUE_MAX}` : ''}` : '';
  const goal = rescueGoal ? (rescueGoal.done ? '<br>救助：完了（メニューからコードを見られる）' : `<br>救助先 B${rescueGoal.floor}F${rescueGoal.boss ? 'のボス部屋' : ''}`) : '';
  $('overText').innerHTML = {
    menu: `いま B${floor}F・所持 ${player.gold}G${deaths}${goal}${floorEventLine()}`,
    over: `B${floor}F・Lv${player.lv}・${turn}ターン　${rec}${titleGainLine()}<br>${canSos() ? `誰かに助けてもらえればここから続けられる。<br>（救助可能回数残り${RESCUE_MAX - (player.rescues || 0)}回）` : rescuing() ? '救助に向かっている途中なので、救助を求めることはできない。' : runActive ? `この挑戦ではもう救助を求められない。（${RESCUE_MAX}回まで）` : ''}<br>あきらめると、持っていた${player.gold}Gは失われる。`,
    return: `B${floor}F・Lv${player.lv}　${rec}<br><span class="record">${player.gold}G</span>を持ち帰った。（所持金 ${bank}G）${deaths}${titleGainLine()}`,
    sos: `下のコードを、他の旅人に送ろう。`,
    rescued: `B${floor}F で倒れていた旅人を救助した！<br>下のコードを、倒れた旅人に送ろう。${titleGainLine()}`,
    choice: `帰還すると、持っている<span class="record">${player.gold}G</span>を持ち帰って挑戦を終える。<br>旅を続けると先へ進むが、倒れたらゴールドは全部失う。`,
  }[mode];
  $('overSeed').textContent = seed;
  $('closeOver').hidden = mode !== 'menu';
  $('codeBox').hidden = $('copyCode').hidden = $('codeNote').hidden = $('resetCode').hidden = !(mode === 'sos' || mode === 'rescued');
  $('codeBox').value = overCode; $('copyCode').textContent = '文面をコピー';
  $('sosBtn').hidden = !(mode === 'over' && canSos());
  $('showOk').hidden = !(mode === 'menu' && rescueGoal && rescueGoal.done);
  $('gridBtn').hidden = $('speedBtn').hidden = $('sfxBtn').hidden = mode !== 'menu';   // 設定はメニューのときだけ             // 設定（tiles.js・options.js）                              // マス目の濃さ（tiles.js）
  $('giveUp').hidden = mode !== 'menu'; $('giveUp').textContent = 'あきらめてタイトルへ';
  $('deathLog').hidden = mode !== 'over';                              // 最期の記録（sheets.js）
  $('dbgBox').hidden = !(DEBUG && mode === 'menu');
  $('dbgLv').textContent = `レベル+5（いま Lv${player.lv}）`;
  $('dbgKill').hidden = !enemies.some(e => e.boss);
  $('dbgRescue').hidden = !(rescueGoal && !rescueGoal.done);
  $('dbgBossDoor').hidden = !(isReturnFloor(floor) && !bossLocked && enemies.some(e => e.boss));
  $('toTitle').hidden = !(mode === 'over' || mode === 'return' || mode === 'sos' || mode === 'rescued');
  $('toTitle').textContent = mode === 'over' && runActive ? `あきらめてタイトルへ（${player.gold}Gを失う）` : 'タイトルへ';
  $('toTitle').classList.toggle('primary', mode !== 'over');
  $('goReturn').hidden = $('goOn').hidden = $('choiceCancel').hidden = mode !== 'choice';
  $('goReturn').textContent = `帰還する（${player.gold}Gを持ち帰る）`;
  $('over').classList.toggle('menu', mode !== 'over');
  $('over').classList.toggle('mode-menu', mode === 'menu');   // メニューは見出し・今の状況・シードを上に、ボタンを下に
  $('menuBtn').classList.toggle('front', mode === 'menu');
  $('over').hidden = false;
}
function hideOverlay() { document.getElementById('over').hidden = true; paused = false; overMode = null; document.getElementById('menuBtn').classList.remove('front'); }

// 救助は1回の挑戦で3回まで。救助に向かっている途中で倒れたときは救助を求められない（rescue.js）
const rescuing = () => !!(rescueGoal && !rescueGoal.done);
const canSos = () => runActive && !rescuing() && (player.rescues || 0) < RESCUE_MAX;

// ===== 所持金・持ち込み（端末に保存） =====
let bank = 0;
let cart = { items: [], sp: 0 };
function loadBank() { try { bank = Math.max(0, parseInt(localStorage.getItem(BANK_KEY), 10) || 0); } catch (_) { bank = 0; } }
function saveBank() { try { localStorage.setItem(BANK_KEY, String(bank)); } catch (_) {} }
function loadCart() { try { const c = JSON.parse(localStorage.getItem(CART_KEY)); if (c && Array.isArray(c.items)) { const gone = c.items.filter(id => id === 'thunder').length; if (gone) { bank += 200 * gone; saveBank(); } cart = { items: c.items.filter(id => ITEM_TYPES.some(t => t.id === id)), sp: c.sp | 0 }; if (gone) saveCart(); } } catch (_) {} }   // 廃止した雷の杖は代金を返す
function saveCart() { try { localStorage.setItem(CART_KEY, JSON.stringify(cart)); } catch (_) {} }
let lastSeed = '';
function loadLastSeed() { try { lastSeed = localStorage.getItem(LAST_SEED_KEY) || ''; } catch (_) {} }
function saveLastSeed() { try { localStorage.setItem(LAST_SEED_KEY, seed); } catch (_) {} }

// 帰還：ゴールドを持ち帰って挑戦を終える
function returnHome() {
  bank += player.gold; saveBank(); sfx('home');
  dead = true; clearSave(); // この挑戦は終わり（入力を受け付けない）
  clearTitleGains(); earnReturnTitle(floor);   // 生還の称号（titles.js）
  showOverlay('return');
}

// ===== タイトル兼ショップ =====
let diveArmed = false;
function showTitle() {
  diveArmed = false; runActive = false; rescueMode = false;
  paused = true; cancelWalk(); stopRepeat(); closeInv(); closeTechPanel(); hideOverlay(); paused = true;
  document.getElementById('shopSec').hidden = true;   // ショップは入りたいときだけ開く
  renderTitle();
  document.getElementById('title').hidden = false;
}
// 潜るボタンの文字：シードを入れたら「シード ○○ で潜る」（どのシードで潜るか分かるように）
function diveLabel() {
  const sv = hasSave() ? peekSave() : null, sd = normSeed(document.getElementById('seedInput').value);
  const go = sd ? `シード ${sd} で${sv ? '新しく' : ''}潜る` : sv ? '新しく潜る' : '潜る';
  document.getElementById('dive').textContent = sv && diveArmed ? `もう一度押すと、中断中の挑戦をあきらめて${sd ? `シード ${sd} で` : ''}新しく潜る（${sv.player.gold}Gは失う）` : go;
}
function hideTitle() { document.getElementById('title').hidden = true; }
const shopType = id => ITEM_TYPES.find(t => t.id === id);
function renderTitle() {
  const $ = id => document.getElementById(id);
  $('tBank').textContent = bank;
  $('tBest').textContent = `B${best}F`;
  renderTitles();
  $('tShop').innerHTML = SHOP_ITEMS.map(s => {
    const t = shopType(s.id), full = cart.items.length >= INV_MAX, cap = shopCapped(s);
    const note = [s.note, s.max ? `持ち込みは${s.max}個まで` : ''].filter(Boolean).join('・');
    return `<li><span class="sname"><i style="background:${COL[t.col || t.icon]}"></i>${t.name}${note ? `<small>${note}</small>` : ''}</span><button type="button" data-buy="${s.id}" ${bank < s.price || full || cap ? 'disabled' : ''}>${cap ? '上限' : s.price + 'G'}</button></li>`;
  }).join('') + `<li><span class="sname"><i style="background:var(--accent)"></i>初期スキルポイント +1<small>潜るときに持っている（${cart.sp}/${SHOP_SP_MAX}）</small></span><button type="button" data-buy="sp" ${cart.sp >= SHOP_SP_MAX || bank < spPrice(cart.sp) ? 'disabled' : ''}>${cart.sp >= SHOP_SP_MAX ? '上限' : spPrice(cart.sp) + 'G'}</button></li>`;
  const carried = cart.items.map((id, i) => `<button type="button" class="chipbtn" data-refund="${i}">${shopType(id).name} ×</button>`);
  if (cart.sp) carried.push(`<button type="button" class="chipbtn" data-refund="sp">SP+${cart.sp} ×</button>`);
  $('tCart').innerHTML = carried.length ? carried.join('') : '<span class="muted">なし（下のショップで買うと、ここに並ぶ）</span>';
  $('tCartCount').textContent = `${cart.items.length}/${INV_MAX}`;
  $('tLastSeed').hidden = !lastSeed; $('tLastSeed').textContent = `前回のシード ${lastSeed} を入れる`;
  $('tDebug').hidden = !DEBUG;
  // 中断データ：「続きから」を出し、「潜る」は2回押しで今の挑戦をあきらめて新しく始める
  const sv = hasSave() ? peekSave() : null;
  $('resume').hidden = !sv;
  if (sv) $('resume').textContent = `続きから（B${sv.floor}F・所持${sv.player.gold}G）`;
  $('dive').classList.toggle('primary', !sv);
  diveLabel();
  renderRescueTitle();
  $('openShop').textContent = $('shopSec').hidden ? 'ショップ（持ち込み品・初期SPを買う）' : 'ショップを閉じる';
}
const shopCapped = s => !!s.max && cart.items.filter(x => x === s.id).length >= s.max;   // 持ち込みの個数制限
function buy(id) {
  if (id === 'sp') { if (cart.sp >= SHOP_SP_MAX || bank < spPrice(cart.sp)) return; bank -= spPrice(cart.sp); cart.sp++; }
  else { const s = SHOP_ITEMS.find(x => x.id === id); if (!s || bank < s.price || cart.items.length >= INV_MAX || shopCapped(s)) return; bank -= s.price; cart.items.push(id); }
  saveBank(); saveCart(); renderTitle();
}
function refund(key) {                                         // 潜る前なら全額返す
  if (key === 'sp') { if (!cart.sp) return; cart.sp--; bank += spPrice(cart.sp); }
  else { const i = Number(key), id = cart.items[i]; if (id == null) return; cart.items.splice(i, 1); bank += SHOP_ITEMS.find(x => x.id === id).price; }
  saveBank(); saveCart(); renderTitle();
}
// 潜る：持ち込み品と初期SPを持って新しい挑戦を始める
function startDive(seedStr) {
  hideTitle();
  newGame(seedStr);
  runActive = true;
  for (const id of cart.items) { const it = makeItem(id, rnd); boostStaff(it); player.inv.push(it); }
  if (cart.items.length || cart.sp) addLog(`持ち込み：${[...cart.items.map(id => shopType(id).name), cart.sp ? `SP+${cart.sp}` : ''].filter(Boolean).join('、')}`);
  player.sp += cart.sp;
  cart = { items: [], sp: 0 }; saveCart();
  saveLastSeed(); lastSeed = seed;
  draw();
  saveRun();
}

function newGame(s) {
  skillBranch = 0;
  cancelWalk(); stopRepeat(); hideOverlay(); hideTitle(); closeInv(); closeTechPanel(); if (pendingAim) finishAim();
  seed = s ? normSeed(s) : newSeed();
  floor = 1; turn = 0; logs = []; floorLog = []; dead = false; fx = []; newRecord = false; rescueGoal = null;
  const ch = ADVENTURER;
  player = { x: -1, y: -1, dir: [0, 1], lv: 1, exp: 0, inv: [], eq: {}, sp: 0, skills: new Map(),
             deaths: 0, guts: 0, barrier: 0, phoenixUsed: false, reviveUsed: false, fury: false, fortify: false,
             gold: 0, maxHp: ch.maxHp, hp: ch.maxHp, atk: ch.atk, def: ch.def,
             maxSt: ch.st, st: ch.st, maxMp: ch.mp, mp: ch.mp, techs: [], techBook: {} };
  brokenSlots.clear();
  addLog(`シード ${seed} のダンジョンに挑む。`);
  enterFloor();
}

function enterFloor() {
  if (!(floor === 1 && turn === 0)) floorLog = [];                   // ログ一覧はフロアごと（挑戦の最初の「シード…に挑む」は残す）
  genRand = mulberry32(hashStr(seed + '#' + floor)); // この階の形はシードと階数だけで決まる
  bagRand = mulberry32(hashStr(seed + '#' + floor + '#bag')); // 敵の初期の持ち物
  if (floor > best) { best = floor; newRecord = true; saveBest(); }
  player.guts = R('w_def4') + R('m_tm4');   // 不屈・延命：各階の回数
  player.barrier = R('m_gd3b');             // 障壁：各階の回数
  if (floor > 1) {
    const a = restoreGauge('st', Math.ceil(player.maxSt * 0.1)), b = restoreGauge('mp', Math.ceil(player.maxMp * 0.1)); // 階を降りると最大値の1割回復
    if (a || b) addLog(`スタミナが${a}、魔力が${b}回復した。`);
    if (has('w_tec2')) for (const k in player.eq) { const it = player.eq[k]; if (it) it.durNow = Math.min(it.durMax, it.durNow + 2 * R('w_tec2')); } // 修理術
    if (has('m_mp3b')) { const m = restoreGauge('mp', 5 * R('m_mp3b')); if (m) addLog(`魔力の泉！ 魔力が${m}回復した。`); } // 魔力の泉
  }
  seen = new Set(); enemies = []; items = []; floorTurns = 0; bossLocked = false; floorEvent = null; traps = []; sanct = null;
  if (isReturnFloor(floor)) { setupBossFloor(); return; }
  generate();
  player.x = player.y = -1; stairs = { x: -1, y: -1 };
  const order = gshuffle(rooms.map((_, i) => i));
  const pr = order[0];
  Object.assign(player, randomInRoom(pr));
  stairs = stairsSpot(order.length > 1 ? order[1] : pr); // 階段はスタートと別の部屋（大部屋は同じ部屋の離れたところ）、通路の出入口の前は避ける
  const others = order.length > 1 ? order.slice(1) : [pr];
  const count = Math.min(9, ENEMY_BASE + Math.floor((floor - 1) / 3));
  for (let i = 0; i < count; i++) {
    let p = null;
    for (let t = 0; t < 6; t++) { p = randomInRoom(others[i % others.length]); if (!p || cheb(p.x, p.y, player.x, player.y) > 4) break; }   // 降りてすぐ隣に敵がいないように
    if (p && cheb(p.x, p.y, player.x, player.y) <= 4) p = null;
    if (!p) continue;
    const e = spawnEnemy(p); enemies.push(e);
    if (e.pack) spawnPack(e, i % 3 === 2 ? 2 : 1);                  // 狼の群れ：仲間を1〜2匹すぐ隣に（乱数は使わない。たいてい1匹）
  }
  // アイテム（敵の後に決めるので、既存シードのマップと敵は変わらない）
  const pool = itemPool(floor);
  const totalW = pool.reduce((a, t) => a + t.w, 0);
  for (let i = 0; i < itemsPerFloor(floor); i++) {
    const { x, y } = roomTile(rooms[grnd(0, rooms.length - 1)]);
    let roll = grnd(0, totalW - 1), t = pool[0];
    for (const tt of pool) { if (roll < tt.w) { t = tt; break; } roll -= tt.w; }
    const it = makeItem(t.id, grnd);
    if (plainFloor(x, y) && !itemAt(x, y) && !(x === stairs.x && y === stairs.y) && !(x === player.x && y === player.y)) items.push({ ...it, x, y });
  }
  placeSureBook();                                                      // B3F は技の書を1冊確定で追加（上限+1）
  // 宝探し：ランクの数だけアイテムを追加（シードの基本配置のあとに置くので、基本配置は変わらない）
  for (let i = 0; i < R('c_ex2'); i++) {
    const { x, y } = roomTile(rooms[grnd(0, rooms.length - 1)]);
    let roll = grnd(0, totalW - 1), t = pool[0];
    for (const tt of pool) { if (roll < tt.w) { t = tt; break; } roll -= tt.w; }
    if (plainFloor(x, y) && !itemAt(x, y) && !(x === stairs.x && y === stairs.y) && !(x === player.x && y === player.y)) items.push({ ...makeItem(t.id, grnd), x, y });
  }
  // ゴールド（アイテムのあとに置くので、既存シードのアイテム配置は変わらない）
  for (let n = goldPilesPerFloor(grnd); n > 0; n--) {
    const { x, y } = roomTile(rooms[grnd(0, rooms.length - 1)]), amount = goldPile(floor, grnd);
    if (plainFloor(x, y) && !itemAt(x, y) && !(x === stairs.x && y === stairs.y) && !(x === player.x && y === player.y))
      items.push({ id: 'gold', icon: 'gold', col: 'acc', name: `${amount}ゴールド`, amount, x, y });
  }
  // 掘り出し物：装備の補正値が+2以上になることがある
  setupFloorEvents(pr);                                                 // 特殊フロア・モンスターハウス・罠（events.js。専用の乱数なので上の配置は変わらない）
  if (has('c_ex5a')) for (const it of items) if (it.slot && it.bonus < 2 && chance(0.1 * R('c_ex5a'))) it.bonus = 2 + (chance(0.3) ? 1 : 0);
  computeVis();
  setStairsUI(false);
  addLog(`B${floor}F に降り立った。`);
  announceLayout();                                                    // 大部屋・迷路・輪っか（map.js）
  announceFloorEvent();
  trapIntuition();                                                      // 罠の勘（events.js）
  rescueFloorNote();
  floorStartSkills();                                                  // 雄叫び・加速・巻き戻しの記録（status.js）
  draw();
  saveRun();
}

// 8方向のどこかに通路（部屋に属さない床）が接しているか
function nearCorridor(x, y) {
  for (const [dx, dy] of DIRS) { const nx = x + dx, ny = y + dy; if (walkable(nx, ny) && roomOf[ny][nx] < 0) return true; }
  return false;
}
function stairsSpot(i) {
  const r = rooms[i];
  let cand = r.cells.map(k => ({ x: k % W, y: Math.floor(k / W) })).filter(p => plainFloor(p.x, p.y) && !nearCorridor(p.x, p.y) && !occupied(p.x, p.y));
  const far = cand.filter(p => cheb(p.x, p.y, player.x, player.y) >= 10);   // スタートから近すぎない場所（大部屋・洞窟で効く）
  if (far.length) cand = far;
  return cand.length ? cand[grnd(0, cand.length - 1)] : randomInRoom(i);
}

// B3F は技の書を1冊、ふつうのアイテムとは別に必ず置く（序盤に技を1つ覚えられるように）
// 専用の乱数を使うので、ほかのアイテム・ゴールド・敵の配置は変わらない（同じシードなら同じ場所。救助でも同じ）
const SURE_BOOK_FLOOR = 3;
function placeSureBook() {
  if (floor !== SURE_BOOK_FLOOR) return;
  const r = mulberry32(hashStr(seed + '#' + floor + '#book'));
  const pick = (a, b) => a + Math.floor(r() * (b - a + 1));
  for (let t = 0; t < 200; t++) {
    const { x, y } = roomTile(rooms[pick(0, rooms.length - 1)], pick);
    if (!plainFloor(x, y) || itemAt(x, y) || (x === stairs.x && y === stairs.y) || (x === player.x && y === player.y)) continue;
    items.push({ ...makeItem('book', pick), x, y });
    return;
  }
}
// 出る敵を1種選ぶ（乱数は1回だけ使う）
function pickEnemyType() {
  const tb = enemyTable(floor);
  if (!tb) { const pool = ENEMY_TYPES.filter(t => t.from <= floor).slice(-3); return pool[grnd(0, pool.length - 1)]; } // 草原
  let roll = grnd(0, tb.pool.reduce((a, [, w]) => a + w, 0) - 1);
  for (const [id, w] of tb.pool) { if ((roll -= w) < 0) return enemyType(id); }
  return enemyType(tb.pool[0][0]);
}
function spawnEnemy(pos, t = pickEnemyType()) {
  const hp = Math.round(t.hp * (1 + HP_SCALE * (floor - 1)));
  const atk = Math.round(t.atk * (1 + ATK_SCALE * (floor - 1)));
  const e = { ...t, ...pos, hp, maxHp: hp, atk, tx: null, ty: null, eq: {}, bag: [], chase: 0, dormant: !!t.mimic };
  if (t.start && bagRand() < t.start[1]) e.bag.push(makeItem(t.start[0], (a, b) => a + Math.floor(bagRand() * (b - a + 1))));
  e.zapper = !!(t.zapRate && bagRand() < t.zapRate);           // 骸骨兵の一部は雷を撃つ（enemy.js）
  if (isSpecial('demon')) demonize(e);                              // 魔神の力（events.js）
  return giveEnemyGauge(e);                                          // 技に使うST・MP（etech.js）
}

function spawnPack(lead, n) {
  for (const [dx, dy] of DIRS) {
    if (n <= 0) return;
    const x = lead.x + dx, y = lead.y + dy;
    if (!plainFloor(x, y) || occupied(x, y) || (x === stairs.x && y === stairs.y)) continue;
    enemies.push(spawnEnemy({ x, y }, enemyType(lead.id))); n--;
  }
}

// 敵の湧き：見えない部屋の空いている床に1体
let floorTurns = 0;
function respawnTick() {
  floorTurns++;
  if (isReturnFloor(floor) || isSpecial('quiet')) return;    // ボス階と静寂のフロアは湧かない
  if (floorTurns % respawnTurns(floor) !== 0 || enemies.length >= respawnCap(floor)) return;
  const prid = roomOf[player.y][player.x];
  let cands = rooms.map((_, i) => i).filter(i => i !== prid);
  if (!cands.length) cands = [0];                                      // 部屋が1つ（大部屋）：見えないところがあれば
  for (let t = 0; t < 20 && cands.length; t++) {
    const { x, y } = roomTile(rooms[cands[rnd(0, cands.length - 1)]], rnd);
    if (!plainFloor(x, y) || occupied(x, y) || vis.has(idx(x, y)) || (x === stairs.x && y === stairs.y)) continue;
    enemies.push(spawnEnemy({ x, y }));
    if (DEBUG) addLog('（どこかで敵が湧いた）');
    return;
  }
}

// ===== ボス階 =====
// ボスの型：shadow＝魔神の影／hero＝その階に来る想定の旅人（B）／swarm＝影の群れ／duo＝二体の主
// 10F・25F は魔神の影。50F は魔神の影とBが半々。75F 以降は重みつきで、1つ前のボス階と同じ型は出ない
// すべてシードと階数だけで決まる（救助で同じボスになるように）
const BOSS_KIND_NAME = { shadow: '魔神の影', hero: '堕ちた旅人', swarm: '影の群れ', duo: '二体の主' };
const BOSS_DEEP_POOL = [['shadow', 45], ['swarm', 25], ['duo', 25], ['hero', 5]];
const BOSS_BUILT = new Set(['shadow', 'swarm', 'duo', 'hero']);                              // 作り終えた型。ほかは当面、魔神の影で代わりに出す
const bossRand = f => mulberry32(hashStr(seed + '#' + f + '#boss'));
const bossKindMemo = new Map();
function bossKind(f) {
  if (f < 50) return 'shadow';
  const key = seed + '#' + f; if (bossKindMemo.has(key)) return bossKindMemo.get(key);
  const r = bossRand(f)();
  let k;
  if (f === 50) k = r < 0.5 ? 'shadow' : 'hero';
  else {
    const prev = bossKind(f - 25);
    const pool = BOSS_DEEP_POOL.filter(([id]) => id !== prev), total = pool.reduce((a, [, w]) => a + w, 0);
    let x = r * total; k = pool[pool.length - 1][0];
    for (const [id, w] of pool) { if ((x -= w) < 0) { k = id; break; } }
  }
  bossKindMemo.set(key, k);
  return k;
}
// 10F・25F・50F のボスは、それぞれ3種からシードで選ぶ（50F は堕ちた旅人にならなかったとき）
//   10F：岩（ゴーレム）・水（スライム）・風（コウモリ）
//   25F：氷（狼）・風（ゴブリン弓兵）・木（木の精）
//   50F：水（毒ガエル）・火（沼の亡霊）・岩（鎧亀）
// 強さ（HP・攻撃・防御）はどれも ref の敵の魔神の影を元にそろえる。
// ref が2ターンに1回しか動かない（ゴーレム）ときは、毎ターン動く敵の攻撃を BOSS_FIXED_ATK 倍にして釣り合わせる
const BOSS_FIXED = {
  10: { ref: 'golem', pool: ['golem', 'slime', 'bat'] },
  25: { ref: 'wolf',  pool: ['wolf', 'archer', 'treant'] },
  50: { ref: 'frog',  pool: ['frog', 'ghost', 'turtle'] },
};
const BOSS_FIXED_ATK = 0.6;
const bossRefType = f => BOSS_FIXED[f] ? enemyType(BOSS_FIXED[f].ref) : bossBaseType(f);   // 強さの元（堕ちた旅人も使う。bossgroup.js）
function bossFixedOpts(t) {
  const ref = bossRefType(floor), s = bossStats(ref);
  return { hp: s.hp, atk: Math.max(1, Math.round(s.atk * (ref.slow && !t.slow ? BOSS_FIXED_ATK : 1))), def: ref.def + BOSS.def };
}
// 魔神の影の元になる敵：10F・25F・50F は3種からシードで、75F 以降はそのバイオームの敵からシードで選ぶ
function bossBaseType(f) {
  if (BOSS_FIXED[f]) {
    const r = bossRand(f); if (f >= 50) r();                         // 50F は1つ目を型の抽選（魔神の影か堕ちた旅人か）に使っている
    const pool = BOSS_FIXED[f].pool;
    return enemyType(pool[Math.floor(r() * pool.length)]);
  }
  const tb = enemyTable(f);
  if (f >= 75 && tb) {
    const r = bossRand(f); r();                                      // 1つ目は型の抽選に使っている
    const pool = tb.pool.filter(([id]) => ENEMY_TECHS[id] || BOSS_TECHS[id]), total = pool.reduce((a, [, w]) => a + w, 0);
    let x = r() * total;
    for (const [id, w] of pool) { if ((x -= w) < 0) return enemyType(id); }
  }
  return tb ? enemyType(tb.boss) : ENEMY_TYPES.filter(t => t.from <= f).slice(-1)[0];
}
// ボス1体分の強さ（HP＝元の敵×4−50、攻撃×1.3。どちらも階数補正つき）
function bossStats(t) {
  return { hp: Math.max(1, Math.round(t.hp * (1 + HP_SCALE * (floor - 1)) * BOSS.hp) - BOSS.hpCut),
           atk: Math.round(t.atk * (1 + ATK_SCALE * (floor - 1)) * BOSS.atk) };
}
// 魔神の影を作る。o.hp・o.atk・o.def で強さを、o.name で名前を、o.small で小さな影（影の群れ）にする
function makeBossFrom(t, x, y, o = {}) {
  const s = bossStats(t), hp = o.hp || s.hp, atk = o.atk || s.atk, def = o.def ?? t.def + BOSS.def;
  return { ...t, name: o.name || demonName(t.id), shadow: true, small: !!o.small, elem: demonElem(t.id), x, y, hp, maxHp: hp, atk, def, hit: BOSS.hit,
           boss: true, awake: false, erratic: false, gear: null, uses: null, eq: {}, bag: [], chase: 0, tx: null, ty: null, maxSt: 0, maxMp: 0 };
}
const makeBoss = (x, y) => { const t = bossBaseType(floor); return makeBossFrom(t, x, y, BOSS_FIXED[floor] ? bossFixedOpts(t) : {}); };
// ボスの名前：「○○の魔神の影」。○○は元の敵の耐性の1つ目の属性（ないときはただの「魔神の影」）
const DEMON_ELEM_NAME = { fire: '火', thunder: '雷', ice: '氷', water: '水', wind: '風', rock: '岩', wood: '木' };
const DEMON_ELEM = { golem: 'rock', goblin: 'rock', archer: 'wind', treant: 'wood', ghost: 'fire' };  // 耐性の1つ目が合わない・耐性がない敵だけ指定（沼の亡霊は鬼火のイメージで火）
const demonElem = id => DEMON_ELEM[id] || (ENEMY_ELEM[id] || {}).resist?.[0] || null;
const demonName = id => { const el = demonElem(id); return el ? `${DEMON_ELEM_NAME[el]}の魔神の影` : '魔神の影'; };
const shadowName = id => { const el = demonElem(id); return el ? `${DEMON_ELEM_NAME[el]}の影` : '影'; };   // 影の群れの1体
function setupBossFloor() {
  generateBoss();
  bossLocked = false; sfx('fanfare');
  const sr = rooms[0], br = rooms[BOSS_ROOM];
  player.x = sr.x + 3; player.y = sr.y + 3; player.dir = [0, -1];
  stairs = { x: -9, y: -9 };                                  // 階段はボスを倒すと現れる
  const kind = bossKind(floor);
  if (kind === 'swarm') setupSwarm(br);                                // 影の群れ（bossgroup.js）
  else if (kind === 'duo') setupDuo(br);                               // 二体の主（bossgroup.js）
  else if (kind === 'hero') setupHero(br);                             // 堕ちた旅人（bossgroup.js）
  else { const b = giveBossGauge(giveEnemyGauge(makeBoss(br.x + Math.floor(br.w / 2), bossSpawnY(br)))); b.phase2 = floor >= 25; enemies.push(b); }   // ボスは入口寄りで待つ（map.js の BOSS_SPAWN_GAP）。25F から変身する
  enemies.forEach(e => { if (e.boss) e.bigLeft = floor <= 10 ? BIG_LIMIT_10F : -1; });   // 10F の大技は2回まで（-1＝何回でも）
  computeVis();
  setStairsUI(false);
  addLog(`B${floor}F ボスの階。通路の先の扉の向こうに、ボスが待っている。`);
  if (DEBUG) addLog(`（ボスの型：${BOSS_KIND_NAME[kind]}${BOSS_BUILT.has(kind) ? '' : '　※未実装のため魔神の影'}）`);
  rescueFloorNote();
  floorStartSkills();
  draw();
  saveRun();
}
// ボス部屋に入ったら扉が閉まり、ボスが目を覚ます
function bossRoomCheck() {
  if (!isReturnFloor(floor) || bossLocked) return;
  const boss = enemies.find(e => e.boss);
  if (!boss || roomOf[player.y][player.x] !== BOSS_ROOM) return;
  bossLocked = true; sfx('door');
  doorShutAt = performance.now(); moveAnimUntil = Math.max(moveAnimUntil, doorShutAt + DOOR_SHUT_MS + 50); if (!fxRaf) fxRaf = requestAnimationFrame(fxLoop);   // 扉が閉まる演出（render.js）
  const bs = enemies.filter(e => e.boss);
  bs.forEach(e => { if (e.waveLate) e.waveAt = turn + SWARM_WAVE_TURNS; else e.awake = true; });   // 波の遅れ組は後で起きる（bossgroup.js）
  const who = bs.some(e => e.small) ? '影の群れ' : bs.map(e => e.name).join('と');
  addLog(`扉が閉ざされた！ ${who}が目を覚ました！`); interrupt = true;
}
function bossDefeated(e) {
  bossLocked = false;
  const br = rooms[BOSS_ROOM];
  stairs = { x: br.x + Math.floor(br.w / 2), y: br.y + Math.floor(br.h / 2) };
  const g = bossGold(floor); player.gold += g;
  addLog(`扉が開いた。階段が現れた！ ${g}ゴールドを手に入れた。`);
  // 魔女の灯火：階段の2マス手前（部屋の入口側＝下）に置く。拾うとHP・ST・MP全快（player.js）
  let hx = stairs.x, hy = stairs.y + 2;
  if (!plainFloor(hx, hy) || itemAt(hx, hy)) {                       // 置けないときは階段の隣
    const p = DIRS.map(([dx, dy]) => ({ x: stairs.x + dx, y: stairs.y + dy })).find(q => plainFloor(q.x, q.y) && !itemAt(q.x, q.y));
    if (p) { hx = p.x; hy = p.y; }
  }
  items.push({ ...HEART, x: hx, y: hy });
  addLog('青い灯火が揺らめいている……');
}
// ===== デバッグ（DEBUG のときだけメニューに出る） =====
function debugToFloor(f) { hideOverlay(); cancelWalk(); floor = f; enterFloor(); }
const nextBossFloor = f => { let n = f + 1; while (!isReturnFloor(n)) n++; return n; };
function debugLevelUp(n) { const target = player.lv + n; while (player.lv < target) gainExp(expToNext(player.lv) - player.exp); }

// ワープ先：ボス部屋が閉ざされている間は、ボス部屋の中だけ
const warpRoom = () => bossLocked ? rooms[BOSS_ROOM] : rooms[rnd(0, rooms.length - 1)];

function descend(force = false) {
  if (dead || player.x !== stairs.x || player.y !== stairs.y) return;
  cancelWalk(); stopRepeat(); if (typeof hideEnemyInfo === 'function') hideEnemyInfo();
  if (!force && isReturnFloor(floor)) { showOverlay('choice'); return; }   // 帰還地点：帰還か旅を続けるかを選ぶ
  floor++; sfx('stairs');
  enterFloor();
}
