// Endless Rogue Dungeon — 中断セーブ（毎ターン自動保存・タイトルの「続きから」）
// 各ファイルは index.html の順に読み込まれ、トップレベルの宣言を共有する（ビルド不要）

// 保存先はこの端末のブラウザ（localStorage）。保存は常に最新の1つだけで、読み込み直してもやり直しはできない
// マップの形はシード＋階数から作り直せるので保存しない。敵・床のアイテム・見た範囲・プレイヤーを保存する
const SAVE_KEY = 'erd.save';
const SAVE_VERSION = 1;

function hasSave() { try { return !!localStorage.getItem(SAVE_KEY); } catch (_) { return false; } }
function clearSave() { try { localStorage.removeItem(SAVE_KEY); } catch (_) {} }
function peekSave() { try { return JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (_) { return null; } }

let runActive = false; // 「潜る」か「続きから」で始めた挑戦の間だけ保存する（起動時の背景用の挑戦は保存しない）
// 今の挑戦をまるごと保存できる形にする（中断セーブと救助待ちで使う）
function snapshotRun() {
  // 装備は持ち物と同じものを指しているので、持ち物の番号で保存する
  const eq = {};
  for (const k in player.eq) if (player.eq[k]) eq[k] = player.inv.indexOf(player.eq[k]);
  return {
    v: SAVE_VERSION, seed, floor, turn, floorTurns, newRecord, logs, bossLocked, bossLayout: BOSS_LAYOUT, terrain: TERRAIN_VERSION,
    rescue: rescueGoal, floorLog, fev: floorEvent, traps, sanct,
    player: { ...player, eq, skills: [...player.skills] },
    enemies, items, stairs, seen: [...seen],
  };
}
function saveRun() {
  if (!runActive || !player || dead || !document.getElementById('title').hidden) return;
  try { const d = snapshotRun(); d.floorSnap = floorSnap; localStorage.setItem(SAVE_KEY, JSON.stringify(d)); } catch (_) {}
}

function resumeRun() {
  const d = peekSave();
  if (!d || d.v !== SAVE_VERSION) { clearSave(); renderTitle(); return false; }
  if (applyRunData(d)) addLog(`B${floor}F の続きから再開した。`);
  floorSnap = d.floorSnap || null;
  draw();
  return true;
}
// 保存した挑戦を盤面に戻す（続きから・救助されて復活）。ボス階を最初からやり直したときは false
function applyRunData(d) {
  cancelWalk(); stopRepeat(); hideOverlay(); hideTitle(); closeInv(); closeTechPanel(); if (pendingAim) finishAim();
  seed = d.seed; floor = d.floor; turn = d.turn; floorTurns = d.floorTurns || 0; newRecord = d.newRecord; logs = d.logs || []; floorLog = d.floorLog || [...logs];
  dead = false; fx = []; skillBranch = 0; runActive = true; rescueGoal = d.rescue || null;
  genRand = mulberry32(hashStr(seed + '#' + floor));       // マップの形を作り直す
  if (isReturnFloor(floor)) generateBoss(); else generate();
  bossLocked = !!d.bossLocked;
  const p = d.player;
  const eq = {};
  for (const k in p.eq) if (p.eq[k] >= 0) eq[k] = p.inv[p.eq[k]];
  player = { ...p, eq, skills: new Map(p.skills) };
  // なくなったスキル（スキルツリーの「技」系統など）に使っていたSPは返す。覚えた技はそのまま
  let refund = 0;
  for (const [id, r] of player.skills) if (!findNode(id)) { refund += r * (r + 1) / 2; player.skills.delete(id); }
  if (refund) { player.sp += refund; setTimeout(() => addLog(`スキルツリーの変更で、${refund}SPを返却した。`), 0); }
  enemies = d.enemies; items = d.items; stairs = d.stairs; seen = new Set(d.seen);
  floorEvent = d.fev || null; traps = d.traps || []; sanct = d.sanct || null;
  migrateThunder();                                                      // 雷の杖をなくす前の中断データ
  migrateBolt();                                                         // 魔力弾を技の書で覚えていた中断データ                    // 特殊フロア・モンスターハウス・罠（events.js）
  brokenSlots.clear();
  paused = false;
  // ボス階の形が変わった古い中断データは、ボス階の最初からやり直す（プレイヤーの状態はそのまま）
  // マップの作り方が変わった古い中断データは、その階の最初からやり直す（プレイヤーの状態はそのまま）
  if (!isReturnFloor(floor) && d.terrain !== TERRAIN_VERSION) { enemies = []; items = []; seen = new Set(); turn = d.turn; enterFloor(); addLog('マップの作り方が変わったため、この階の最初から再開した。'); return false; }
  if (isReturnFloor(floor) && d.bossLayout !== BOSS_LAYOUT) { enemies = []; items = []; seen = new Set(); setupBossFloor(); addLog('ボス階の形が変わったため、この階の最初から再開した。'); return false; }
  computeVis();
  setStairsUI(player.x === stairs.x && player.y === stairs.y);
  return true;
}

// 雷の杖（廃止）を気力の水に置き換える。骸骨兵が持っていた杖は、その骸骨兵が雷を撃てるようにする
function migrateThunder() {
  const fix = it => it && it.id === 'thunder' ? Object.assign(makeItem('ether', rnd), it.x != null ? { x: it.x, y: it.y } : {}) : it;
  if (player.inv.some(it => it.id === 'thunder')) {
    const eqIdx = {}; for (const k in player.eq) if (player.eq[k]) eqIdx[k] = player.inv.indexOf(player.eq[k]);
    player.inv = player.inv.map(fix);
    for (const k in eqIdx) player.eq[k] = player.inv[eqIdx[k]];
    setTimeout(() => addLog('雷の杖はなくなったので、気力の水に置き換えた。'), 0);
  }
  items = items.map(fix);
  for (const e of enemies) if (e.bag && e.bag.some(it => it.id === 'thunder')) { e.bag = e.bag.filter(it => it.id !== 'thunder'); if (e.id === 'skel') e.zapper = true; }
}

// 魔力弾はスキル「魔弾」の魔法になった：技として覚えていたら外して魔弾を1ランク（SPは使わない）。魔力弾の技の書は別の技の書に
function migrateBolt() {
  if (player.techs.includes('bolt')) {
    player.techs = player.techs.filter(id => id !== 'bolt');
    if (!player.skills.get('e_mb1')) player.skills.set('e_mb1', 1);
    setTimeout(() => addLog('魔力弾はスキル「魔弾」の魔法になった。魔弾をランク1で覚えている。'), 0);
  }
  const fixBook = it => { if (it && it.id === 'book' && it.tech === 'bolt') Object.assign(it, makeItem('book', rnd), it.x != null ? { x: it.x, y: it.y } : {}); };
  player.inv.forEach(fixBook); items.forEach(fixBook);
}

// アプリの切り替えやページを閉じる直前にも保存する
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveRun(); });
window.addEventListener('pagehide', saveRun);
