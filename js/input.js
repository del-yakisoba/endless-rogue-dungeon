// Endless Rogue Dungeon — 入力・ボタン・起動
// 各ファイルは index.html の順に読み込まれ、トップレベルの宣言を共有する（ビルド不要）

// ===== 入力：十字パッド（長押しで連続移動） =====
let repeatT = null;
const stopRepeat = () => { clearTimeout(repeatT); clearInterval(repeatT); repeatT = null; };
document.querySelectorAll('#pad button').forEach(b => {
  const [dx, dy] = b.dataset.d.split(',').map(Number);
  b.addEventListener('pointerdown', ev => {
    ev.preventDefault(); stopRepeat(); cancelWalk();
    if (pendingAim) { resolveAim(dx, dy); return; }
    if (b.classList.contains('stairs')) { descend(); return; }          // 階段の上では足踏みの代わりに降りる
    act(dx, dy);
    if (interrupt) return;
    repeatT = setTimeout(() => {
      repeatT = setInterval(() => { act(dx, dy); if (interrupt) stopRepeat(); }, 120);
    }, 320);
  });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(t => b.addEventListener(t, stopRepeat));
  b.addEventListener('contextmenu', e => e.preventDefault());
});

// iPhone で長押しすると出る虫眼鏡（文字選択のルーペ）を止める：指を置いた時点の touchstart を打ち消す。
// 十字キー・攻撃・技バーは pointer イベントで動かしているので、touchstart を止めても操作は変わらない（click を使うボタンには付けない）
for (const id of ['pad', 'atk', 'techBar']) document.getElementById(id).addEventListener('touchstart', e => e.preventDefault(), { passive: false });

// ===== 入力：攻撃ボタン（フリック入力式） =====
// タップ＝向いている方向に攻撃 / 少し長押し＝周囲8マスを表示 / 指をずらして離す＝その方向に攻撃
// 一度ずらしたあと、ボタンの中心あたりに指を戻して離す＝キャンセル（ターンは進まない）
let aimDir = null, atkStart = null, atkHoldT = null, atkMoved = false, atkCancel = false;
const atkBtn = document.getElementById('atk');
const FLICK_PX = 18, HOLD_MS = 220;
function endAim() { clearTimeout(atkHoldT); atkStart = null; aimDir = pendingAim ? player.dir : null; atkMoved = false; atkCancel = false; atkBtn.classList.remove('aiming'); draw(); }
// フリックのキャンセル：中心に戻したら狙いの表示を消し、離したら「やめた」と出す
function flickCanceled() { popup(player.x, player.y, 'やめた', COL.muted); draw(); }
atkBtn.addEventListener('pointerdown', e => {
  e.preventDefault();
  if (dead) return;
  stopRepeat(); cancelWalk();
  try { atkBtn.setPointerCapture(e.pointerId); } catch (_) {}
  atkStart = { x: e.clientX, y: e.clientY }; atkMoved = false; atkCancel = false;
  atkHoldT = setTimeout(() => { aimDir = player.dir; atkBtn.classList.add('aiming'); draw(); }, HOLD_MS);
});
atkBtn.addEventListener('pointermove', e => {
  if (!atkStart) return;
  const vx = e.clientX - atkStart.x, vy = e.clientY - atkStart.y;
  if (Math.hypot(vx, vy) < FLICK_PX) {
    if (atkMoved && !atkCancel) { atkCancel = true; aimDir = null; atkBtn.classList.remove('aiming'); draw(); }   // 中心に戻した：キャンセルの構え
    return;
  }
  clearTimeout(atkHoldT);
  atkMoved = true; atkCancel = false; aimDir = dirFromVec(vx, vy); atkBtn.classList.add('aiming'); draw();
});
atkBtn.addEventListener('pointerup', () => {
  if (!atkStart) return;
  const dir = atkMoved ? aimDir : player.dir; // 指を動かさずに離したら向いている方向
  const aiming = !!pendingAim;
  if (atkCancel) { endAim(); flickCanceled(); return; }                    // 中心に戻して離した：キャンセル
  endAim();
  if (aiming) resolveAim(dir[0], dir[1]); else attack(dir[0], dir[1]);
});
atkBtn.addEventListener('pointercancel', endAim);
atkBtn.addEventListener('contextmenu', e => e.preventDefault());

// ===== 入力：技ボタン（ワンタップで技を出す。攻撃ボタンと同じフリック入力式） =====
// タップ＝向いている方向に出す / 少し長押し＝効果範囲を表示 / 指をずらして離す＝その方向に出す
// 方向のない技（回転斬り・衝撃波）はタップで即発動
// 一度ずらしたあと、ボタンの中心あたりに指を戻して離す＝キャンセル（攻撃ボタンと同じ）
let techBarSig = '', tbHold = null;
// 技ボタンの列：技と魔法で共通の4枠（覚えた技 → 覚えた魔法の順。空きは点線）
function renderTechBar() {
  if (!player) return;
  const bar = document.getElementById('techBar');
  const list = techList();                                             // 覚えた順（techs.js）
  const sig = list.map(id => id + (canPay(TECHS[id]) ? 1 : 0) + TECHS[id].cost).join(',') + (tbHold ? '|' + tbHold.id : '');
  if (sig === techBarSig) return;
  techBarSig = sig;
  const cols = Math.max(TECH_MAX, list.length);                         // 古いデータで5つ以上あっても全部出す
  let html = '';
  for (const id of list) {
    const t = TECHS[id];
    html += `<button type="button" data-tb="${id}" class="${t.kind === 'magic' ? 'mag' : ''}${tbHold && tbHold.id === id ? ' aiming' : ''}" ${canPay(t) ? '' : 'disabled'}>${t.name}<small>${GAUGES[techGauge(t)].short}${t.cost}</small></button>`;
  }
  for (let k = list.length; k < cols; k++) html += '<span class="tb-empty"></span>';
  bar.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
  bar.innerHTML = html;
}
function tbEnd(keepPreview) {
  if (!tbHold) return;
  clearTimeout(tbHold.t);
  tbHold = null;
  if (!keepPreview) { pendingAim = null; aimDir = null; }
  draw();
}
const techBarEl = document.getElementById('techBar');
techBarEl.addEventListener('pointerdown', e => {
  const b = e.target.closest('button[data-tb]'); if (!b) return;
  e.preventDefault();
  if (dead || paused || enemyBusy || b.disabled) return;
  stopRepeat(); cancelWalk();
  if (pendingAim) finishAim();                                       // アイテムの方向選択中なら取り消す
  const id = b.dataset.tb;
  try { techBarEl.setPointerCapture(e.pointerId); } catch (_) {}
  tbHold = { id, x: e.clientX, y: e.clientY, moved: false, cancel: false, t: null };
  if (TECHS[id].aim) tbHold.t = setTimeout(() => { if (!tbHold) return; pendingAim = { kind: 'tech', id }; aimDir = player.dir; draw(); }, HOLD_MS);
  draw();
});
techBarEl.addEventListener('pointermove', e => {
  if (!tbHold || !TECHS[tbHold.id].aim) return;
  const vx = e.clientX - tbHold.x, vy = e.clientY - tbHold.y;
  if (Math.hypot(vx, vy) < FLICK_PX) {
    if (tbHold.moved && !tbHold.cancel) { tbHold.cancel = true; aimDir = null; draw(); }   // 中心に戻した：キャンセルの構え
    return;
  }
  clearTimeout(tbHold.t);
  tbHold.moved = true; tbHold.cancel = false; pendingAim = { kind: 'tech', id: tbHold.id }; aimDir = dirFromVec(vx, vy); draw();
});
techBarEl.addEventListener('pointerup', () => {
  if (!tbHold) return;
  const id = tbHold.id, dir = tbHold.moved ? aimDir : player.dir;
  if (tbHold.cancel) { tbEnd(); flickCanceled(); return; }                 // 中心に戻して離した：キャンセル
  tbEnd();
  player.dir = dir;
  useTech(id, dir);
  endTurn(false);
});
techBarEl.addEventListener('pointercancel', () => tbEnd());
techBarEl.addEventListener('contextmenu', e => e.preventDefault());

// ===== 自動移動：既知の床だけを通る最短経路（BFS） =====
function findPath(tx, ty) {
  const prev = new Int32Array(W * H).fill(-1), start = idx(player.x, player.y);
  prev[start] = start;
  const q = [start];
  const blocked = new Set(visibleEnemies().map(e => idx(e.x, e.y)));
  while (q.length) {
    const k = q.shift(), x = k % W, y = (k / W) | 0;
    if (x === tx && y === ty) break;
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy, nk = idx(nx, ny);
      if (!canStep(x, y, dx, dy) || prev[nk] !== -1 || !seen.has(nk) || blocked.has(nk)) continue;
      if (knownTrapAt(nx, ny) && !(nx === tx && ny === ty)) continue;           // 見つけた罠はよける（目的地なら踏む）
      prev[nk] = k; q.push(nk);
    }
  }
  const end = idx(tx, ty);
  if (prev[end] === -1) return null;
  const path = [];
  for (let k = end; k !== start; k = prev[k]) path.push(k);
  return path.reverse();
}

let walkT = null, walkTarget = null, view = null;
function cancelWalk() { clearInterval(walkT); walkT = null; if (walkTarget) { walkTarget = null; draw(); } }
function startWalk(tx, ty) {
  const path = findPath(tx, ty);
  if (!path) { addLog('そこへは行けない。'); return; }
  walkTarget = { x: tx, y: ty };
  const stepOnce = () => {
    if (enemyBusy) return;                                // 敵の攻撃を見せている間は待つ
    const k = path.shift();
    const dx = (k % W) - player.x, dy = ((k / W) | 0) - player.y;
    act(dx, dy);
    if (interrupt || !path.length) cancelWalk();
  };
  stepOnce();
  if (walkTarget) walkT = setInterval(stepOnce, WALK_MS);
}

// ===== 敵の詳細：見えている敵をタップすると名前と属性を出す（ターンは進まない） =====
const ELEM_COL = { fire: '#ff7a4d', thunder: '#7fe3ff', ice: '#a9d8ff', water: '#5aa0ff', wind: '#9be89b', rock: '#c9a46b', wood: '#5fc46a' };
const elemTags = list => list.length ? list.map(el => `<span style="color:${ELEM_COL[el]}">${DEMON_ELEM_NAME[el]}</span>`).join('・') : 'なし';
let infoEnemy = null;
function showEnemyInfo(e) {
  const el = document.getElementById('enemyInfo'), er = elemOf(e);
  const own = e.hero ? e.elem : e.boss || e.shadow ? demonElem(e.id) : null;   // 魔神・堕ちた旅人は名前（使う魔法）の属性
  el.innerHTML = `<b>${e.name}</b>`
    + (own ? `<div>属性　${elemTags([own])}</div>` : '')
    + `<div>弱点　${elemTags(er.weak)}</div><div>耐性　${elemTags(er.resist)}</div>`;
  el.hidden = false; infoEnemy = e;
}
function hideEnemyInfo() { if (!infoEnemy) return; document.getElementById('enemyInfo').hidden = true; infoEnemy = null; }
document.getElementById('enemyInfo').addEventListener('pointerup', e => { e.stopPropagation(); hideEnemyInfo(); });

// ===== 入力：マップをタップ =====
// 敵＝詳細を表示 / 自分＝足踏み / 隣＝1歩 / 見たことのある床＝そこまで自動移動 / それ以外＝その方向へ1歩
cv.addEventListener('pointerup', e => {
  if (walkT) { cancelWalk(); return; } // 移動中のタップは停止
  const r = cv.getBoundingClientRect(), s = cv.width / r.width;
  const px = (e.clientX - r.left) * s, py = (e.clientY - r.top) * s;
  const tx = Math.floor((px - view.ox) / view.ts), ty = Math.floor((py - view.oy) / view.ts);
  const d = cheb(tx, ty, player.x, player.y);
  if (pendingAim) { if (d === 0) resolveAim(0, 0); else { const [a, b] = dirFromVec(tx - player.x, ty - player.y); resolveAim(a, b); } return; }
  const foe = inb(tx, ty) && vis.has(idx(tx, ty)) ? enemyAt(tx, ty) : null;
  if (foe) { if (infoEnemy === foe) hideEnemyInfo(); else showEnemyInfo(foe); return; }
  if (infoEnemy) { hideEnemyInfo(); return; }   // 詳細を開いているときのタップは閉じるだけ
  if (d === 0) { act(0, 0); return; }
  if (d === 1) { act(tx - player.x, ty - player.y); return; }
  if (inb(tx, ty) && seen.has(idx(tx, ty)) && walkable(tx, ty)) { startWalk(tx, ty); return; }
  const [a, b] = dirFromVec(tx - player.x, ty - player.y); act(a, b);
});

// ===== 入力：キーボード（PC確認用） =====
const KEYS = {
  ArrowUp: [0,-1], ArrowDown: [0,1], ArrowLeft: [-1,0], ArrowRight: [1,0],
  k: [0,-1], j: [0,1], h: [-1,0], l: [1,0], y: [-1,-1], u: [1,-1], b: [-1,1], n: [1,1], '.': [0,0],
  '8': [0,-1], '2': [0,1], '4': [-1,0], '6': [1,0], '7': [-1,-1], '9': [1,-1], '1': [-1,1], '3': [1,1], '5': [0,0]
};
window.addEventListener('keydown', e => { if (e.target.tagName === 'INPUT' || paused) return; if (pendingAim) { const d = KEYS[e.key]; if (e.key === 'Escape') cancelAim(); else if (d) { e.preventDefault(); resolveAim(d[0], d[1]); } return; } if (e.key === '>' || e.key === 'Enter') { descend(); return; } if (e.key === 'f' || e.key === ' ') { e.preventDefault(); attack(...player.dir); return; } if (e.key === 't') { openTechPanel(); return; } const d = KEYS[e.key]; if (d) { e.preventDefault(); cancelWalk(); act(d[0], d[1]); } });

// メニューボタン：開いているときにもう一度押すとゲームに戻る
// iPhone では、画面の演出が重いとき（ボス戦など）にタップの click が届かないことがあるため、指を離した瞬間（pointerup）で開く。
// pointerup で開いた直後の click は無視する（二重に開閉しないように）。マウス・キーボードは従来どおり click で
let menuTapAt = 0;
function menuToggle() {
  if (dead || !document.getElementById('title').hidden || overMode === 'choice') return;
  if (!document.getElementById('over').hidden) { hideOverlay(); return; }
  closeInv(); closeTechPanel(); showOverlay('menu');
}
document.getElementById('menuBtn').addEventListener('pointerup', e => { if (e.pointerType === 'mouse') return; menuTapAt = performance.now(); menuToggle(); });
document.getElementById('menuBtn').addEventListener('click', () => { if (performance.now() - menuTapAt < 700) return; menuToggle(); });
const toggleSheet = mode => { if (pendingAim) { cancelAim(); return; } if (document.getElementById('inv').hidden) openInv(mode); else if (invMode === mode) closeInv(); else { invMode = mode; invSel = -1; eqSel = null; if (mode === 'equip') brokenSlots.clear(); renderInv(); renderEqBar(); } };
document.getElementById('bagBtn').addEventListener('click', () => toggleSheet('items'));
document.getElementById('eqBtn').addEventListener('click', () => toggleSheet('equip'));
document.getElementById('eqbar').addEventListener('click', e => {
  const c = e.target.closest('[data-slot]'); if (!c) return;
  if (document.getElementById('inv').hidden) openInv('equip');
  else { invMode = 'equip'; brokenSlots.clear(); }
  eqSel = c.dataset.slot; renderInv(); renderEqBar();
  document.getElementById('eqPick').scrollIntoView?.({ block: 'nearest' });
});
document.getElementById('tabItems').addEventListener('click', () => { invMode = 'items'; invSel = -1; renderInv(); });
document.getElementById('tabEquip').addEventListener('click', () => { invMode = 'equip'; eqSel = null; brokenSlots.clear(); renderInv(); renderEqBar(); });
// スキルタブを開くときは、習得できる段がある系統を先に表示
const focusLearnable = () => { if (branchCan(branches()[skillBranch] || {})) return; const k = branches().findIndex(branchCan); if (k >= 0) skillBranch = k; };
document.getElementById('tabSkill').addEventListener('click', () => { invMode = 'skill'; focusLearnable(); renderInv(); });
document.getElementById('skillTabs').addEventListener('click', e => {
  const b = e.target.closest('[data-branch]'); if (!b) return;
  skillBranch = Number(b.dataset.branch); renderInv();
});
document.getElementById('skillSteps').addEventListener('click', e => {
  const b = e.target.closest('[data-learn]'); if (!b || b.disabled) return;
  learnSkill(b.dataset.learn);
});
document.getElementById('spBtn').addEventListener('click', () => { focusLearnable(); toggleSheet('skill'); });
document.getElementById('skillBtn').addEventListener('click', () => { focusLearnable(); toggleSheet('skill'); });
document.getElementById('eqGrid').addEventListener('click', e => {
  const b = e.target.closest('[data-slot]'); if (!b) return;
  eqSel = eqSel === b.dataset.slot ? null : b.dataset.slot; renderInv();
  if (eqSel) document.getElementById('eqPick').scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
});
// 付け替え・外すは1ターン経過
document.getElementById('eqPickList').addEventListener('click', e => {
  const b = e.target.closest('button[data-i]'); if (!b) return;
  const i = Number(b.dataset.i); closeInv(); useItem(i); endTurn(false);
});
document.getElementById('eqUnequip').addEventListener('click', () => {
  const cur = player.eq[eqSel]; if (!cur) return;
  const i = player.inv.indexOf(cur); closeInv(); useItem(i); endTurn(false);
});
document.getElementById('invClose').addEventListener('click', closeInv);
document.getElementById('invList').addEventListener('click', e => {
  const b = e.target.closest('button[data-i]'); if (!b) return;
  invSel = Number(b.dataset.i); renderInv();
});
document.getElementById('invUse').addEventListener('click', () => {
  if (invSel < 0) return;
  const i = invSel; closeInv();
  if (player.inv[i].aim) { startAim(i); return; } // 方向指定アイテムは、使ったあとに方向を選ぶ
  const bk = player.inv[i];
  const bookBlocked = bk.id === 'book' && (player.techs.includes(bk.tech) ? ((player.techBook || {})[bk.tech] || 0) >= BOOK_BOOST_MAX : slotsFull());
  if (bookBlocked) { useItem(i); draw(); return; } // 読めないときはターンを使わない
  useItem(i); endTurn(false); // 使うと1ターン経過
});
document.getElementById('aimCancel').addEventListener('click', cancelAim);
document.getElementById('techBtn').addEventListener('click', () => {
  if (pendingAim) { cancelAim(); return; }
  if (!document.getElementById('techPanel').hidden) { closeTechPanel(); return; }
  if (paused) return;
  openTechPanel();
});
document.getElementById('techClose').addEventListener('click', closeTechPanel);
// ログ欄をタップすると、この階のログを一覧で見られる（もう一度タップか「閉じる」で戻る）
document.getElementById('log').addEventListener('click', () => { if (!document.getElementById('logPanel').hidden) closeLogPanel(); else openLogPanel(); });
document.getElementById('logClose').addEventListener('click', closeLogPanel);
document.getElementById('techGrid').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.disabled) return;
  if (b.dataset.tech) {
    const id = b.dataset.tech; closeTechPanel();
    if (TECHS[id].aim) startTechAim(id); else { useTech(id, player.dir); endTurn(false); }
  }
  if (b.dataset.active) { closeTechPanel(); if (useActive(b.dataset.active)) endTurn(false); else draw(); }   // 一喝・時間停止
});
document.getElementById('invDrop').addEventListener('click', () => {
  if (invSel < 0) return;
  const i = invSel; closeInv();
  if (dropItem(i)) endTurn(false); else draw();
});
document.getElementById('closeOver').addEventListener('click', hideOverlay);
// 帰還地点
document.getElementById('goReturn').addEventListener('click', returnHome);
document.getElementById('goOn').addEventListener('click', () => { hideOverlay(); descend(true); });
document.getElementById('choiceCancel').addEventListener('click', hideOverlay);
// 結果画面・あきらめる（2回押しで確定）
document.getElementById('toTitle').addEventListener('click', showTitle);
document.getElementById('dbgMh').addEventListener('click', () => debugNextEvent({ mh: true }));
let dbgSpecialI = 0;
document.getElementById('dbgSpecial').addEventListener('click', () => { const ks = Object.keys(SPECIALS); debugNextEvent({ special: ks[dbgSpecialI++ % ks.length] }); });
const DBG_LAYOUTS = ['bigroom', 'maze', 'ring', 'cave', 'forest', 'swamp', 'rooms'];
let dbgLayoutI = 0;
document.getElementById('dbgLayout').addEventListener('click', () => debugNextLayout(DBG_LAYOUTS[dbgLayoutI++ % DBG_LAYOUTS.length]));
document.getElementById('dbgTraps').addEventListener('click', debugRevealTraps);
document.getElementById('dbgStay').addEventListener('click', () => { const n = [...STAY_OMENS.map(([t]) => t), STAY_LIMIT].find(t => t > floorTurns); if (n) floorTurns = n - 1; hideOverlay(); addLog(`（滞在 ${floorTurns}ターン）`); });
document.getElementById('dbgBoss').addEventListener('click', () => debugToFloor(nextBossFloor(floor)));
document.getElementById('dbgBossDoor').addEventListener('click', () => { hideOverlay(); player.x = BOSS_DOOR.x; player.y = BOSS_DOOR.y + 1; player.dir = [0, -1]; computeVis(); draw(); saveRun(); });
document.getElementById('dbgLv').addEventListener('click', e => {   // メニューは開いたまま（続けて押せる）。上がったことはボタンの文字で分かるように
  debugLevelUp(5); showOverlay('menu');
  e.currentTarget.textContent = `レベル+5（いま Lv${player.lv}）`;
});
document.getElementById('dbgHeal').addEventListener('click', () => { player.hp = player.maxHp; player.st = player.maxSt; player.mp = player.maxMp; hideOverlay(); draw(); });
document.getElementById('dbgKill').addEventListener('click', () => { hideOverlay(); enemies.filter(e => e.boss).forEach(b => killEnemy(b)); draw(); saveRun(); });
document.getElementById('dbgDie').addEventListener('click', () => { hideOverlay(); player.hp = 0; gameOver(); });
document.getElementById('dbgReturnDeep').addEventListener('click', () => { hideOverlay(); floor += 100; returnHome(); });
document.getElementById('dbgTitleReset').addEventListener('click', () => { saveBadges([]); addLog('称号をすべてリセットした。'); });
// 救助先の階のその場所へ飛んで、着いたかを確かめる（ボス部屋なら、ボスを倒してから足踏みすると救助できる）
document.getElementById('dbgRescue').addEventListener('click', () => {
  const g = rescueGoal; if (!g) return;
  if (floor !== g.floor) debugToFloor(g.floor); else hideOverlay();
  player.x = g.x; player.y = g.y; computeVis(); endTurn(false);
});
document.getElementById('giveUp').addEventListener('click', () => {
  const b = document.getElementById('giveUp');
  if (!giveUpArmed) { giveUpArmed = true; b.textContent = `もう一度押すとあきらめる（${player.gold}Gは失う）`; return; }
  clearSave(); showTitle();
});
// タイトル兼ショップ
const diveNow = () => {
  if (hasSave() && !diveArmed) { diveArmed = true; renderTitle(); return; }   // 中断中の挑戦があるときは確認
  clearSave(); diveArmed = false;
  const v = document.getElementById('seedInput').value; startDive(normSeed(v) ? v : null);
};
document.getElementById('resume').addEventListener('click', () => resumeRun());
document.getElementById('dive').addEventListener('click', diveNow);
document.getElementById('seedForm').addEventListener('submit', e => { e.preventDefault(); diveNow(); });
document.getElementById('tLastSeed').addEventListener('click', () => { document.getElementById('seedInput').value = lastSeed; diveLabel(); });
document.getElementById('seedInput').addEventListener('input', diveLabel);
document.getElementById('tShop').addEventListener('click', e => { const b = e.target.closest('[data-buy]'); if (b && !b.disabled) buy(b.dataset.buy); });
document.getElementById('tCart').addEventListener('click', e => { const b = e.target.closest('[data-refund]'); if (b) refund(b.dataset.refund); });
document.getElementById('openShop').addEventListener('click', () => { const sec = document.getElementById('shopSec'); sec.hidden = !sec.hidden; renderTitle(); if (!sec.hidden) sec.scrollIntoView?.({ block: 'start', behavior: 'smooth' }); });
document.getElementById('closeShop').addEventListener('click', () => { document.getElementById('shopSec').hidden = true; rescueShop = false; renderTitle(); });
// 救助に向かう画面からショップに寄る（買ったものは救助に持っていける）
const setRescueShop = on => {
  rescueShop = on; if (!on) document.getElementById('shopSec').hidden = true;
  renderTitle();
  (on ? document.getElementById('shopSec') : document.getElementById('goSec')).scrollIntoView?.({ block: 'start', behavior: 'smooth' });
};
document.getElementById('goShop').addEventListener('click', () => setRescueShop(!rescueShop));
document.getElementById('shopBack').addEventListener('click', () => setRescueShop(false));
// スマホのキーボードを閉じる：入力欄の外をタップ・正しいコードを貼ったとき（改行は入れられる）
// ボタンを押したときは、押し終わってから（click で）閉じる。指を置いた瞬間に閉じると、キーボードが引っ込んで画面がずれ、
// ボタンが指の下から逃げて押せないことがある（シードを入れてすぐ「潜る」を押したときなど）
const blurField = e => {
  const a = document.activeElement;
  if (a && (a.tagName === 'TEXTAREA' || a.tagName === 'INPUT') && !e.target.closest('textarea, input')) a.blur();
};
document.addEventListener('pointerdown', e => { if (!e.target.closest('button')) blurField(e); }, true);
document.addEventListener('click', blurField, true);
document.getElementById('sosInput').addEventListener('input', e => { if (!parseSos(e.target.value).err) e.target.blur(); });
document.getElementById('okInput').addEventListener('input', e => { if (/OK-[2-9A-HJ-NP-Z]{4}-?[2-9A-HJ-NP-Z]{4}/i.test(e.target.value)) e.target.blur(); });
document.getElementById('tDebug').addEventListener('click', () => { bank += 1000; saveBank(); renderTitle(); });
document.getElementById('descend').addEventListener('click', () => descend());
// 救助（rescue.js）
document.getElementById('sosBtn').addEventListener('click', requestRescue);
document.getElementById('copyCode').addEventListener('click', copyCode);
document.getElementById('showOk').addEventListener('click', () => { overCode = okMessage(rescueGoal); showOverlay('rescued'); });
document.getElementById('openRescue').addEventListener('click', () => openRescueMode(true));
document.getElementById('closeRescue').addEventListener('click', () => openRescueMode(false));
document.getElementById('sosInput').addEventListener('input', () => { rescueArmed = false; rescueMsg('sosMsg'); renderSosPreview(); });
document.getElementById('goRescue').addEventListener('click', () => {
  const r = startRescue(document.getElementById('sosInput').value);
  if (r === 'confirm') { rescueMsg('sosMsg', 'いま中断中の挑戦がある。'); renderSosPreview(); }
  else if (r) rescueMsg('sosMsg', r);
  else { document.getElementById('sosInput').value = ''; rescueMsg('sosMsg'); }
});
document.getElementById('reviveBtn').addEventListener('click', () => {
  const r = reviveFromWait(document.getElementById('okInput').value);
  if (r) rescueMsg('okMsg', r);
  else { document.getElementById('okInput').value = ''; rescueMsg('okMsg'); }
});
document.getElementById('showSos').addEventListener('click', () => {
  const w = peekWait(), box = document.getElementById('waitCode'); if (!w) return;
  box.hidden = !box.hidden; document.getElementById('copyWait').hidden = document.getElementById('resetWait').hidden = box.hidden;
  if (!box.hidden) box.value = sosMessage(w.sos);
});
// 書き換えてコードを壊してしまったとき用：元の文面に戻す
document.getElementById('resetCode').addEventListener('click', () => { document.getElementById('codeBox').value = overCode; document.getElementById('copyCode').textContent = '文面をコピー'; });
document.getElementById('resetWait').addEventListener('click', () => { const w = peekWait(); if (w) document.getElementById('waitCode').value = sosMessage(w.sos); });
document.getElementById('copyWait').addEventListener('click', e => copyText(document.getElementById('waitCode'), e.currentTarget, 'この文面をコピー'));
// デバッグ：1台で救助を試す（救助待ちは消さずに、自分の救助依頼で救助に向かう／救助完了コードを入れる）
document.getElementById('dbgSelfRescue').addEventListener('click', () => { const w = peekWait(); if (w) startRescue(sosCode(w.sos)); });
document.getElementById('dbgOkCode').addEventListener('click', () => { const w = peekWait(); if (w) document.getElementById('okInput').value = okMessage(w.sos); });
document.getElementById('openRecent').addEventListener('click', () => { const el = document.getElementById('recentList'); el.hidden = !el.hidden; });
document.getElementById('recentList').addEventListener('click', e => { const b = e.target.closest('[data-recent]'); if (b) copyRecent(+b.dataset.recent, b); });
document.getElementById('dbgPreview').addEventListener('click', startPreview);
document.getElementById('pvNext').addEventListener('click', () => { pvStep = (pvStep + 1) % PREVIEWS.length; showPreview(); });
document.getElementById('pvEnd').addEventListener('click', endPreview);
// 確認中は、上のバー以外のボタンを効かなくする
document.addEventListener('click', e => {
  if (!previewing || e.target.closest('#pvBar')) return;
  if (e.target.closest('button')) { e.preventDefault(); e.stopImmediatePropagation(); }
}, true);
for (const ev of ['pointerdown', 'touchstart', 'mousedown']) document.addEventListener(ev, e => {
  if (previewing && !e.target.closest('#pvBar, textarea')) e.stopImmediatePropagation();   // 十字キー・マップのタップも止める
}, true);
document.getElementById('dropWait').addEventListener('click', () => {
  if (!dropWaitArmed) { dropWaitArmed = true; renderRescueTitle(); return; }
  dropWaitArmed = false; clearWait(); renderTitle();
});
new ResizeObserver(resize).observe(document.getElementById('stage'));
best = loadBest();
loadBank(); loadCart(); loadLastSeed();
newGame();      // 背景用（タイトルの裏で描画だけしておく）
showTitle();
if (!story.prologue) playPrologue();   // 初めて起動したときだけ（story.js）
// デバッグ・自動テスト用の窓口（DEBUG時のみ）
if (DEBUG) window.__erd = {
  snap: () => JSON.stringify({ map: map.map(r => Array.from(r).join('')), stairs, enemies: enemies.map(e => [e.id, e.x, e.y, e.hp, e.atk]), items: items.map(it => [it.id, it.x, it.y, it.charges]), start: [player.x, player.y] }),
  player: () => player, enemies: () => enemies, useTech: (id, d) => { useTech(id, d || player.dir); endTurn(false); }, techRange: (id, dx, dy) => techRange(id, dx, dy), bank: () => bank, saveRun, resumeRun, hasSave, clearSave, setBank: n => { bank = n; }, buy, refund, startDive, showTitle, cart: () => cart, descend, gainExp: n => gainExp(n), learn: id => learnSkill(id), R: id => R(id), setRank: (id, r) => player.skills.set(id, r), state: id => { const f = findNode(id); return nodeState(f.b, f.n); }, spent: name => spentIn(branches().find(b => b.name === name)), items: () => items, makeItem: id => makeItem(id, rnd), give: id => { player.inv.push(makeItem(id, rnd)); }, useItem: i => { useItem(i); endTurn(false); }, pickUp,
  newGame, warp: () => { enemies.filter(e => e.boss).forEach(b => killEnemy(b)); player.x = stairs.x; player.y = stairs.y; descend(); }, boss: () => enemies.find(e => e.boss), locked: () => bossLocked,
  info: () => ({ floor, seed, best, hp: player.hp }),
  layout: () => layout, rooms: () => rooms, map: () => map, roomOf: () => roomOf, nextLayout: k => debugNextLayout(k), toFloor: f => debugToFloor(f), vis: () => vis,
};
if (document.fonts) document.fonts.ready.then(() => draw());
