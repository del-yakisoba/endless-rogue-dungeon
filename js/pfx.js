// Endless Rogue Dungeon — ドット絵エフェクト（pixelfx を利用、js/vendor/pixelfx.js）
// 各ファイルは index.html の順に読み込まれ、トップレベルの宣言を共有する（ビルド不要）
//
// エフェクトは「1マス = 24ドット」の低解像度バッファに描き、ドットのまま拡大してマップの上に重ねる。
// 位置はマス座標で持つので、カメラが動いてもマスに付いてくる。
// ターンの進行は止めない（演出は0.5〜1.5秒ほどで、その間も操作できる）。

const PFX_TILE = 24;                       // 1マスあたりのエフェクトのドット数
const PFX_ON = typeof PixelFX !== 'undefined';
let pfxList = [], pfxLast = 0, pfxBuf = null;
let playerFxUntil = 0;   // 主人公の攻撃の演出が落ち着く時刻。敵の攻撃はこれを待ってから始める（enemy.js）

// 攻撃方向ごとの配置：斬撃は向きに合わせて回転。左向きは反転して振りの向きをそろえる
function pfxDirOpts(dx, dy) {
  const flip = dx < 0;
  return { flip, angle: flip ? Math.atan2(-dy, -dx) : Math.atan2(dy, dx) };
}

// マス (tx, ty) を中心に、エフェクト内の点 (lx, ly) が来るよう原点をずらす
function pfxAnchor(tx, ty, lx, ly, flip, angle) {
  const f = flip ? -1 : 1, c = Math.cos(angle), s = Math.sin(angle);
  return { ax: -(lx * f * c - ly * s), ay: -(lx * f * s + ly * c), tx, ty };
}

// extra：{ delay：開始を遅らせるms、life：このmsで止める（ループするものに）、speed：再生の速さ（2なら半分の時間）、
//          move：{ x, y, ms, then }＝msかけてマス(x, y)まで動き、着いたら止めて then() を呼ぶ }
function spawnPfx(mod, tx, ty, opts = {}, anchor = [0, 0], extra = {}) {
  if (!PFX_ON) return;
  const flip = !!opts.flip, angle = opts.angle || 0;
  const a = pfxAnchor(tx, ty, anchor[0], anchor[1], flip, angle);
  const inst = PixelFX.createFx(mod, { ...opts, seed: (Math.random() * 1e6) | 0 });
  if (!pfxList.length) pfxLast = performance.now();
  pfxList.push({ inst, ...a, wait: (extra.delay || 0) / 1000, age: 0, life: extra.life ? extra.life / 1000 : 0, speed: extra.speed || 1,
                 move: extra.move ? { fx: tx, fy: ty, ...extra.move } : null, tag: extra.tag || null });
  if (!fxRaf) fxRaf = requestAnimationFrame(fxLoop);
}

// ===== 攻撃の演出 =====
// 振り：攻撃したマスに斬撃（敵がいなくても出す＝空振り）
function fxSwing(dx, dy) {
  sfx('swing');
  if (!PFX_ON) return;
  const o = pfxDirOpts(dx, dy);
  // 斬撃の弧の中心（見た目の中心はエフェクト内の 18, -32 付近）を攻撃先のマスに合わせる
  spawnPfx(PixelFX.FX.swordSlash, player.x + dx + 0.5, player.y + dy + 0.5, { ...o, radius: 20, light: 0.8 }, [18, -32], { speed: 1.9 }); // 0.75秒→約0.4秒
  playerFxUntil = performance.now() + 160;
}
// 命中：敵のマスに火花。会心は大きな星
function fxHit(e, dx, dy, crit) {
  sfx(crit ? 'crit' : 'hit');
  if (!PFX_ON) return;
  const aim = Math.atan2(dy, dx);
  if (crit) spawnPfx(PixelFX.FX.critHit, e.x + 0.5, e.y + 0.5, { light: 0.9 }, [0, -27], { speed: 1.6 });
  else spawnPfx(PixelFX.FX.hitSpark, e.x + 0.5, e.y + 0.5, { aim, height: 6, light: 0.8 }, [0, -6], { speed: 1.4 });
}

// ===== 技の演出（techs.js の useTech から呼ぶ） =====
// tiles：効果範囲のマス、targets：当たった敵
const PAL_WIND = ['#0b2a1a', '#145a35', '#1f8a4c', '#4fc36e', '#9ee7a8', '#d8ffe0', '#ffffff'];
const PAL_ARCANE = ['#1a0b2a', '#3b1466', '#6b2cc0', '#9a5cec', '#c9a0ff', '#f0e2ff', '#ffffff'];
const TECH_SFX = { trip: 'smash', helm: 'smash', flurry: 'thrust', slam: 'rush', knife: 'blade', leap: 'swing', desperate: 'crit', reckless: 'crit' };
const PAL_STEEL = ['#0a0c12', '#1e2430', '#3a4458', '#6a7890', '#a0b0c8', '#d8e2f0', '#ffffff'];
function fxTech(id, dir, tiles, targets) {
  sfx(TECH_SFX[id] || id);
  if (!PFX_ON) return;
  playerFxUntil = performance.now() + 350;                          // 技の演出は長めなので、敵の攻撃はもう少し待つ
  const [dx, dy] = dir, o = pfxDirOpts(dx, dy), F = PixelFX.FX;
  const hit = (e, delay = 0, mod = F.hitSpark, opts = { aim: Math.atan2(dy, dx), height: 6, light: 0.8 }, anchor = [0, -6]) =>
    spawnPfx(mod, e.x + 0.5, e.y + 0.5, opts, anchor, { delay });
  if (id === 'smash') {                                             // 強打：大きな斬撃と重い衝撃
    spawnPfx(F.swordSlash, player.x + dx + 0.5, player.y + dy + 0.5, { ...o, radius: 24, light: 1 }, [18, -32]);
    targets.forEach(e => hit(e, 60, F.bluntHit, { light: 0.9 }, [0, -24]));
  } else if (id === 'rush' || id === 'thrust') {                    // 突進・二段突き：前へ伸びる突き
    spawnPfx(F.thrust, player.x + 0.5, player.y + 0.5, { ...o, reach: id === 'thrust' ? 46 : 26, light: 0.9 }, [0, -21]);
    targets.forEach((e, k) => hit(e, 50 + k * 60, id === 'rush' ? F.bluntHit : F.hitSpark,
      id === 'rush' ? { light: 0.9 } : { aim: Math.atan2(dy, dx), height: 6, light: 0.8 }, id === 'rush' ? [0, -24] : [0, -6]));
  } else if (id === 'spin') {                                       // 回転斬り：自分を囲む輪
    spawnPfx(F.spinSlash, player.x + 0.5, player.y + 0.5, { radius: 30, light: 0.9 }, [0, -18]);
    targets.forEach((e, k) => hit(e, 80 + k * 30));
  } else if (id === 'wave') {                                       // 衝撃波：魔力の輪が広がる
    spawnPfx(F.manaBurst, player.x + 0.5, player.y + 0.5, { light: 0.8 }, [0, -33]);
    targets.forEach((e, k) => hit(e, 250 + k * 30, F.hitSpark, { height: 6, light: 0.8, palette: PAL_ARCANE }));
  } else if (id === 'bolt') {                                       // 魔力弾：光の円盤が飛んでいく
    // 止まる場所：当たった敵のマス。敵がいなければ、壁の手前のふち（隣が壁なら主人公のマスのふち）
    const t = targets[0];
    const [lx, ly] = tiles.length ? tiles[tiles.length - 1] : [player.x, player.y];
    const ex = t ? t.x + 0.5 : lx + 0.5 + dx * 0.45, ey = t ? t.y + 0.5 : ly + 0.5 + dy * 0.45;
    const dist = Math.max(0.5, Math.max(Math.abs(ex - player.x - 0.5), Math.abs(ey - player.y - 0.5)));
    spawnPfx(F.energyDisc, player.x + 0.5, player.y + 0.5, { ...o, light: 0.9, palette: PAL_ARCANE }, [0, 0],
      { move: { x: ex, y: ey, ms: 70 * dist, then: () => {
        if (t) spawnPfx(F.critHit, ex, ey, { light: 0.8, palette: PAL_ARCANE }, [0, -27], { speed: 1.4 });
        else spawnPfx(F.hitSpark, ex, ey, { aim: Math.atan2(-dy, -dx), height: 4, light: 0.7, palette: PAL_ARCANE }, [0, -4]);   // 壁で弾ける
      } } });
  } else if (id === 'trip' || id === 'helm' || id === 'desperate' || id === 'reckless') {   // 正面に重い一撃
    spawnPfx(F.swordSlash, player.x + dx + 0.5, player.y + dy + 0.5, { ...o, radius: id === 'trip' ? 16 : 24, light: 1 }, [18, -32]);
    targets.forEach(e => hit(e, 60, id === 'trip' ? F.bluntHit : F.critHit, (id === 'reckless' ? { light: 0.9, palette: PAL_FIRE } : { light: 0.9 }), [0, id === 'trip' ? -24 : -27]));
  } else if (id === 'flurry') {                                     // 乱れ突き：3回突く
    for (let k = 0; k < 3; k++) spawnPfx(F.thrust, player.x + 0.5, player.y + 0.5, { ...o, reach: 26, light: 0.9 }, [0, -21], { delay: k * 90 });
    targets.forEach(e => { for (let k = 0; k < 3; k++) hit(e, 60 + k * 90); });
  } else if (id === 'slam') {                                       // ぶちかまし：体当たり
    spawnPfx(F.thrust, player.x + 0.5, player.y + 0.5, { ...o, reach: 20, light: 0.9 }, [0, -21]);
    targets.forEach(e => hit(e, 60, F.bluntHit, { light: 0.9 }, [0, -24]));
  } else if (id === 'knife') {                                      // 投げナイフ：刃が飛んでいく
    const t = targets[0], [lx, ly] = tiles.length ? tiles[tiles.length - 1] : [player.x, player.y];
    const ex = t ? t.x + 0.5 : lx + 0.5 + dx * 0.45, ey = t ? t.y + 0.5 : ly + 0.5 + dy * 0.45;
    const dist = Math.max(0.5, Math.max(Math.abs(ex - player.x - 0.5), Math.abs(ey - player.y - 0.5)));
    spawnPfx(F.energyDisc, player.x + 0.5, player.y + 0.5, { ...o, light: 0.8, palette: PAL_STEEL }, [0, 0],
      { move: { x: ex, y: ey, ms: 55 * dist, then: () => spawnPfx(F.hitSpark, ex, ey, { aim: Math.atan2(dy, dx), height: 6, light: 0.8 }, [0, -6]) } });
  } else if (id === 'leap') {                                       // 飛び退き斬り
    spawnPfx(F.swordSlash, player.x + dx + 0.5, player.y + dy + 0.5, { ...o, radius: 20, light: 0.9 }, [18, -32], { speed: 1.6 });
    targets.forEach(e => hit(e, 50));
  } else if (id === 'blade') {                                      // 斬撃：刃が一直線に走る
    tiles.forEach(([x, y], k) => spawnPfx(F.doubleSlash, x + 0.5, y + 0.5, { ...o, light: 0.8, palette: PAL_WIND }, [30, -24], { delay: k * 70 }));
  }
}

// ===== 回復・成長・杖・状態の演出 =====
const PAL_HEAL = ['#021a08', '#06401a', '#0d6a2c', '#1d9a40', '#3fd060', '#8aeea0', '#d2ffdc', '#ffffff'];   // 回復の緑
const PAL_MANA = ['#020c1a', '#06244a', '#0d4180', '#1d6cc0', '#3fa0ff', '#86c8ff', '#d2ecff', '#ffffff'];
function fxHeal(kind) {
  sfx(kind === 'stmp' ? 'mana' : 'heal');
  if (!PFX_ON) return;
  const F = PixelFX.FX, x = player.x + 0.5, y = player.y + 0.5;
  const HEART_MS = 450;                                           // ハートは短めに出してすぐ消す（素材はくり返し再生なので時間で止める）
  if (kind === 'big') { spawnPfx(F.healAoe, x, y, { reach: 56, light: 0.8 }, [0, -3]); spawnPfx(F.heartPickup, x, y, {}, [0, -19], { delay: 250, life: HEART_MS }); }
  else if (kind === 'flame') { spawnPfx(F.healAoe, x, y, { reach: 56, light: 0.8, palette: PAL_HEAL }, [0, -3], { delay: 1100 }); }   // 魔女の灯火：火の粉が降りてきたころに、緑の回復の十字
  else if (kind === 'stmp') spawnPfx(F.collectBurst, x, y, { palette: PAL_MANA, light: 0.9 }, [0, -32]);
  else spawnPfx(F.heartPickup, x, y, {}, [0, -19], { life: HEART_MS });
}
// 被ダメージ：殴ってきた敵の方向から主人公へ火花
function fxHurt(e) {
  if (!PFX_ON) return;
  const aim = Math.atan2(player.y - e.y, player.x - e.x);
  spawnPfx(PixelFX.FX.hitSpark, player.x + 0.5, player.y + 0.5, { aim, height: 6, light: 0.8 }, [0, -6]);
}
// 頭上に星。続けて何レベルも上がったときは1つだけ（重なると重くなり、ボタンが効きにくくなる）
function fxLevelUp() {
  if (pfxList.some(p => p.tag === 'lvup')) return;
  sfx('levelup'); if (PFX_ON) spawnPfx(PixelFX.FX.powerStar, player.x + 0.5, player.y - 0.3, { light: 0.9 }, [0, -25], { life: 1200, tag: 'lvup' });
}
// メニューなどを開いたら、演出は打ち切る（裏で描き続けて操作が重くならないように）
function clearPfx() { pfxList = []; }
function fxZap(e) { sfx('zap'); if (PFX_ON) spawnPfx(PixelFX.FX.zapHit, e.x + 0.5, e.y + 0.5, { light: 0.9, angle: Math.PI / 2 }, [0, 0]); }   // 雷が落ちたマス（素材は左から走る電撃なので、90°回して上から落とす）
function fxWeak(e) { if (PFX_ON) spawnPfx(PixelFX.FX.hexSigil, e.x + 0.5, e.y + 0.5, { light: 0.8 }, [0, -47], { life: 900 }); }   // 弱体
function fxDoom(e) { if (PFX_ON) spawnPfx(PixelFX.FX.necroSkulls, e.x + 0.5, e.y + 0.5, { light: 0.9 }, [0, -44], { life: 900 }); } // 死の宣告
function fxBurn(e) { sfx('burn'); if (PFX_ON) spawnPfx(PixelFX.FX.hitSpark, e.x + 0.5, e.y + 0.5, { aim: -Math.PI / 2, height: 4, light: 0.7 }, [0, -4]); } // 溶岩の火傷

// ===== 描画（render.js の draw から呼ぶ） =====
function drawPfx() {
  if (!pfxList.length || !view) return;
  const now = performance.now(), dt = Math.min(0.05, Math.max(0, (now - pfxLast) / 1000));
  pfxLast = now;
  const sc = view.ts / PFX_TILE;                                    // 1ドットの大きさ（画面ピクセル）
  const w = Math.ceil(cv.width / sc), h = Math.ceil(cv.height / sc);
  if (!pfxBuf || pfxBuf.w !== w || pfxBuf.h !== h) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    pfxBuf = { w, h, frame: PixelFX.createFrame(w, h), img: new ImageData(w, h), c, cx: c.getContext('2d') };
  }
  const { frame, img } = pfxBuf;
  PixelFX.clearFrame(frame);
  for (const p of pfxList) {
    if (p.wait > 0) { p.wait -= dt; continue; }                    // 遅らせて出す
    p.inst.update(dt * p.speed); p.age += dt;
    if (p.life && p.age >= p.life) p.inst.stop();
    if (p.move) {                                                   // 飛んでいく弾
      const k = Math.min(1, p.age / (p.move.ms / 1000));
      p.tx = p.move.fx + (p.move.x - p.move.fx) * k; p.ty = p.move.fy + (p.move.y - p.move.fy) * k;
      if (k >= 1) { p.inst.stop(); const then = p.move.then; p.move = null; p.dead = true; if (then) then(); }
    }
    const o = p.inst.options;
    o.x = (view.ox + p.tx * view.ts) / sc + p.ax;
    o.y = (view.oy + p.ty * view.ts) / sc + p.ay;
    p.inst.draw(frame);
  }
  pfxList = pfxList.filter(p => !p.dead && (p.wait > 0 || !p.inst.done()));
  PixelFX.composite(frame, img.data, null);
  pfxBuf.cx.putImageData(img, 0, 0);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(pfxBuf.c, 0, 0, w * sc, h * sc);
  ctx.restore();
}
