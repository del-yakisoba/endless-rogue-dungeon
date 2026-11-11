// Endless Rogue Dungeon — 効果音（ブラウザの音声機能でその場で作る。音のファイルは使わない）
// 各ファイルは index.html の順に読み込まれ、トップレベルの宣言を共有する（ビルド不要）
//
// ファミコン風：矩形波・三角波・のこぎり波と雑音を、音の高さと大きさを時間で変えながら鳴らす。
// iPhone は画面に触れるまで音を出せないので、最初のタップで音声を有効にする。
// 音量はメニューの「効果音」で切り替え、端末に保存する。

let audioCtx = null, sfxMaster = null, noiseBuf = null;
const SFX_LEVELS = [{ name: 'なし', v: 0 }, { name: '小', v: 0.35 }, { name: '中', v: 0.7 }, { name: '大', v: 1 }];
const SFX_KEY = 'erd.sfx';
let sfxLevel = 2;
try { const v = parseInt(localStorage.getItem(SFX_KEY), 10); if (v >= 0 && v < SFX_LEVELS.length) sfxLevel = v; } catch (_) {}

function audioInit() {
  if (audioCtx) { if (audioCtx.state === 'suspended') audioCtx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  audioCtx = new AC();
  sfxMaster = audioCtx.createGain(); sfxMaster.gain.value = SFX_LEVELS[sfxLevel].v * 0.5; sfxMaster.connect(audioCtx.destination);
  noiseBuf = audioCtx.createBuffer(1, audioCtx.sampleRate, audioCtx.sampleRate);
  const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}
['pointerdown', 'keydown', 'touchstart'].forEach(t => window.addEventListener(t, audioInit, { passive: true }));

// 音1つ：type＝square/triangle/sawtooth/noise、f0→f1 に高さが変わる、dur 秒、vol、at＝何秒後に鳴らすか
function tone({ type = 'square', f0 = 440, f1 = f0, dur = 0.1, vol = 0.3, at = 0, q = 1 }) {
  const t = audioCtx.currentTime + at, g = audioCtx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  let src;
  if (type === 'noise') {
    src = audioCtx.createBufferSource(); src.buffer = noiseBuf;
    const bp = audioCtx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = q;
    bp.frequency.setValueAtTime(f0, t); bp.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
    src.connect(bp); bp.connect(g);
  } else {
    src = audioCtx.createOscillator(); src.type = type;
    src.frequency.setValueAtTime(f0, t); src.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    src.connect(g);
  }
  g.connect(sfxMaster);
  src.start(t); src.stop(t + dur + 0.02);
}
// 音階（ドレミ）で並べる：notes＝[[音の高さ(Hz), 長さ秒], ...]
const arp = (notes, type = 'square', vol = 0.22, at = 0) => { let t = at; for (const [f, d] of notes) { tone({ type, f0: f, dur: d * 1.4, vol, at: t }); t += d; } };
const NOTE = { C4: 262, D4: 294, E4: 330, F4: 349, G4: 392, A4: 440, B4: 494, C5: 523, D5: 587, E5: 659, F5: 698, G5: 784, A5: 880, C6: 1047 };

const SFX = {
  swing:   () => tone({ type: 'noise', f0: 900, f1: 3500, dur: 0.09, vol: 0.25, q: 1.5 }),                     // 剣を振る
  hit:     () => { tone({ type: 'square', f0: 220, f1: 70, dur: 0.09, vol: 0.3 }); tone({ type: 'noise', f0: 1800, f1: 400, dur: 0.07, vol: 0.3 }); },
  crit:    () => { tone({ type: 'square', f0: 880, f1: 1760, dur: 0.06, vol: 0.22 }); tone({ type: 'square', f0: 260, f1: 60, dur: 0.16, vol: 0.32, at: 0.03 }); tone({ type: 'noise', f0: 3000, f1: 300, dur: 0.18, vol: 0.32, at: 0.03 }); },
  miss:    () => tone({ type: 'noise', f0: 3000, f1: 6000, dur: 0.06, vol: 0.12, q: 3 }),
  hurt:    () => { tone({ type: 'square', f0: 330, f1: 110, dur: 0.12, vol: 0.28 }); tone({ type: 'noise', f0: 1200, f1: 300, dur: 0.09, vol: 0.25 }); },
  hurtBig: () => { tone({ type: 'sawtooth', f0: 200, f1: 45, dur: 0.3, vol: 0.32 }); tone({ type: 'noise', f0: 900, f1: 120, dur: 0.3, vol: 0.35 }); },
  kill:    () => { tone({ type: 'square', f0: 600, f1: 150, dur: 0.14, vol: 0.22 }); tone({ type: 'noise', f0: 2500, f1: 200, dur: 0.2, vol: 0.2, at: 0.04 }); },
  pickup:  () => arp([[NOTE.E5, 0.05], [NOTE.A5, 0.07]], 'square', 0.16),
  coin:    () => arp([[NOTE.B4 * 2, 0.05], [NOTE.E5 * 2, 0.1]], 'square', 0.14),
  equip:   () => { tone({ type: 'square', f0: 180, f1: 140, dur: 0.06, vol: 0.2 }); tone({ type: 'noise', f0: 4000, f1: 2500, dur: 0.05, vol: 0.12, at: 0.05 }); },
  broke:   () => { tone({ type: 'noise', f0: 5000, f1: 800, dur: 0.25, vol: 0.28, q: 2 }); tone({ type: 'square', f0: 500, f1: 120, dur: 0.2, vol: 0.18 }); },
  heal:    () => arp([[NOTE.C5, 0.06], [NOTE.E5, 0.06], [NOTE.G5, 0.06], [NOTE.C6, 0.12]], 'triangle', 0.3),
  mana:    () => arp([[NOTE.G4, 0.05], [NOTE.D5, 0.05], [NOTE.G5, 0.1]], 'triangle', 0.28),
  levelup: () => { arp([[NOTE.C5, 0.07], [NOTE.E5, 0.07], [NOTE.G5, 0.07], [NOTE.C6, 0.22]], 'square', 0.18); arp([[NOTE.C4, 0.21], [NOTE.G4, 0.22]], 'triangle', 0.25); },
  stairs:  () => arp([[NOTE.G5, 0.06], [NOTE.E5, 0.06], [NOTE.C5, 0.06], [NOTE.G4, 0.14]], 'square', 0.16),
  door:    () => { tone({ type: 'sawtooth', f0: 90, f1: 50, dur: 0.45, vol: 0.32 }); tone({ type: 'noise', f0: 400, f1: 80, dur: 0.4, vol: 0.3 }); },
  fanfare: () => { arp([[NOTE.G4, 0.1], [NOTE.C5, 0.1], [NOTE.E5, 0.1], [NOTE.G5, 0.18], [NOTE.E5, 0.08], [NOTE.G5, 0.3]], 'square', 0.18); arp([[NOTE.C4, 0.3], [NOTE.G4, 0.26], [NOTE.C5, 0.3]], 'triangle', 0.25); },
  gameover:() => arp([[NOTE.G4, 0.18], [NOTE.F4, 0.18], [NOTE.E4, 0.18], [NOTE.C4, 0.5]], 'triangle', 0.3),
  home:    () => arp([[NOTE.C5, 0.08], [NOTE.E5, 0.08], [NOTE.G5, 0.08], [NOTE.E5, 0.08], [NOTE.C6, 0.3]], 'square', 0.17),
  zap:     () => { tone({ type: 'sawtooth', f0: 1600, f1: 120, dur: 0.18, vol: 0.22 }); tone({ type: 'noise', f0: 6000, f1: 600, dur: 0.22, vol: 0.28, q: 0.8 }); },
  blast:   () => { tone({ type: 'noise', f0: 600, f1: 60, dur: 0.5, vol: 0.4 }); tone({ type: 'square', f0: 120, f1: 40, dur: 0.4, vol: 0.28 }); },
  warp:    () => { tone({ type: 'square', f0: 300, f1: 1800, dur: 0.25, vol: 0.14 }); tone({ type: 'triangle', f0: 1800, f1: 400, dur: 0.25, vol: 0.2, at: 0.2 }); },
  burn:    () => tone({ type: 'noise', f0: 1200, f1: 3000, dur: 0.15, vol: 0.2, q: 0.7 }),
  slide:   () => tone({ type: 'noise', f0: 5000, f1: 2500, dur: 0.25, vol: 0.1, q: 4 }),
  // 技
  smash:   () => { tone({ type: 'noise', f0: 600, f1: 2400, dur: 0.1, vol: 0.25 }); tone({ type: 'square', f0: 160, f1: 40, dur: 0.22, vol: 0.32, at: 0.06 }); },
  thrust:  () => tone({ type: 'noise', f0: 2000, f1: 6000, dur: 0.12, vol: 0.25, q: 2 }),
  spin:    () => { tone({ type: 'noise', f0: 800, f1: 4000, dur: 0.12, vol: 0.22, q: 1.5 }); tone({ type: 'noise', f0: 4000, f1: 800, dur: 0.14, vol: 0.22, q: 1.5, at: 0.12 }); },
  wave:    () => { tone({ type: 'sawtooth', f0: 120, f1: 60, dur: 0.35, vol: 0.25 }); tone({ type: 'triangle', f0: 600, f1: 200, dur: 0.35, vol: 0.2 }); },
  bolt:    () => { tone({ type: 'square', f0: 1200, f1: 400, dur: 0.15, vol: 0.16 }); tone({ type: 'triangle', f0: 2400, f1: 800, dur: 0.15, vol: 0.18 }); },
  rush:    () => { tone({ type: 'noise', f0: 500, f1: 3000, dur: 0.14, vol: 0.25, q: 1.2 }); tone({ type: 'square', f0: 200, f1: 50, dur: 0.18, vol: 0.28, at: 0.1 }); },
  blade:   () => { for (let i = 0; i < 3; i++) tone({ type: 'noise', f0: 3000, f1: 7000, dur: 0.07, vol: 0.18, q: 3, at: i * 0.07 }); },
};
let sfxLast = {};
function sfx(name) {
  if (!audioCtx || !SFX_LEVELS[sfxLevel].v || !SFX[name]) return;
  const now = performance.now();
  if (now - (sfxLast[name] || 0) < 40) return;                   // 同じ音の重なりすぎを防ぐ
  sfxLast[name] = now;
  try { SFX[name](); } catch (_) {}
}

// ===== メニュー：効果音の音量 =====
function renderSfxBtn() { document.getElementById('sfxBtn').textContent = `効果音：${SFX_LEVELS[sfxLevel].name}`; }
document.getElementById('sfxBtn').addEventListener('click', () => {
  sfxLevel = (sfxLevel + 1) % SFX_LEVELS.length;
  try { localStorage.setItem(SFX_KEY, String(sfxLevel)); } catch (_) {}
  audioInit();
  if (sfxMaster) sfxMaster.gain.value = SFX_LEVELS[sfxLevel].v * 0.5;
  renderSfxBtn(); sfx('pickup');
});
renderSfxBtn();
