// Endless Rogue Dungeon — 巻物（眠り・混乱・地図・修理・強化・聖域・引き寄せ）
// 各ファイルは index.html の順に読み込まれ、トップレベルの宣言を共有する（ビルド不要）
// 爆発・ワープ・罠探しは player.js の useItem にある。ここの巻物も useItem から readScroll で呼ぶ

const SCROLL_IDS = ['sleepscroll', 'confscroll', 'mapscroll', 'repair', 'enhance', 'sanctuary', 'gather'];
const REPAIR_RATE = 0.3;          // 修理：最大耐久のこの割合だけ回復（装備しているすべての部位）
const SANCT_TURNS = 8;            // 聖域が続くターン数
const SANCT_BOSS_IGNORE = 0.5;    // ボスが聖域を無視する確率（毎ターン）
let sanct = null;                 // 聖域 { x, y, until }。階を降りると消える（game.js の enterFloor）

// 読んだら true（消費する）、読めなかったら false
function readScroll(it) {
  const id = it.id;
  if (id === 'sleepscroll') {                                            // 見えている敵を1〜2ターン動けなくする（ボスは inflictEnemy で半分）
    const vs = visibleEnemies().filter(e => !e.dormant);
    sfx('warp');
    addLog(vs.length ? '眠りの巻物を読んだ。敵が動けなくなった！' : '眠りの巻物を読んだ。しかし何もいなかった。');
    for (const e of vs) inflictEnemy(e, 'stun', rnd(1, 2));
  } else if (id === 'confscroll') {                                      // 見えている敵を混乱させる（でたらめに動き、ほかの敵も殴る）
    const vs = visibleEnemies().filter(e => !e.dormant);
    sfx('warp');
    addLog(vs.length ? '混乱の巻物を読んだ。敵が混乱した！' : '混乱の巻物を読んだ。しかし何もいなかった。');
    for (const e of vs) inflictEnemy(e, 'conf', statusDuration('conf'));
  } else if (id === 'mapscroll') {                                       // フロアの地形・階段・アイテムをすべて表示
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (map[y][x] !== WALL || DIRS.some(([dx, dy]) => inb(x + dx, y + dy) && map[y + dy][x + dx] !== WALL)) seen.add(idx(x, y));
    }
    addLog('地図の巻物を読んだ。このフロアの様子が分かった。'); sfx('warp');
  } else if (id === 'repair') {                                          // 装備しているすべての部位の耐久を回復
    const eqs = SLOTS.map(s => player.eq[s.key]).filter(Boolean);
    if (!eqs.length) { addLog('修理の巻物を読んだ。しかし何も装備していなかった。'); return true; }
    let n = 0;
    for (const e of eqs) { const add = Math.min(e.durMax - e.durNow, Math.ceil(e.durMax * REPAIR_RATE)); if (add > 0) { e.durNow += add; n++; } }
    addLog(n ? '修理の巻物を読んだ。装備の耐久が回復した。' : '修理の巻物を読んだ。しかし直すところはなかった。'); sfx('equip');
    popup(player.x, player.y, '修理', COL.heal); renderEqBar();
  } else if (id === 'enhance') {                                         // 武器（なければ防具のどれか）の補正を+1
    const arm = ARMOR_SLOTS.map(k => player.eq[k]).filter(Boolean);
    const tgt = player.eq.weapon || (arm.length ? arm[rnd(0, arm.length - 1)] : null);
    if (!tgt) { addLog('強化の巻物を読んだ。しかし強化できる武器も防具も装備していなかった。'); return true; }
    tgt.bonus++;
    addLog(`強化の巻物を読んだ。${tgt.name}が${itemName(tgt)}になった！`); sfx('levelup');
    popup(player.x, player.y, '強化', COL.accent); renderEqBar();
  } else if (id === 'sanctuary') {                                       // 足元に結界：そこにいる間、敵は近づかず攻撃もしない
    sanct = { x: player.x, y: player.y, until: turn + SANCT_TURNS };
    addLog(`聖域の巻物を読んだ。足元に結界が張られた。（${SANCT_TURNS}ターン、このマスにいる間は敵が攻撃してこない）`); sfx('heal');
  } else if (id === 'gather') {                                          // フロアのアイテムを足元のまわりに集める
    const far = items.filter(o => o.id !== 'heart' && !(o.x === player.x && o.y === player.y));
    let n = 0;
    for (const o of far) {
      const p = nearFreeTile(player.x, player.y, 4); if (!p) break;
      o.x = p.x; o.y = p.y; seen.add(idx(p.x, p.y)); n++;
    }
    addLog(n ? `引き寄せの巻物を読んだ。アイテムが${n}個、まわりに集まった！` : '引き寄せの巻物を読んだ。しかし集まる物はなかった。'); sfx('pickup');
  }
  return true;
}
// 旅人の近く（r マス以内）でアイテムのない床。近い順
function nearFreeTile(cx, cy, r) {
  for (let d = 1; d <= r; d++) for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== d) continue;
    const x = cx + dx, y = cy + dy;
    if (plainFloor(x, y) && !itemAt(x, y) && !trapAt(x, y) && !(x === stairs.x && y === stairs.y)) return { x, y };
  }
  return null;
}

// ===== 聖域：敵の番の最初に呼ぶ（enemy.js）。結界に阻まれたら true（この番は終わり） =====
const sanctActive = () => !!(sanct && turn < sanct.until && player.x === sanct.x && player.y === sanct.y);
function sanctTurn(e) {
  if (!sanctActive()) return false;
  if (e.boss && chance(SANCT_BOSS_IGNORE)) return false;              // ボスはときどき結界を破ってくる
  if (cheb(e.x, e.y, player.x, player.y) <= 1) fleeStep(e);            // 隣にいたら離れる
  return true;
}
// 結界のマス：足元から白い光があふれ、マスを光の枠で囲む（render.js から。地面の上、アイテムの下）
function drawSanctuary(ox, oy, ts) {
  if (!sanct || turn >= sanct.until) return;
  const px = ox + sanct.x * ts, py = oy + sanct.y * ts, g = Math.max(1, Math.round(ts / 24));
  const cx = px + ts / 2, cy = py + ts / 2, left = sanct.until - turn;
  const a = left <= 2 ? 0.5 : 0.8;                                      // 切れそうになると薄く
  const gr = ctx.createRadialGradient(cx, cy, ts * 0.2, cx, cy, ts * 1.1);
  gr.addColorStop(0, `rgba(235,245,255,${(0.55 * a).toFixed(3)})`); gr.addColorStop(1, 'rgba(235,245,255,0)');
  ctx.fillStyle = gr; ctx.fillRect(px - ts, py - ts, ts * 3, ts * 3);
  ctx.strokeStyle = `rgba(250,252,255,${a.toFixed(3)})`; ctx.lineWidth = g * 2; ctx.strokeRect(px - g, py - g, ts + g * 2, ts + g * 2);
  ctx.fillStyle = `rgba(250,252,255,${a.toFixed(3)})`;               // 四隅の光の粒
  for (const [qx, qy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) ctx.fillRect(px + qx * ts - g * 2, py + qy * ts - g * 2, g * 4, g * 4);
}
