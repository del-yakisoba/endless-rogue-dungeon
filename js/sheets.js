// Endless Rogue Dungeon — 持ち物・装備・スキルの画面とスキルツリーのルール
// 各ファイルは index.html の順に読み込まれ、トップレベルの宣言を共有する（ビルド不要）

// ===== 持ち物画面 =====
let invSel = -1;
let invMode = 'items', eqSel = null;
// 敵の番の演出中に押された画面は、演出が終わったらすぐ開く（押したのに開かない、を防ぐ。enemy.js の enemiesAct）
let queuedSheet = null;
function openInv(mode = 'items') {
  if (enemyBusy && !dead && !paused) { queuedSheet = mode; return; }
  if (dead || paused || enemyBusy) return;
  queuedSheet = null;
  cancelWalk(); stopRepeat();
  paused = true; invSel = -1; eqSel = null; invMode = mode;
  if (mode === 'equip') brokenSlots.clear();
  renderInv(); renderEqBar();
  document.getElementById('inv').hidden = false;
}
function closeInv() { document.getElementById('inv').hidden = true; paused = false; invSel = -1; eqSel = null; }
const itemColor = it => COL[it.col || it.icon];
const durClass = it => it.durNow <= DUR_WARN ? 'warn' : '';
// 装備の効果を短く
function eqEffect(it) {
  const v = eqPow(it), a = Math.max(1, v);
  if (it.slot === 'weapon') return `攻撃${sign(v)}`;
  if (ARMOR_SLOTS.includes(it.slot)) return `防御${sign(v)}`;
  return { pendant: `回復+${a}`, bracelet: `与ダメージ+${a}`, belt: `被ダメージ-${a}`, anklet: `回避${a * 5}%` }[it.slot];
}
function renderInv() {
  const items = invMode === 'items', equip = invMode === 'equip', skill = invMode === 'skill';
  document.getElementById('tabItems').setAttribute('aria-pressed', items);
  document.getElementById('tabEquip').setAttribute('aria-pressed', equip);
  document.getElementById('tabSkill').setAttribute('aria-pressed', skill);
  document.getElementById('invCount').textContent = items ? `${player.inv.length}/${invMax()}` : '';
  document.getElementById('invStats').textContent = `攻撃 ${effAtk()}　防御 ${effDef()}　Lv${player.lv}`;
  const list = document.getElementById('invList');
  list.hidden = !items;
  document.getElementById('eqGrid').hidden = !equip;
  document.getElementById('eqPick').hidden = !equip || !eqSel;
  document.getElementById('skillView').hidden = !skill;
  if (!items) document.getElementById('invDetail').hidden = true;
  if (equip) { renderEquip(); return; }
  if (skill) { renderSkills(); return; }
  list.innerHTML = player.inv.length
    ? player.inv.map((it, i) => `<li><button type="button" data-i="${i}" aria-pressed="${i === invSel}"><i style="background:${itemColor(it)}"></i>${isEquipped(it) ? '<b class="eq">E</b>' : ''}${itemLabelHtml(it)}</button></li>`).join('')
    : '<li class="inv-empty">何も持っていない。</li>';
  const det = document.getElementById('invDetail');
  det.hidden = invSel < 0;
  if (invSel >= 0) {
    const it = player.inv[invSel];
    document.getElementById('invName').innerHTML = itemLabelHtml(it);
    document.getElementById('invDesc').textContent = it.desc;
    document.getElementById('invUse').textContent = it.slot ? (isEquipped(it) ? '外す' : '装備する') : (it.icon === 'scroll' || it.icon === 'book') ? '読む' : it.icon === 'staff' ? '振る' : '飲む';
    if (it.slot) {
      document.getElementById('invDesc').textContent = `${slotLabel(it.slot)}／${eqEffect(it)}（基本${it.pow}・補正${sign(it.bonus)}）／耐久 ${it.durNow}/${it.durMax}。${fxDesc(it) ? fxDesc(it) + '。' : ''}${it.desc}`;
    }
  }
}

// ===== スキルツリーのルール =====
let skillBranch = 0;
const branches = () => [...SKILLS.warrior, ...SKILLS.mage, ...SKILLS.element, ...SKILLS.common]; // どのキャラでも全系統を取れる
const findNode = id => { for (const b of branches()) { const n = b.nodes.find(n => n.id === id); if (n) return { b, n }; } return null; };
const spentIn = b => b.nodes.reduce((a, n) => a + R(n.id) * (R(n.id) + 1) / 2, 0);        // 系統に使ったSP（ランクkまでの合計＝1+2+…+k）
// 上の段を1つ以上取っていること（上の段が全部「準備中」のときは免除）
const prevTierDone = (b, tier) => tier === 1 || b.nodes.some(n => n.tier === tier - 1 && has(n.id)) || b.nodes.filter(n => n.tier === tier - 1).every(n => n.wip);
const tierOpen = (b, tier) => spentIn(b) >= TIER_SP[tier - 1] && prevTierDone(b, tier);
const sibling = (b, n) => n.opt ? b.nodes.find(m => m.tier === n.tier && m.opt && m.id !== n.id) : null;
const nextCost = n => R(n.id) + 1;                                                          // 次のランクに必要なSP
function nodeState(b, n) {
  if (n.wip) return 'wip';
  const sib = sibling(b, n);
  if (sib && has(sib.id)) return 'blocked';
  if (R(n.id) >= n.max) return 'max';
  if (!tierOpen(b, n.tier)) return 'locked';
  if (n.tier === 1 && !R(n.id) && SPELL_IDS.some(id => SPELLS[id].tree === n.id) && slotsFull()) return 'full';   // 技と魔法で4つまで（spells.js）
  return 'ready';
}
const canLearn = (b, n) => nodeState(b, n) === 'ready' && player.sp >= nextCost(n);
const branchCan = b => b.nodes.some(n => canLearn(b, n));

// ===== スキル画面：系統タブ（キャラ専用の段・共通の段）と、選んだ系統の段の一覧 =====
function renderSkills() {
  const bs = branches(), nW = SKILLS.warrior.length, nM = SKILLS.mage.length, nE = SKILLS.element.length, oE = nW + nM;
  if (skillBranch >= bs.length) skillBranch = 0;
  document.getElementById('skillSp').textContent = player.sp;
  document.getElementById('skillPassive').textContent = 'どの系統も取れる。段は系統に使ったSPの合計で開く。魔法は技と同じ4つの枠を使う';
  const tab = (b, k) => `<button type="button" data-branch="${k}" class="${branchCan(b) ? 'can' : ''}" aria-pressed="${k === skillBranch}">${b.name}<small>使用${spentIn(b)}</small></button>`;
  document.getElementById('skillTabs').innerHTML =
    `<div class="skill-tabrow own"><span>戦士系</span>${bs.slice(0, nW).map((b, k) => tab(b, k)).join('')}</div>` +
    `<div class="skill-tabrow own"><span>魔法系</span>${bs.slice(nW, oE).map((b, k) => tab(b, k + nW)).join('')}</div>` +
    `<div class="skill-tabrow elem"><span>属性</span>${bs.slice(oE, oE + 4).map((b, k) => tab(b, k + oE)).join('')}</div>` +       // 属性魔法は2列（4＋3）
    `<div class="skill-tabrow elem"><span></span>${bs.slice(oE + 4, oE + nE).map((b, k) => tab(b, k + oE + 4)).join('')}</div>` +
    `<div class="skill-tabrow common"><span>共通</span>${bs.slice(oE + nE).map((b, k) => tab(b, k + oE + nE)).join('')}</div>`;
  const b = bs[skillBranch], spent = spentIn(b);
  const nextTier = [2, 3, 4, 5].find(t => spent < TIER_SP[t - 1]);
  document.getElementById('skillBranchInfo').textContent =
    `${b.name}に使ったSPの合計：${spent}` + (nextTier ? `　→ あと${TIER_SP[nextTier - 1] - spent}SP使うと${nextTier}段目が開く` : '　→ 全段が開いている');
  let html = '';
  for (let t = 1; t <= 5; t++) {
    const ns = b.nodes.filter(n => n.tier === t);
    const open = tierOpen(b, t);
    const need = Math.max(0, TIER_SP[t - 1] - spent);
    const lock = open ? '' : need > 0 ? `この系統にあと${need}SP使うと開く` : `${t - 1}段目を取ると開く`;
    html += `<li class="skill-tier ${open ? '' : 'closed'}"><span class="tier">${t}</span><span class="tier-note">${t}段目${
      ns.length > 1 ? '（どちらか1つだけ）' : ''}${lock ? '　' + lock : ''}</span></li>`;
    for (const n of ns) {
      const st = nodeState(b, n), r = R(n.id), cost = nextCost(n);
      let right;
      if (st === 'wip') right = '<span class="state">準備中</span>';
      else if (st === 'blocked') right = `<span class="state">${sibling(b, n).name}を選択</span>`;
      else if (st === 'max') right = '<span class="state">最大</span>';
      else if (st === 'full') right = '<span class="state">技・魔法の枠がいっぱい</span>';
      else if (st === 'locked') right = '<span class="state">未開放</span>';
      else right = `<button type="button" data-learn="${n.id}" ${player.sp >= cost ? '' : 'disabled'}>${r ? '強化' : '習得'}（${cost}SP）</button>`;
      const cls = r ? 'learned' : st === 'ready' ? 'ready' : 'locked';
      html += `<li class="skill-step ${cls} ${st}"><span class="tier">${r ? '✓' : (n.opt || '・')}</span><div class="txt"><b>${n.name} <em>ランク${r}/${n.max === INF ? '∞' : n.max}</em>${n.active ? ' <i class="tag">手動</i>' : ''}</b><small>${n.desc}${n.max > 1 && !n.desc.includes('ランク') ? '（ランクが1上がるごとに、この効果が加わる）' : ''}</small></div>${right}</li>`;
    }
  }
  document.getElementById('skillSteps').innerHTML = html;
}
// 習得・強化はターンを使わない
function learnSkill(id) {
  const { b, n } = findNode(id);
  if (!canLearn(b, n)) return;
  const cost = nextCost(n);
  player.sp -= cost; player.skills.set(id, R(id) + 1);
  if (id === 'c_sv1') { player.maxHp += 4; player.hp += 4; }                // 頑健
  if (id === 'w_def4' || id === 'm_tm4') player.guts++;                    // 不屈・延命：今の階から使える
  if (id === 'm_gd3b') player.barrier++;                                   // 障壁
  addLog(R(id) === 1 ? `スキル「${n.name}」を習得した。` : `スキル「${n.name}」をランク${R(id)}に強化した。`);
  renderInv(); draw(); saveRun();
}

// 装備タブ：10部位の一覧と、選んだ部位の付け替え
function renderEquip() {
  document.getElementById('eqGrid').innerHTML = SLOTS.map(sl => {
    const it = player.eq[sl.key];
    const body = it
      ? `<span>${itemName(it)}</span><small>${eqEffect(it)}・耐久 ${it.durNow}/${it.durMax}</small><div class="durbar"><b class="${durClass(it)}" style="width:${it.durNow / it.durMax * 100}%"></b></div>`
      : `<span>なし</span><small>&nbsp;</small><div class="durbar"></div>`;
    return `<button type="button" class="eq-slot ${it ? '' : 'empty'}" data-slot="${sl.key}" aria-pressed="${eqSel === sl.key}"><small>${sl.label}</small>${body}</button>`;
  }).join('');
  if (!eqSel) return;
  const cur = player.eq[eqSel];
  const cands = player.inv.map((it, i) => ({ it, i })).filter(({ it }) => it.slot === eqSel && it !== cur);
  document.getElementById('eqPickTitle').textContent = cur ? `${slotLabel(eqSel)}：${itemName(cur)}（${eqEffect(cur)}・耐久${cur.durNow}/${cur.durMax}）` : `${slotLabel(eqSel)}：なし`;
  document.getElementById('eqPickDesc').textContent = cur ? cur.desc : '';
  document.getElementById('eqPickSub').textContent = cur ? '付け替える' : '装備する';
  document.getElementById('eqPickList').innerHTML = cands.length
    ? cands.map(({ it, i }) => `<li><button type="button" data-i="${i}"><i style="background:${itemColor(it)}"></i>${itemName(it)}　<small>${eqEffect(it)}・耐久${it.durNow}</small></button></li>`).join('')
    : '<li class="inv-empty">この部位の装備を持っていない。</li>';
  document.getElementById('eqUnequip').parentElement.hidden = !cur;
  document.getElementById('eqUnequip').textContent = cur ? `${itemName(cur)}を外す` : '外す';
}

// 常に見える装備バー：部位ごとの耐久を色で表示し、壊れた部位は装備画面を開くまで赤く残す
// 装備欄で、空いている部位に見本として出す絵
const SLOT_SAMPLE = { weapon: 'sword', shield: 'wshield', head: 'lhat', body: 'lbody', legs: 'llegs', feet: 'lboots', pendant: 'pend', bracelet: 'brace', belt: 'belt', anklet: 'ankle' };
function renderEqBar() {
  const chip = sl => {
    const it = player.eq[sl.key], broken = brokenSlots.has(sl.key);
    const bar = it ? `<i><b class="${durClass(it)}" style="width:${it.durNow / it.durMax * 100}%"></b></i>` : '<i></i>';
    const title = broken ? `${sl.label}：壊れた` : it ? `${sl.label}：${itemName(it)} 耐久${it.durNow}/${it.durMax}` : `${sl.label}：なし`;
    const n = SPRITE16[it ? it.id : SLOT_SAMPLE[sl.key]] ?? 0;               // 空いている部位は、その部位の見本をうすく
    const ic = `<span class="ic" style="background-position:calc(${-(n % 16) * 64}px / 3) calc(${-Math.floor(n / 16) * 64}px / 3)"></span>`;
    return `<button type="button" class="chip ${it ? 'on' : ''} ${broken ? 'broken' : ''} ${it && it.durNow <= DUR_WARN ? 'warn' : ''}" data-slot="${sl.key}" aria-label="${title}" title="${title}">${ic}${broken ? '<span class="x">×</span>' : ''}${bar}</button>`;
  };
  document.getElementById('eqbar').innerHTML = SLOTS.map(chip).join('');
}

let skipEnemyTurn = false; // 時の砂・鬼神で、敵のターンを飛ばす
function endTurn(moved) {
  if (typeof hideEnemyInfo === "function") hideEnemyInfo();                        // 敵の詳細はターンが進んだら閉じる（input.js）
  if (trapFell) { trapFell = false; return; }                                     // 落とし穴で次の階へ落ちた（events.js）
  const before = visibleEnemies();
  turn++;
  tickPlayerStatus();                                                             // 状態異常の残りターン・毒（status.js）
  for (const k in (player.cd || {})) if (player.cd[k] > 0) player.cd[k]--;        // 手動スキルのクールタイム
  if (hasSts(player, 'haste') && player.sts.haste % 2 === 1) skipEnemyTurn = true; // 加速：2回に1回、敵の番を飛ばす
  if (turn % REGEN_TURNS === 0 && player.hp < player.maxHp && !hasSts(player, 'poison')) {
    player.hp = Math.min(player.maxHp, player.hp + 1 + R('c_sv2'));               // 自然治癒
    if (player.eq.pendant) { player.hp = Math.min(player.maxHp, player.hp + accVal('pendant')); wear('pendant'); } // 癒しのペンダント
  }
  if (turn % Math.max(2, MP_REGEN_TURNS - R('m_mp5b')) === 0 && player.mp < player.maxMp) player.mp++;   // 魔力の自然回復（秘術で早くなる）
  if (turn % ST_REGEN_TURNS === 0 && player.st < player.maxSt) player.st++;                                // スタミナの自然回復
  if (!skipEnemyTurn && player.hp <= player.maxHp * 0.5 && chance(0.1 * R('w_fur5a'))) { skipEnemyTurn = true; addLog('鬼神！　もう一度動ける。'); } // 鬼神
  computeVis();
  bossRoomCheck();
  monsterHouseCheck();                                                            // モンスターハウスの部屋に入った（events.js）
  const rest = () => {                                                           // 敵の番が終わってから
    if (player.hp > 0) lavaBurn();                                              // 溶岩の火傷（terrain.js）
    if (player.hp <= 0) { gameOver(); return; }
    respawnTick();
    if (stayCheck()) { gameOver(); return; }                                     // フロアの滞在上限（events.js）
    rescueCheck();                                                              // 救助先に着いたか（rescue.js）
    const after = visibleEnemies();
    const newcomer = after.find(e => !before.includes(e) && !e.dormant && !e.sleep);   // 木に化けた木の精は知らせない
    if (newcomer) { addLog(`${newcomer.name}が現れた！`); interrupt = true; }
    const onStairs = player.x === stairs.x && player.y === stairs.y;
    if (onStairs && moved) { addLog('階段がある。'); interrupt = true; }
    document.getElementById('descend').hidden = !onStairs;
    draw();
    saveRun();
    autoPassIfBlocked();                                                        // 足止め・石化・鈍足の休みなら自動でターンを進める
  };
  if (skipEnemyTurn) { skipEnemyTurn = false; rest(); } else enemiesAct(rest);  // 攻撃してくる敵は1体ずつ見せる（enemy.js）
}

function gameOver() {
  if (tryRewind()) return;                                                        // 巻き戻し（status.js）
  dead = true; cancelWalk(); stopRepeat(); clearSave(); sfx('gameover');
  if (runActive) { player.deaths = (player.deaths || 0) + 1; addDeath(); }      // 倒れた回数（救助されても残る）
  clearTitleGains(); if (runActive) earnDeathTitles();                         // 称号（titles.js）
  const last = floorLog.slice(-6);                                               // 力尽きる直前のログ（死因が分かるように）
  addLog(`B${floor}F で力尽きた…`);
  document.getElementById('descend').hidden = true;
  setDeathLog(last);
  // すぐに結果を出さない。①とどめの一撃の動き（踏み込み・エフェクト・ダメージの数字）を最後まで見せてから、
  // ②倒れる（薄くなって画面が沈む）ところを見せ、③結果の画面を出す
  const now = performance.now();
  let hold = Math.max(DEATH_HOLD_MIN, moveAnimUntil - now + 250);              // 動いている途中ならその終わりまで
  if (pfxList.length) hold = Math.max(hold, DEATH_HOLD_FX);                      // エフェクトが出ていれば消えるまで
  hold = Math.min(hold, DEATH_HOLD_MAX);
  deathAt = 0; moveAnimUntil = Math.max(moveAnimUntil, now + hold + DEATH_MS + 50);
  if (!fxRaf) fxRaf = requestAnimationFrame(fxLoop);
  setTimeout(() => {
    if (!dead) return;
    deathAt = performance.now();
    setTimeout(() => { if (dead) { showOverlay('over'); draw(); } }, DEATH_MS);
  }, hold);
  draw();
}
const DEATH_MS = 1500;                                       // 倒れていく時間
const DEATH_HOLD_MIN = 700, DEATH_HOLD_FX = 1000, DEATH_HOLD_MAX = 2000;   // とどめの一撃を見せる時間
let deathAt = 0;
// 結果の画面に「最期の記録」を出す。いちばん最後にダメージを受けた行を死因として強調する
const DEATH_CAUSE = /ダメージ|砂嵐|毒|火傷|燃え|爆発|叩きつけ/;
function setDeathLog(lines) {
  const el = document.getElementById('deathLog');
  const ci = lines.map(t => DEATH_CAUSE.test(String(t).replace(/<[^>]+>/g, ''))).lastIndexOf(true);
  el.innerHTML = lines.length ? `<p class="dl-head">最期の記録</p><ul>${lines.map((t, i) => `<li${i === ci ? ' class="cause"' : ''}>${t}</li>`).join('')}</ul>` : '';
}
