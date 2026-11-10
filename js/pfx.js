// Endless Rogue Dungeon — ドット絵エフェクト（pixelfx を利用、js/vendor/pixelfx.js）
// 各ファイルは index.html の順に読み込まれ、トップレベルの宣言を共有する（ビルド不要）
//
// エフェクトは「1マス = 24ドット」の低解像度バッファに描き、ドットのまま拡大してマップの上に重ねる。
// 位置はマス座標で持つので、カメラが動いてもマスに付いてくる。
// ターンの進行は止めない（演出は0.5〜0.9秒で、その間も操作できる）。

const PFX_TILE = 24;                       // 1マスあたりのエフェクトのドット数
const PFX_ON = typeof PixelFX !== 'undefined';
let pfxList = [], pfxLast = 0, pfxBuf = null;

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

function spawnPfx(mod, tx, ty, opts = {}, anchor = [0, 0]) {
  if (!PFX_ON) return;
  const flip = !!opts.flip, angle = opts.angle || 0;
  const a = pfxAnchor(tx, ty, anchor[0], anchor[1], flip, angle);
  const inst = PixelFX.createFx(mod, { ...opts, seed: (Math.random() * 1e6) | 0 });
  if (!pfxList.length) pfxLast = performance.now();
  pfxList.push({ inst, ...a });
  if (!fxRaf) fxRaf = requestAnimationFrame(fxLoop);
}

// ===== 攻撃の演出 =====
// 振り：攻撃したマスに斬撃（敵がいなくても出す＝空振り）
function fxSwing(dx, dy) {
  if (!PFX_ON) return;
  const o = pfxDirOpts(dx, dy);
  // 斬撃の弧の中心（見た目の中心はエフェクト内の 18, -32 付近）を攻撃先のマスに合わせる
  spawnPfx(PixelFX.FX.swordSlash, player.x + dx + 0.5, player.y + dy + 0.5, { ...o, radius: 20, light: 0.8 }, [18, -32]);
}
// 命中：敵のマスに火花。会心は大きな星
function fxHit(e, dx, dy, crit) {
  if (!PFX_ON) return;
  const aim = Math.atan2(dy, dx);
  if (crit) spawnPfx(PixelFX.FX.critHit, e.x + 0.5, e.y + 0.5, { light: 0.9 }, [0, -27]);
  else spawnPfx(PixelFX.FX.hitSpark, e.x + 0.5, e.y + 0.5, { aim, height: 6, light: 0.8 }, [0, -6]);
}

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
    p.inst.update(dt);
    const o = p.inst.options;
    o.x = (view.ox + p.tx * view.ts) / sc + p.ax;
    o.y = (view.oy + p.ty * view.ts) / sc + p.ay;
    p.inst.draw(frame);
  }
  pfxList = pfxList.filter(p => !p.inst.done());
  PixelFX.composite(frame, img.data, null);
  pfxBuf.cx.putImageData(img, 0, 0);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(pfxBuf.c, 0, 0, w * sc, h * sc);
  ctx.restore();
}
