// Endless Rogue Dungeon — ダメージ表示・ログ・描画
// 各ファイルは index.html の順に読み込まれ、トップレベルの宣言を共有する（ビルド不要）

// ===== ダメージ表示 =====
let fxRaf = null;
function popup(x, y, text, color) {
  fx.push({ x, y, text: String(text), color, t0: performance.now() });
  if (!fxRaf) fxRaf = requestAnimationFrame(fxLoop);
}
function fxLoop() {
  const now = performance.now();
  const wasActive = fx.length || pfxList.length;
  fx = fx.filter(f => now - f.t0 < 700);
  draw();
  // 演出が終わった直後も1回描き直す（最後のコマが画面に残らないように）。pfxList は pfx.js
  fxRaf = (fx.length || pfxList.length || now < moveAnimUntil || wasActive) ? requestAnimationFrame(fxLoop) : null;
}

// ===== 移動アニメーション：マスを移ったキャラを前の位置から滑らかに動かす =====
// 位置が変わったら自動で補間する（歩き・敵の移動・押し返し・突進など）。2マスより遠い移動（ワープ・階の移動）は一瞬で切り替える
const MOVE_MS = 110;
let moveAnimUntil = 0;
const moveTw = new WeakMap();
function animPos(ent, now) {
  let a = moveTw.get(ent);
  if (!a) { a = { fx: ent.x, fy: ent.y, tx: ent.x, ty: ent.y, t0: -1e9, dur: MOVE_MS }; moveTw.set(ent, a); }
  const p0 = Math.min(1, (now - a.t0) / a.dur);
  if (a.tx !== ent.x || a.ty !== ent.y) {
    const cx = a.fx + (a.tx - a.fx) * p0, cy = a.fy + (a.ty - a.fy) * p0;   // 動いている途中ならそこから
    const dist = Math.max(Math.abs(ent.x - cx), Math.abs(ent.y - cy));
    if (dist > 2.5 && !ent._slide) { a.fx = a.tx = ent.x; a.fy = a.ty = ent.y; a.t0 = -1e9; }
    else {
      a.dur = ent._slide ? MOVE_MS * Math.max(1, dist * 0.6) : MOVE_MS;          // 氷で滑ったときは距離に応じて長め
      a.fx = cx; a.fy = cy; a.tx = ent.x; a.ty = ent.y; a.t0 = now;
      moveAnimUntil = Math.max(moveAnimUntil, now + a.dur);
      if (!fxRaf) fxRaf = requestAnimationFrame(fxLoop);
    }
  }
  ent._slide = false;
  const p = Math.min(1, (now - a.t0) / a.dur), k = 1 - (1 - p) * (1 - p);  // 少し減速して止まる
  return [a.fx + (a.tx - a.fx) * k, a.fy + (a.ty - a.fy) * k];
}
const visibleEnemies = () => enemies.filter(e => vis.has(idx(e.x, e.y)));

// ===== ログ =====
// 画面下には直近3行。その階のログはすべて floorLog に残し、ログ欄をタップすると一覧で見られる
let floorLog = [];
const FLOOR_LOG_MAX = 400;
function addLog(t) { logs.push(t); if (logs.length > 2) logs.shift(); floorLog.push(t); if (floorLog.length > FLOOR_LOG_MAX) floorLog.shift(); renderLog(); }
function openLogPanel() {
  if (dead || enemyBusy || !floor || !document.getElementById('title').hidden) return;
  cancelWalk(); stopRepeat(); closeTechPanel(); paused = true;
  document.getElementById('logTitle').textContent = `B${floor}F のログ（${floorLog.length}件）`;
  const list = document.getElementById('logList');
  list.innerHTML = floorLog.length ? floorLog.map(t => `<li>${t}</li>`).join('') : '<li class="muted">まだ何もない</li>';
  document.getElementById('logPanel').hidden = false;
  list.scrollTop = list.scrollHeight;                                         // いちばん新しいログが見えるように
}
function closeLogPanel() { const p = document.getElementById('logPanel'); if (p.hidden) return; p.hidden = true; paused = false; }
function renderLog() { document.getElementById('log').innerHTML = logs.map(t => `<div>${t}</div>`).join(''); }

// ===== 描画 =====
const cv = document.getElementById('cv');
let ctx = cv.getContext('2d');   // 縁取りした絵を作る間だけ一時的に別のキャンバスへ向ける（outlinedSprite）
const css = getComputedStyle(document.documentElement);
const C = k => css.getPropertyValue(k).trim();
const COL = { floor: C('--floor'), cor: C('--floor-cor'), wall: C('--wall'), edge: C('--wall-edge'), accent: C('--accent'), slime: C('--slime'), bat: C('--e-bat'), goblin: C('--e-goblin'), skel: C('--e-skel'), golem: C('--e-golem'), wolf: C('--e-wolf'), turtle: C('--e-turtle'), treant: C('--e-treant'), archer: C('--e-archer'), frog: C('--e-frog'), leech: C('--e-leech'), ghost: C('--e-ghost'), raiju: C('--e-raiju'), raicho: C('--e-raicho'), herb: C('--i-herb'), potion: C('--i-potion'), scroll: C('--i-scroll'), staff: C('--i-staff'), weapon: C('--i-weapon'), shield: C('--i-shield'), leather: C('--i-leather'), iron: C('--i-iron'), steel: C('--i-steel'), mithril: C('--i-mithril'), adaman: C('--i-adaman'), acc: C('--i-acc'), book: C('--i-book'), heal: C('--heal'), aim: C('--aim'), fg: C('--fg'), hp: C('--hp'), warn: C('--warn'), muted: C('--muted') };

// 主人公の画像（tools/hero_sprite.py で作る）。読み込めたら描き直す
const heroImg = new Image();
heroImg.onload = () => { if (typeof draw === 'function' && map) draw(); };
heroImg.src = 'img/hero.png';
// 歩き：1歩ごとに左右の足を交互に出し、少しして直立に戻す（img/hero.png の2段目・3段目）
const HERO_STEP_MS = 170;
// 被ダメージ：痛っの顔（img/hero.png の4段目）を少し見せる。大ダメージ（最大HPの20%以上）のときは画面も揺らす
const HERO_HURT_MS = 380, SHAKE_MS = 260, BIG_HIT = 0.2;
let heroHurtT = -1e9, shakeUntil = 0;
function heroHurt(d) {
  const now = performance.now();
  heroHurtT = now;
  sfx(d >= player.maxHp * BIG_HIT ? 'hurtBig' : 'hurt');
  if (d >= player.maxHp * BIG_HIT) { shakeUntil = now + SHAKE_MS; moveAnimUntil = Math.max(moveAnimUntil, shakeUntil); }
  moveAnimUntil = Math.max(moveAnimUntil, now + HERO_HURT_MS);
  if (!fxRaf) fxRaf = requestAnimationFrame(fxLoop);
}
// img/hero.png の列：下・上・左・右・左下・右下・左上・右上
const HERO_COL = { '0,1': 0, '0,-1': 1, '-1,0': 2, '1,0': 3, '-1,1': 4, '1,1': 5, '-1,-1': 6, '1,-1': 7 };
let heroStepT = -1e9, heroStepAlt = false;
function heroStepped() {
  heroStepAlt = !heroStepAlt; heroStepT = performance.now();
  setTimeout(() => { if (performance.now() - heroStepT >= HERO_STEP_MS) draw(); }, HERO_STEP_MS + 10);
}

function resize() {
  const dpr = window.devicePixelRatio || 1, r = cv.getBoundingClientRect();
  cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
  draw();
}

function draw() {
  if (!map) return;
  const cw = cv.width, ch = cv.height;
  ctx.fillStyle = COL.wall; ctx.fillRect(0, 0, cw, ch);
  const ts = Math.floor(cw / VIEW_TILES);
  const now = performance.now();
  const [plx, ply] = animPos(player, now);                              // カメラは主人公の見た目の位置についていく
  let ox = Math.round(cw / 2 - (plx + 0.5) * ts), oy = Math.round(ch / 2 - (ply + 0.5) * ts);
  if (now < shakeUntil) {                                               // 大ダメージの揺れ：だんだん小さく
    const k = (shakeUntil - now) / SHAKE_MS, amp = ts * 0.12 * k;
    ox += Math.round((Math.random() * 2 - 1) * amp); oy += Math.round((Math.random() * 2 - 1) * amp);
  }
  const x0 = Math.max(0, Math.floor(-ox / ts)), x1 = Math.min(W - 1, Math.ceil((cw - ox) / ts));
  const y0 = Math.max(0, Math.floor(-oy / ts)), y1 = Math.min(H - 1, Math.ceil((ch - oy) / ts));
  const g = Math.max(1, Math.round(ts / 24));
  view = { ox, oy, ts };

  const layerOK = ensureMapLayer();                                   // バイオームのタイル（tiles.js）
  ctx.imageSmoothingEnabled = false;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const k = idx(x, y); if (!seen.has(k)) continue;
    const px = ox + x * ts, py = oy + y * ts;
    if (layerOK && map[y][x] !== DOOR) {
      ctx.drawImage(mapLayer.cv, x * TS, y * TS, TS, TS, px, py, ts, ts);
    } else if (map[y][x] === FLOOR) {
      ctx.fillStyle = roomOf[y][x] >= 0 ? COL.floor : COL.cor;
      ctx.fillRect(px + g, py + g, ts - g * 2, ts - g * 2);
    } else if (map[y][x] === DOOR) {                                   // 扉：開いている間は両脇に扉板、ボス部屋に入ると中央へ閉まり、太い横木が入る
      if (layerOK) ctx.drawImage(mapLayer.cv, x * TS, y * TS, TS, TS, px, py, ts, ts);   // 扉の下はその土地の地面（開いている間は透けて見える）
      else { ctx.fillStyle = COL.cor; ctx.fillRect(px, py, ts, ts); }
      ctx.fillStyle = COL.wall; ctx.fillRect(px, py, g * 2, ts); ctx.fillRect(px + ts - g * 2, py, g * 2, ts);   // 柱
      const p = bossLocked ? Math.min(1, (now - doorShutAt) / DOOR_SHUT_MS) : 0, k = 1 - (1 - p) * (1 - p);   // 閉まり具合（はじめ速く、最後ゆっくり）
      const half = ts / 2 - g * 2, w = Math.max(g, Math.round(half * k));
      ctx.fillStyle = COL.staff; ctx.fillRect(px + g * 2, py + g, w, ts - g * 2); ctx.fillRect(px + ts - g * 2 - w, py + g, w, ts - g * 2);
      if (p >= 1) {
        ctx.fillStyle = COL.wall; ctx.fillRect(px + ts / 2 - g / 2, py + g, g, ts - g * 2);
        ctx.fillStyle = COL.hp; ctx.fillRect(px + g, py + ts / 2 - g * 1.5, ts - g * 2, g * 3);
      }
    } else {
      ctx.fillStyle = COL.wall; ctx.fillRect(px, py, ts, ts);
      // 床に面した側だけ縁を明るく
      ctx.fillStyle = COL.edge;
      if (walkable(x, y + 1)) ctx.fillRect(px, py + ts - g * 3, ts, g * 3);
      if (walkable(x, y - 1)) ctx.fillRect(px, py, ts, g);
      if (walkable(x - 1, y)) ctx.fillRect(px, py, g, ts);
      if (walkable(x + 1, y)) ctx.fillRect(px + ts - g, py, g, ts);
    }
    if (x === stairs.x && y === stairs.y) drawStairs(px, py, ts, g);
    if (!vis.has(k)) { ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(px, py, ts, ts); }
  }

  drawRescueMark(ox, oy, ts);                                          // 救助先（rescue.js）
  drawTraps(ox, oy, ts);                                               // 見つけた罠（events.js）
  drawSanctuary(ox, oy, ts);                                           // 聖域の結界（scrolls.js）

  // アイテム（一度見た場所のもの）
  for (const it of items) {
    if (!seen.has(idx(it.x, it.y))) continue;
    const ix = ox + it.x * ts, iy = oy + it.y * ts, lit = vis.has(idx(it.x, it.y));
    ctx.globalAlpha = lit ? 1 : 0.5;
    groundShadow(ix, iy, ts, 0.24);
    if (it.id === 'heart') { const t = performance.now(); flameGlow(ix + ts / 2, iy + ts * 0.55, ts * (0.6 + 0.06 * Math.sin(t / 130)), lit ? 0.3 : 0.12); drawSprite16(flameFrame(t), ix, iy - Math.round(Math.sin(t / 300) * ts / 24), ts); } // 魔女の灯火：ゆらめく
    else if (!drawSprite16(it.id, ix, iy, ts)) {
      const sp = outlinedSprite(`i|${it.icon}|${it.col || ''}|${ts}`, ts, g, () => drawItem(it, 0, 0, ts, g, true));
      ctx.drawImage(sp, ix - sp.pad, iy - sp.pad);
    }
    ctx.globalAlpha = 1;
  }

  drawBigWarn(ox, oy, ts, now);                                        // 魔神の大技の予告（bossmoves.js）
  // 敵（見えているものだけ）
  for (const e of enemies) {
    const [eax, eay] = animPos(e, now);
    if (!vis.has(idx(e.x, e.y))) continue;
    let ex = Math.round(ox + eax * ts), ey = Math.round(oy + eay * ts);
    if (e.lunge) {                                                       // 攻撃：主人公の方へ踏み込んで戻る
      const p = (performance.now() - e.lunge) / (ENEMY_LUNGE_MS * 2.2);
      if (p >= 1) e.lunge = 0;
      else { const k = Math.sin(Math.min(1, p) * Math.PI) * 0.38; ex += Math.round(Math.sign(player.x - e.x) * ts * k); ey += Math.round(Math.sign(player.y - e.y) * ts * k); }
    }
    if (e.dormant) { groundShadow(ex, ey, ts, 0.32); drawSprite16('tree', ex, ey, ts); continue; }   // 木に化けた木の精：ただの木に見える
    const ghostly = e.phase && inWall(e);                                // 壁の中の亡霊は透けて見える
    if (ghostly) ctx.globalAlpha = 0.45; else groundShadow(ex, ey, ts, e.shadow ? 0.5 : 0.32);
    if (e.shadow && drawShadowEnemy(e, ex, ey, ts, now)) { /* 魔神の影（shadow.js） */ }
    else if (!drawSprite16(e.id, ex, ey, ts)) {                               // ドット絵があればそれを、なければ図形の仮絵（縁取りつき）
      const esp = outlinedSprite(`e|${e.id}|${ts}`, ts, g, () => drawEnemy(e, 0, 0, ts, g));
      ctx.drawImage(esp, ex - esp.pad, ey - esp.pad);
    }
    if (!e.hero) drawEnemyGear(e, ex, ey, ts, g);                       // 堕ちた旅人はフードの姿のまま（装備の絵は重ねない）
    drawEnemyStatus(e, ex, ey, ts);                                     // 状態異常（status.js）
    drawSleepMark(e, ex, ey, ts);                                       // 眠っている（events.js）
    if (has('m_tm2') && canZapPlayer(e)) { ctx.strokeStyle = COL.aim; ctx.lineWidth = g * 2; ctx.strokeRect(ex + g, ey + g, ts - g * 2, ts - g * 2); } // 予知
    if (e.boss && !e.small) {                                           // ボス：赤い枠（魔神の影には王冠なし。影の群れは枠なし）
      const bx = ex, by = ey;
      ctx.strokeStyle = COL.hp; ctx.lineWidth = g * 2; ctx.strokeRect(bx + g, by + g, ts - g * 2, ts - g * 2);
    }
    if (e.boss && !e.shadow) {
      const bx = ex, by = ey;
      ctx.fillStyle = COL.acc; ctx.beginPath();
      ctx.moveTo(bx + ts * 0.3, by + ts * 0.14); ctx.lineTo(bx + ts * 0.36, by - ts * 0.04); ctx.lineTo(bx + ts * 0.44, by + ts * 0.08);
      ctx.lineTo(bx + ts * 0.5, by - ts * 0.08); ctx.lineTo(bx + ts * 0.56, by + ts * 0.08); ctx.lineTo(bx + ts * 0.64, by - ts * 0.04); ctx.lineTo(bx + ts * 0.7, by + ts * 0.14);
      ctx.closePath(); ctx.fill();
    }
    if (e.hp < e.maxHp || e.boss) { // 傷ついた敵とボスはHPバー
      const bw = ts * 0.7, bx = ex + (ts - bw) / 2, bby = ey + g * 2;
      ctx.fillStyle = COL.wall; ctx.fillRect(bx, bby, bw, g * 3);
      ctx.fillStyle = COL.hp; ctx.fillRect(bx, bby, bw * e.hp / e.maxHp, g * 3);
    }
    ctx.globalAlpha = 1;
  }

  // 自動移動の目的地
  if (walkTarget) {
    ctx.strokeStyle = COL.accent; ctx.lineWidth = g * 2;
    ctx.strokeRect(ox + walkTarget.x * ts + g * 2, oy + walkTarget.y * ts + g * 2, ts - g * 4, ts - g * 4);
  }

  // 方向指定アイテムの選択中：8方向の効果範囲を薄く、選んでいる方向を明るいオレンジで表示
  if (pendingAim && aimDir) {
    const it = pendingAim.kind === 'item' ? player.inv[pendingAim.i] : null;
    for (const [dx, dy] of DIRS) {
      const sel = dx === aimDir[0] && dy === aimDir[1];
      const tiles = it ? itemRange(it, dx, dy) : techRange(pendingAim.id, dx, dy);
      ctx.fillStyle = COL.aim;
      tiles.forEach(([x, y], n) => {
        ctx.globalAlpha = sel ? 0.55 : 0.14;
        ctx.fillRect(ox + x * ts + g, oy + y * ts + g, ts - g * 2, ts - g * 2);
        if (sel && n === tiles.length - 1 && enemyAt(x, y) && !enemyAt(x, y).dormant) { // 当たる敵を枠で強調
          ctx.globalAlpha = 1; ctx.strokeStyle = COL.aim; ctx.lineWidth = g * 3;
          ctx.strokeRect(ox + x * ts + g * 1.5, oy + y * ts + g * 1.5, ts - g * 3, ts - g * 3);
        }
      });
    }
    ctx.globalAlpha = 1;
  } else if (aimDir) {
  // 攻撃方向の選択中：周囲8マスを表示し、選んだマスを強調
    for (const [dx, dy] of DIRS) {
      const sel = dx === aimDir[0] && dy === aimDir[1];
      const px = ox + (player.x + dx) * ts, py = oy + (player.y + dy) * ts;
      ctx.fillStyle = sel ? 'rgba(233,163,62,0.45)' : 'rgba(233,163,62,0.10)';
      ctx.fillRect(px + g, py + g, ts - g * 2, ts - g * 2);
      if (sel) { ctx.strokeStyle = COL.accent; ctx.lineWidth = g * 2; ctx.strokeRect(px + g, py + g, ts - g * 2, ts - g * 2); }
    }
  }

  // プレイヤー
  const pcx = ox + (plx + 0.5) * ts, pcy = oy + (ply + 0.5) * ts;
  if (heroImg.complete && heroImg.naturalWidth) {                      // 主人公のドット絵（24x24、正面・背面・左・右）
    ctx.imageSmoothingEnabled = false;
    const fr = HERO_COL[player.dir.join(',')] ?? 0;                     // 向きごとの列（8方向）
    const tnow = performance.now();
    const row = dead || tnow - heroHurtT < HERO_HURT_MS ? 3 : tnow - heroStepT < HERO_STEP_MS ? (heroStepAlt ? 1 : 2) : 0; // 痛っ（倒れたときも）＞歩いた直後は足を出したコマ＞直立
    const bob = row ? -Math.round(ts / 24) : 0;                         // 一歩ごとに体ごと1ドット弾む
    if (dead && deathAt) ctx.globalAlpha = Math.max(0.35, 1 - (tnow - deathAt) / DEATH_MS);   // 倒れたら少しずつ薄く
    ctx.drawImage(heroImg, fr * 24, row * 24, 24, 24, Math.round(ox + plx * ts), Math.round(oy + ply * ts) + bob, ts, ts);
    ctx.globalAlpha = 1;
  } else {                                                              // 読み込み前は今までの丸と@
    ctx.fillStyle = COL.accent;
    ctx.beginPath(); ctx.arc(pcx, pcy, ts * 0.34, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = COL.wall; ctx.font = `${Math.round(ts * 0.42)}px DotGothic16, monospace`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('@', pcx, pcy + g);
  }
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';

  drawShadowFades(now, ox, oy, ts);                                    // 魔神の影が霧散する（shadow.js）
  drawPfx(); // ドット絵エフェクト（pfx.js）
  drawSpellFx();                                                       // 手描きの魔法エフェクト（spellfx.js）
  drawHeartAnim(now, ox, oy, ts);                                      // 魔女の灯火に触れたときの演出
  drawDimFilter(cw, ch);                                               // フィールドとエフェクトを少し暗く（options.js）

  // ダメージの数字（上に浮かんで消える）
  // （now は draw の先頭で取得済み）
  ctx.font = `${Math.round(ts * 0.4)}px DotGothic16, monospace`;
  for (const f of fx) {
    const p = Math.min(1, (now - f.t0) / 700);
    ctx.globalAlpha = 1 - p * p;
    ctx.fillStyle = COL.wall; ctx.fillText(f.text, ox + (f.x + 0.5) * ts + g, oy + (f.y + 0.1 - p * 0.4) * ts + g);
    ctx.fillStyle = f.color; ctx.fillText(f.text, ox + (f.x + 0.5) * ts, oy + (f.y + 0.1 - p * 0.4) * ts);
  }
  ctx.globalAlpha = 1;
  drawEventTint(cw, ch);                                               // 特殊フロアの色（events.js）
  if (dead && deathAt) { const k = Math.min(1, (now - deathAt) / DEATH_MS); ctx.fillStyle = `rgba(70,0,10,${(0.5 * k).toFixed(3)})`; ctx.fillRect(0, 0, cw, ch); }   // 倒れたら画面が赤黒く沈む

  drawMinimap(cw);
  keepFlameAlive();                                                    // 床の灯火のゆらめき
  keepShadowAlive();                                                   // 魔神の影のもや（shadow.js）
}

// ===== 魔女の灯火に触れたとき：炎が頭の上へふわりと昇り、ゆらめいてから、青い火の粉になって旅人を包むように消える =====
const HEART_ANIM_MS = 1700;
const FLAME_FRAMES = ['heart', 'heart2', 'heart3', 'heart4'];
const flameFrame = t => FLAME_FRAMES[Math.floor(t / 110) % FLAME_FRAMES.length];   // ゆらめき（4コマ）
let heartAnim = null;
function startHeartAnim(x, y) {
  const now = performance.now();
  heartAnim = { x, y, t0: now + MOVE_MS };                              // 1歩の移動が終わってから
  moveAnimUntil = Math.max(moveAnimUntil, heartAnim.t0 + HEART_ANIM_MS);  // そのあいだ描き続ける
  if (!fxRaf) fxRaf = requestAnimationFrame(fxLoop);
}
function drawSprite16At(name, cx, cy, s) {
  const i = SPRITE16[name];
  ctx.drawImage(sprites16, (i % 16) * 16, Math.floor(i / 16) * 16, 16, 16, Math.round(cx - s / 2), Math.round(cy - s / 2), s, s);
}
function flameGlow(cx, cy, r, a) {
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
  g.addColorStop(0, `rgba(150,210,255,${a})`); g.addColorStop(1, 'rgba(150,210,255,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
}
function drawHeartAnim(now, ox, oy, ts) {
  if (!heartAnim) return;
  const t = now - heartAnim.t0;
  if (t >= HEART_ANIM_MS) { heartAnim = null; return; }
  if (t < 0 || !sprites16.complete || !sprites16.naturalWidth) return;
  ctx.imageSmoothingEnabled = false;
  const px = ox + (heartAnim.x + 0.5) * ts, py = oy + (heartAnim.y + 0.5) * ts, u = ts / 24;
  const RISE = 550, HOLD = 1000;
  if (t < HOLD) {                                                        // 昇って、頭の上でゆらめく
    const rise = 1 - (1 - Math.min(1, t / RISE)) ** 3;
    const sway = Math.sin(t / 160) * 1.5 * u;
    const cx = px + sway, cy = py - ts * (0.1 + rise * 0.95) + Math.sin(t / 230) * u;
    const s = Math.round(16 * u * (1 + 0.35 * rise));
    flameGlow(cx, cy, ts * (0.55 + 0.08 * Math.sin(t / 120)), 0.35 * rise);
    drawSprite16At(flameFrame(t), cx, cy, s);
    return;
  }
  // 火の粉になって、旅人のまわりをらせんに降りながら消える
  const k = (t - HOLD) / (HEART_ANIM_MS - HOLD);
  const top = py - ts * 1.05;
  flameGlow(px, py - ts * 0.2, ts * (0.7 + 0.3 * k), 0.3 * (1 - k));
  for (let n = 0; n < 12; n++) {
    const a = n / 12 * Math.PI * 2 + k * Math.PI * 2.5;
    const rad = ts * (0.15 + 0.45 * Math.sin(Math.min(1, k * 1.4) * Math.PI));
    const x = px + Math.cos(a) * rad, y = top + (py - top + ts * 0.15) * Math.min(1, k * 1.2) + Math.sin(a) * rad * 0.35;
    const sz = Math.max(1, Math.round(u * (n % 3 === 0 ? 3 : 2) * (1 - k * 0.6)));
    ctx.globalAlpha = Math.max(0, 1 - k * k);
    ctx.fillStyle = n % 3 === 0 ? '#ffffff' : n % 2 ? '#86c8ff' : '#3fa0ff';
    ctx.fillRect(Math.round(x - sz / 2), Math.round(y - sz / 2), sz, sz);
  }
  ctx.globalAlpha = 1;
}
// 床の灯火をゆらめかせる：見えている間だけ少しずつ描き直す
let flameT = 0;
function keepFlameAlive() {
  if (flameT || !items.some(it => it.id === 'heart' && vis.has(idx(it.x, it.y)))) return;
  flameT = setTimeout(() => { flameT = 0; if (map && !dead) draw(); }, 110);
}

// ===== 敵とアイテムの16×16ドット絵（img/sprites16.png、tools/sprites16.py で生成） =====
// Kenney「Tiny Dungeon」（CC0）と、同じ描き方で描き足した絵。輪郭は1ドットの黒で、絵に含まれているので縁取りは足さない
// マス（24ドット）の中央・足元寄りに、16ドットのまま置く
const sprites16 = new Image();
sprites16.onload = () => { if (map) draw(); };
sprites16.src = 'img/sprites16.png';
function drawSprite16(name, px, py, ts) {
  const i = SPRITE16[name];
  if (i == null || !sprites16.complete || !sprites16.naturalWidth) return false;
  const u = ts / 24, s = Math.round(16 * u);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(sprites16, (i % 16) * 16, Math.floor(i / 16) * 16, 16, 16, Math.round(px + 4 * u), Math.round(py + 6 * u), s, s);
  return true;
}

// ===== 敵とアイテムの縁取り：タイルの上でも見分けやすいよう、主人公と同じ濃い色で1ドット縁取りし、足元に影 =====
const spriteCache = new Map();
function outlinedSprite(key, ts, g, paint) {
  let c = spriteCache.get(key); if (c) return c;
  const pad = g * 2, size = ts + pad * 2;
  const base = document.createElement('canvas'); base.width = base.height = size;
  const main = ctx; ctx = base.getContext('2d');
  try { ctx.translate(pad, pad); paint(); } finally { ctx = main; }
  const sil = document.createElement('canvas'); sil.width = sil.height = size;
  const s2 = sil.getContext('2d'); s2.drawImage(base, 0, 0);
  s2.globalCompositeOperation = 'source-in'; s2.fillStyle = '#1a1422'; s2.fillRect(0, 0, size, size);
  c = document.createElement('canvas'); c.width = c.height = size; c.pad = pad;
  const c2 = c.getContext('2d');
  for (const [dx, dy] of [[-g, 0], [g, 0], [0, -g], [0, g]]) c2.drawImage(sil, dx, dy);
  c2.drawImage(base, 0, 0);
  if (spriteCache.size > 200) spriteCache.clear();
  spriteCache.set(key, c);
  return c;
}
function groundShadow(px, py, ts, a) {
  ctx.fillStyle = `rgba(10,8,14,${a})`;
  ctx.beginPath(); ctx.ellipse(px + ts / 2, py + ts * 0.86, ts * 0.3, ts * 0.08, 0, 0, Math.PI * 2); ctx.fill();
}

function drawEnemy(e, px, py, ts, g) {
  const cx = px + ts / 2, cy = py + ts / 2;
  const eyes = (y, sp, col) => { ctx.fillStyle = col || COL.wall; ctx.fillRect(cx - sp - g, y, g * 2, g * 3); ctx.fillRect(cx + sp - g, y, g * 2, g * 3); };
  ctx.fillStyle = COL[e.id];
  if (e.id === 'slime') {
    const by = py + ts * 0.85, r = ts * 0.36;
    ctx.beginPath(); ctx.moveTo(cx - r, by); ctx.quadraticCurveTo(cx - r, by - r * 1.7, cx, by - r * 1.7);
    ctx.quadraticCurveTo(cx + r, by - r * 1.7, cx + r, by); ctx.closePath(); ctx.fill();
    eyes(by - r * 0.95, r * 0.38);
  } else if (e.id === 'bat') {
    ctx.beginPath();
    ctx.moveTo(px + ts * 0.08, py + ts * 0.35); ctx.lineTo(cx, py + ts * 0.62); ctx.lineTo(px + ts * 0.92, py + ts * 0.35);
    ctx.lineTo(cx + ts * 0.12, py + ts * 0.48); ctx.lineTo(cx, py + ts * 0.3); ctx.lineTo(cx - ts * 0.12, py + ts * 0.48);
    ctx.closePath(); ctx.fill();
    eyes(py + ts * 0.4, ts * 0.05, COL.hp);
  } else if (e.id === 'goblin') {
    ctx.fillRect(px + ts * 0.26, py + ts * 0.22, ts * 0.48, ts * 0.42);           // 頭
    ctx.beginPath(); ctx.moveTo(px + ts * 0.26, py + ts * 0.3); ctx.lineTo(px + ts * 0.1, py + ts * 0.22); ctx.lineTo(px + ts * 0.26, py + ts * 0.42); ctx.fill(); // 耳
    ctx.beginPath(); ctx.moveTo(px + ts * 0.74, py + ts * 0.3); ctx.lineTo(px + ts * 0.9, py + ts * 0.22); ctx.lineTo(px + ts * 0.74, py + ts * 0.42); ctx.fill();
    ctx.fillRect(px + ts * 0.32, py + ts * 0.64, ts * 0.36, ts * 0.22);           // 体
    eyes(py + ts * 0.36, ts * 0.1);
  } else if (e.id === 'skel') {
    ctx.beginPath(); ctx.arc(cx, py + ts * 0.36, ts * 0.22, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(px + ts * 0.36, py + ts * 0.5, ts * 0.28, ts * 0.14);            // あご
    ctx.fillRect(cx - g, py + ts * 0.64, g * 2, ts * 0.24);                        // 背骨
    ctx.fillRect(px + ts * 0.32, py + ts * 0.7, ts * 0.36, g * 2);                 // 肋骨
    ctx.fillStyle = COL.wall;
    ctx.fillRect(cx - ts * 0.13, py + ts * 0.3, ts * 0.09, ts * 0.09); ctx.fillRect(cx + ts * 0.04, py + ts * 0.3, ts * 0.09, ts * 0.09);
  } else if (e.id === 'golem') {
    ctx.fillRect(px + ts * 0.14, py + ts * 0.3, ts * 0.72, ts * 0.58);            // 胴
    ctx.fillRect(px + ts * 0.3, py + ts * 0.1, ts * 0.4, ts * 0.24);              // 頭
    ctx.fillStyle = COL.wall; ctx.fillRect(px + ts * 0.14, py + ts * 0.56, ts * 0.72, g);  // 石の継ぎ目
    eyes(py + ts * 0.18, ts * 0.08, COL.accent);
  }
}

function drawItem(it, px, py, ts, g, lit) {
  ctx.globalAlpha = lit ? 1 : 0.5;
  ctx.fillStyle = COL[it.col || it.icon];
  const cx = px + ts / 2, cy = py + ts / 2;
  if (it.icon === 'herb') {
    ctx.beginPath(); ctx.ellipse(cx, cy, ts * 0.2, ts * 0.11, -0.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(cx - ts * 0.2, cy + ts * 0.1, ts * 0.2, g * 2);
  } else if (it.icon === 'potion') {
    ctx.beginPath(); ctx.arc(cx, cy + ts * 0.06, ts * 0.17, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(cx - ts * 0.06, cy - ts * 0.24, ts * 0.12, ts * 0.16);
  } else if (it.icon === 'scroll') {
    ctx.fillRect(px + ts * 0.26, py + ts * 0.3, ts * 0.48, ts * 0.4);
    ctx.fillStyle = COL.muted; ctx.fillRect(px + ts * 0.22, py + ts * 0.26, ts * 0.56, g * 2); ctx.fillRect(px + ts * 0.22, py + ts * 0.68, ts * 0.56, g * 2);
  } else if (it.icon === 'weapon') {
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(-0.8);
    ctx.fillRect(-ts * 0.08, -g * 1.5, ts * 0.38, g * 3);                 // 刃
    ctx.fillStyle = COL.staff; ctx.fillRect(-ts * 0.28, -g, ts * 0.18, g * 2); // 柄
    ctx.fillRect(-ts * 0.1, -ts * 0.1, g * 2, ts * 0.2);                  // つば
    ctx.restore();
  } else if (it.icon === 'head') {
    ctx.beginPath(); ctx.arc(cx, cy + ts * 0.06, ts * 0.22, Math.PI, 0); ctx.fill();
    ctx.fillRect(cx - ts * 0.26, cy + ts * 0.04, ts * 0.52, ts * 0.08);
  } else if (it.icon === 'body') {
    ctx.fillRect(cx - ts * 0.24, cy - ts * 0.22, ts * 0.48, ts * 0.14);   // 肩
    ctx.fillRect(cx - ts * 0.17, cy - ts * 0.1, ts * 0.34, ts * 0.32);    // 胴
  } else if (it.icon === 'legs') {
    ctx.fillRect(cx - ts * 0.18, cy - ts * 0.22, ts * 0.36, ts * 0.1);
    ctx.fillRect(cx - ts * 0.18, cy - ts * 0.12, ts * 0.14, ts * 0.36); ctx.fillRect(cx + ts * 0.04, cy - ts * 0.12, ts * 0.14, ts * 0.36);
  } else if (it.icon === 'feet') {
    ctx.fillRect(cx - ts * 0.2, cy - ts * 0.18, ts * 0.12, ts * 0.3); ctx.fillRect(cx - ts * 0.2, cy + ts * 0.06, ts * 0.22, ts * 0.1);
    ctx.fillRect(cx + ts * 0.04, cy - ts * 0.18, ts * 0.12, ts * 0.3); ctx.fillRect(cx + ts * 0.04, cy + ts * 0.06, ts * 0.22, ts * 0.1);
  } else if (it.icon === 'acc') {
    ctx.strokeStyle = COL.acc; ctx.lineWidth = g * 2;
    ctx.beginPath(); ctx.arc(cx, cy + ts * 0.04, ts * 0.17, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = COL.heal; ctx.beginPath(); ctx.arc(cx, cy - ts * 0.13, ts * 0.07, 0, Math.PI * 2); ctx.fill();
  } else if (it.icon === 'shield') {
    ctx.beginPath(); ctx.moveTo(cx - ts * 0.2, cy - ts * 0.22); ctx.lineTo(cx + ts * 0.2, cy - ts * 0.22);
    ctx.lineTo(cx + ts * 0.2, cy + ts * 0.02); ctx.lineTo(cx, cy + ts * 0.24); ctx.lineTo(cx - ts * 0.2, cy + ts * 0.02); ctx.closePath(); ctx.fill();
    ctx.fillStyle = COL.wall; ctx.fillRect(cx - g, cy - ts * 0.16, g * 2, ts * 0.3);
  } else if (it.icon === 'gold') {
    ctx.fillStyle = COL.acc;
    for (const [ox2, oy2] of [[-0.1, 0.08], [0.1, 0.08], [0, -0.06]]) { ctx.beginPath(); ctx.ellipse(cx + ts * ox2, cy + ts * oy2, ts * 0.13, ts * 0.08, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = COL.wall; ctx.fillRect(cx - g, cy - ts * 0.08, g * 2, g * 2);
  } else if (it.icon === 'book') {
    ctx.fillRect(cx - ts * 0.2, cy - ts * 0.22, ts * 0.4, ts * 0.44);
    ctx.fillStyle = COL.wall; ctx.fillRect(cx - ts * 0.13, cy - ts * 0.22, g * 1.5, ts * 0.44);
    ctx.fillStyle = COL.acc; ctx.fillRect(cx - ts * 0.04, cy - ts * 0.06, ts * 0.16, g * 2);
  } else if (it.icon === 'staff') {
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(-0.8);
    ctx.fillRect(-ts * 0.3, -g, ts * 0.52, g * 2.5);
    ctx.fillStyle = COL.accent; ctx.beginPath(); ctx.arc(ts * 0.26, 0, ts * 0.08, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

// 装備している敵の印：武器＝右上の刃、防具＝左上の青い四角、アクセサリー＝右下の金の点
function drawEnemyGear(e, px, py, ts, g) {
  if (e.eq.weapon) {
    ctx.save(); ctx.translate(px + ts * 0.82, py + ts * 0.2); ctx.rotate(-0.8);
    ctx.fillStyle = COL.weapon; ctx.fillRect(-ts * 0.12, -g, ts * 0.24, g * 2); ctx.restore();
  }
  if (ARMOR_SLOTS.some(k => e.eq[k])) { ctx.fillStyle = COL.shield; ctx.fillRect(px + ts * 0.08, py + ts * 0.1, ts * 0.13, ts * 0.13); }
  if (e.bag.length) { ctx.fillStyle = COL.herb; ctx.beginPath(); ctx.arc(px + ts * 0.16, py + ts * 0.84, ts * 0.07, 0, Math.PI * 2); ctx.fill(); }
  if (ACC_SLOTS.some(k => e.eq[k])) { ctx.fillStyle = COL.acc; ctx.beginPath(); ctx.arc(px + ts * 0.84, py + ts * 0.84, ts * 0.07, 0, Math.PI * 2); ctx.fill(); }
}

function drawStairs(px, py, ts, g) {
  ctx.fillStyle = COL.wall; ctx.fillRect(px + ts * 0.18, py + ts * 0.18, ts * 0.64, ts * 0.64);
  ctx.fillStyle = COL.muted;
  for (let i = 0; i < 3; i++) {
    const w = ts * (0.56 - i * 0.14);
    ctx.fillRect(px + ts * 0.22, py + ts * (0.26 + i * 0.18), w, g * 2);
  }
}

// 階段の上では、足踏みボタンが「降りる」になる（画面の「階段を降りる」ボタンも出す）
const WAIT_HTML = '<span class="wait-dot"></span><small>足踏み</small>', STAIRS_HTML = '<span class="stair-ic"></span><small>降りる</small>';
function setStairsUI(on) {
  document.getElementById('descend').hidden = !on;
  const w = document.querySelector('#pad .wait');
  if (!w || w.classList.contains('stairs') === on) return;
  w.classList.toggle('stairs', on);
  w.setAttribute('aria-label', on ? '階段を降りる' : '足踏み');
  w.innerHTML = on ? STAIRS_HTML : WAIT_HTML;
}
function drawMinimap(cw) {
  const s = Math.max(2, Math.floor(cw / 160)), mw = W * s, mx = cw - mw - s * 3, my = s * 3;
  for (const k of seen) {
    const x = k % W, y = (k / W) | 0;
    const m = map[y][x];
    if (m === WALL || m === DOOR) continue;
    ctx.fillStyle = m === WATER ? 'rgba(90,150,220,0.6)' : m === LAVA ? 'rgba(240,110,40,0.7)' : m === ICE ? 'rgba(200,235,250,0.6)' : 'rgba(160,170,190,0.35)';
    ctx.fillRect(mx + x * s, my + y * s, s, s);
  }
  if (seen.has(idx(stairs.x, stairs.y)) || has('c_ex5b')) { ctx.fillStyle = COL.fg; ctx.fillRect(mx + stairs.x * s - s / 2, my + stairs.y * s - s / 2, s * 2, s * 2); } // 近道
  for (const it of items) if (seen.has(idx(it.x, it.y)) || has('c_ex1')) { ctx.fillStyle = COL.heal; ctx.fillRect(mx + it.x * s, my + it.y * s, s, s); } // 地図読み
  const sense = 3 * R('c_ex4');                                                   // 気配察知
  for (const e of enemies) if (!e.dormant) if (seenBy(e) || (sense && cheb(e.x, e.y, player.x, player.y) <= sense)) { ctx.fillStyle = COL.hp; ctx.fillRect(mx + e.x * s, my + e.y * s, s, s); }   // 敵はどれも同じ赤い点
  drawTrapsMini(mx, my, s);
  drawRescueMini(mx, my, s);
  ctx.fillStyle = COL.accent; ctx.fillRect(mx + player.x * s - s / 2, my + player.y * s - s / 2, s * 2, s * 2);
}

// 攻撃ボタンの向き：ドット絵の矢印（まっすぐ・斜めの2枚）を90度ずつ回して8方向を出す（回転してもドットが崩れない）
function pixelArrowSvg(rows, color = '#ffd36b') {
  const on = new Set(); rows.forEach((r, y) => [...r].forEach((c, x) => { if (c === '#') on.add(x + ',' + y); }));
  let ol = '', fill = '';
  const n = rows.length;
  for (let y = -1; y <= n; y++) for (let x = -1; x <= n; x++) {
    if (on.has(x + ',' + y)) { fill += `<rect x="${x + 1}" y="${y + 1}" width="1" height="1"/>`; continue; }
    if ([[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]].some(([a, b]) => on.has((x + a) + ',' + (y + b)))) ol += `<rect x="${x + 1}" y="${y + 1}" width="1" height="1"/>`;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n + 2} ${n + 2}" shape-rendering="crispEdges"><g fill="#1a1422">${ol}</g><g fill="${color}">${fill}</g><rect x="${0}" y="0" width="0" height="0"/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}
const ARROW_STRAIGHT = pixelArrowSvg(['....#..', '....##.', '#######', '#######', '....##.', '....#..', '.......']);   // 右向き
const ARROW_DIAG = pixelArrowSvg(['##.....', '###....', '.###...', '..###.#', '...####', '....###', '..#####']);       // 右下向き
// まっすぐ：右を基準に、斜め：右下を基準に回す
const arrowRot = (dx, dy) => (dx && dy) ? (dx > 0 ? (dy > 0 ? 0 : 270) : (dy > 0 ? 90 : 180)) : (dx > 0 ? 0 : dx < 0 ? 180 : dy > 0 ? 90 : 270);
function setArrow(el, dx, dy, straight, diag) {
  el.style.backgroundImage = (dx && dy) ? diag : straight;
  el.style.transform = `rotate(${arrowRot(dx, dy)}deg)`;
}
function setAtkArrow([dx, dy]) {
  const i = document.querySelector('#atkDir i'); if (i) setArrow(i, dx, dy, ARROW_STRAIGHT, ARROW_DIAG);
}
// 十字キー：8方向とも同じ形のボタンに、攻撃ボタンと同じドット絵の矢印（明るい白）。真ん中は足踏み
{
  const S = pixelArrowSvg(['....#..', '....##.', '#######', '#######', '....##.', '....#..', '.......'], '#e7e2d4');
  const D = pixelArrowSvg(['##.....', '###....', '.###...', '..###.#', '...####', '....###', '..#####'], '#e7e2d4');
  document.querySelectorAll('#pad button').forEach(b => {
    const [dx, dy] = b.dataset.d.split(',').map(Number);
    if (!dx && !dy) { b.innerHTML = b.classList.contains('stairs') ? STAIRS_HTML : WAIT_HTML; return; }
    b.innerHTML = `<i class="parw${dx && dy ? ' diag' : ''}"></i>`; setArrow(b.firstChild, dx, dy, S, D);
  });
}
const ARROWS = { '1,0': '→', '1,1': '↘', '0,1': '↓', '-1,1': '↙', '-1,0': '←', '-1,-1': '↖', '0,-1': '↑', '1,-1': '↗' };
function updateBar() {
  syncVital();                                                                     // 活力の最大HP（gearfx.js）
  document.getElementById('st').textContent = `${player.st}/${player.maxSt}`;
  document.getElementById('stbar').style.width = `${player.st / player.maxSt * 100}%`;
  document.getElementById('mp').textContent = `${player.mp}/${player.maxMp}`;
  document.getElementById('mpbar').style.width = `${player.mp / player.maxMp * 100}%`;
  renderEqBar();
  if (typeof renderTechBar === 'function') renderTechBar(); // 技ボタン（input.js）
  setAtkArrow(aimDir || player.dir);
  document.getElementById('floor').textContent = `B${floor}F`;
  document.getElementById('best').textContent = `B${best}F`;
  document.getElementById('lv').textContent = player.lv;
  document.getElementById('gold').textContent = player.gold;
  const spb = document.getElementById('spBtn'); spb.hidden = !player.sp; spb.textContent = `SP ${player.sp}`;
  const skb = document.getElementById('skillBtn'); skb.classList.toggle('has-sp', player.sp > 0); document.getElementById('skillLabel').textContent = player.sp > 0 ? `スキル${player.sp}` : 'スキル';
  document.getElementById('seedTxt').textContent = seed;
  const rt = document.getElementById('rescueTag'), going = !!(rescueGoal && !rescueGoal.done);  // 救助中（rescue.js）
  rt.hidden = !rescueGoal; rt.textContent = going ? `✚ 救助 → B${rescueGoal.floor}F` : rescueGoal ? '✚ 救助済み' : '';
  rt.classList.toggle('done', !going);
  document.querySelector('.app').classList.toggle('rescuing', going);
  renderPlayerStatus();                                                  // 状態異常（status.js）
  renderEventTag();                                                      // 特殊フロアの表示（events.js）
  document.getElementById('turn').textContent = turn;
  document.getElementById('ecount').textContent = enemies.length;
  document.getElementById('hp').textContent = `${player.hp}/${player.maxHp}`;
  const bar = document.getElementById('hpbar');
  bar.style.width = `${(player.hp / player.maxHp) * 100}%`;
  bar.classList.toggle('low', player.hp <= player.maxHp / 3);
}
document.getElementById('ecountStat').hidden = !DEBUG;
document.getElementById('turnStat').hidden = !DEBUG;
document.getElementById('seedStat').hidden = !DEBUG;
const _draw = draw; draw = function () { _draw(); updateBar(); };
// 操作パネルのアイコン（img/sprites16.png の絵を CSS の背景で出す）
document.querySelectorAll('.ic16[data-ic]').forEach(el => { const n = SPRITE16[el.dataset.ic] ?? 0; el.style.setProperty('--ix', -(n % 16)); el.style.setProperty('--iy', -Math.floor(n / 16)); });
