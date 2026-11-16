// Endless Rogue Dungeon — 効果音（ブラウザの音声機能でその場で作る。音のファイルは使わない）
// 各ファイルは index.html の順に読み込まれ、トップレベルの宣言を共有する（ビルド不要）
//
// ファミコン風：矩形波・三角波・のこぎり波と雑音を、音の高さと大きさを時間で変えながら鳴らす。
// 物足りなさを減らすため、低い「ドン」・音の二重がけ・残響・コンプレッサーで厚みを足している。
// iPhone は画面に触れるまで音を出せないので、最初のタップで音声を有効にする。
// 音量はメニューの「効果音」で切り替え、端末に保存する。

let audioCtx = null, sfxMaster = null, sfxRev = null, noiseBuf = null;
const SFX_LEVELS = [{ name: 'なし', v: 0 }, { name: '小', v: 0.35 }, { name: '中', v: 0.7 }, { name: '大', v: 1 }];
const SFX_KEY = 'erd.sfx';
const SFX_GAIN = 0.9;                       // 全体の大きさ（音割れはコンプレッサーで抑える）
let sfxLevel = 2;
try { const v = parseInt(localStorage.getItem(SFX_KEY), 10); if (v >= 0 && v < SFX_LEVELS.length) sfxLevel = v; } catch (_) {}

function audioInit() {
  if (audioCtx) { if (audioCtx.state === 'suspended') audioCtx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  audioCtx = new AC();
  const comp = audioCtx.createDynamicsCompressor();                 // 重ねた音が割れないように
  comp.threshold.value = -14; comp.knee.value = 8; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.15;
  comp.connect(audioCtx.destination);
  sfxMaster = audioCtx.createGain(); sfxMaster.gain.value = SFX_LEVELS[sfxLevel].v * SFX_GAIN; sfxMaster.connect(comp);
  // 残響：減衰する雑音を響きの型にして、ダンジョンの石壁っぽい響きを足す
  const sr = audioCtx.sampleRate, len = Math.floor(sr * 0.9), ir = audioCtx.createBuffer(2, len, sr);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
  const conv = audioCtx.createConvolver(); conv.buffer = ir;
  sfxRev = audioCtx.createGain(); sfxRev.gain.value = 0.5; sfxRev.connect(conv); conv.connect(sfxMaster);
  noiseBuf = audioCtx.createBuffer(1, sr, sr);
  const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}
['pointerdown', 'keydown', 'touchstart'].forEach(t => window.addEventListener(t, audioInit, { passive: true }));

// 音1つ
//  type ：square/triangle/sawtooth/sine/noise　f0→f1 に高さが変わる　dur 秒　vol 大きさ　at 何秒後に鳴らすか
//  det  ：同じ音をずらして2つ重ねる（セント）＝厚みが出る　vib：ビブラートの深さ（Hz）
//  rev  ：残響に送る量　q/ft：雑音のフィルター（ft＝bandpass/lowpass/highpass）
function tone({ type = 'square', f0 = 440, f1 = f0, dur = 0.1, vol = 0.3, at = 0, q = 1, ft = 'bandpass', det = 0, vib = 0, rev = 0.2, atk = 0.004 }) {
  const t = audioCtx.currentTime + at, g = audioCtx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + atk);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  const srcs = [];
  if (type === 'noise') {
    const src = audioCtx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    const bp = audioCtx.createBiquadFilter(); bp.type = ft; bp.Q.value = q;
    bp.frequency.setValueAtTime(f0, t); bp.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
    src.connect(bp); bp.connect(g); srcs.push(src);
  } else {
    for (const cents of det ? [-det, det] : [0]) {
      const o = audioCtx.createOscillator(); o.type = type; o.detune.value = cents;
      o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
      if (vib) { const l = audioCtx.createOscillator(), lg = audioCtx.createGain(); l.frequency.value = 7; lg.gain.value = vib; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + dur + 0.05); }
      const og = audioCtx.createGain(); og.gain.value = det ? 0.6 : 1; o.connect(og); og.connect(g); srcs.push(o);
    }
  }
  g.connect(sfxMaster);
  if (rev) { const sg = audioCtx.createGain(); sg.gain.value = rev; g.connect(sg); sg.connect(sfxRev); }
  for (const s of srcs) { s.start(t); s.stop(t + dur + 0.05); }
}
// よく使う部品
const thump = (f0 = 150, f1 = 40, dur = 0.14, vol = 0.6, at = 0) => tone({ type: 'sine', f0, f1, dur, vol, at, rev: 0.1 });   // 低い「ドン」
const crack = (f0 = 2500, f1 = 500, dur = 0.08, vol = 0.35, at = 0) => tone({ type: 'noise', f0, f1, dur, vol, at, q: 0.8 });  // 「バシッ」
const ping = (f, dur = 0.25, vol = 0.15, at = 0) => tone({ type: 'triangle', f0: f, dur, vol, at, rev: 0.5 });                // 金属の「キン」
// 音階で並べる：notes＝[[音の高さ(Hz), 長さ秒], ...]　hold＝1音の長さの倍率
const arp = (notes, type = 'square', vol = 0.2, at = 0, o = {}) => { let t = at; for (const [f, d] of notes) { tone({ type, f0: f, dur: d * (o.hold || 1.6), vol, at: t, det: o.det ?? 8, vib: o.vib || 0, rev: o.rev ?? 0.35 }); t += d; } };
const NOTE = { C4: 262, D4: 294, E4: 330, F4: 349, G4: 392, A4: 440, B4: 494, C5: 523, D5: 587, Eb5: 622, E5: 659, F5: 698, G5: 784, A5: 880, B5: 988, C6: 1047, D6: 1175, E6: 1319, G6: 1568, C7: 2093 };

const SFX = {
  // 戦闘
  swing:   () => { tone({ type: 'noise', f0: 700, f1: 4500, dur: 0.15, vol: 0.32, q: 1.2, rev: 0.1 }); tone({ type: 'sawtooth', f0: 180, f1: 420, dur: 0.1, vol: 0.06, rev: 0 }); },
  hit:     () => { thump(160, 45, 0.13, 0.7); tone({ type: 'square', f0: 320, f1: 90, dur: 0.1, vol: 0.22, det: 12 }); crack(); },
  crit:    () => { thump(120, 30, 0.25, 0.85); tone({ type: 'sawtooth', f0: 420, f1: 70, dur: 0.2, vol: 0.25, det: 15 }); crack(4000, 300, 0.2, 0.45); ping(NOTE.E6, 0.4, 0.18, 0.02); ping(NOTE.B5, 0.4, 0.12, 0.05); },
  miss:    () => tone({ type: 'noise', f0: 2000, f1: 7000, dur: 0.12, vol: 0.18, q: 2, rev: 0.15 }),
  hurt:    () => { thump(130, 40, 0.15, 0.65); tone({ type: 'square', f0: 420, f1: 110, dur: 0.14, vol: 0.24, det: 20 }); crack(1500, 300, 0.1, 0.3); },
  hurtBig: () => { thump(110, 25, 0.45, 0.95); tone({ type: 'sawtooth', f0: 260, f1: 40, dur: 0.4, vol: 0.32, det: 25 }); tone({ type: 'noise', f0: 1200, f1: 80, dur: 0.45, vol: 0.4, ft: 'lowpass', rev: 0.4 }); },
  kill:    () => { thump(140, 30, 0.22, 0.7); tone({ type: 'noise', f0: 3000, f1: 150, dur: 0.35, vol: 0.32, ft: 'lowpass', rev: 0.35 }); tone({ type: 'square', f0: 700, f1: 120, dur: 0.22, vol: 0.18, det: 15 }); arp([[NOTE.C6, 0.04], [NOTE.E6, 0.04], [NOTE.G6, 0.08]], 'triangle', 0.12, 0.18, { rev: 0.6 }); },
  // アイテム
  pickup:  () => arp([[NOTE.E5, 0.05], [NOTE.A5, 0.05], [NOTE.E6, 0.12]], 'square', 0.15, 0, { rev: 0.45 }),
  coin:    () => { arp([[NOTE.B5, 0.06], [NOTE.E6, 0.22]], 'square', 0.15, 0, { rev: 0.5, hold: 1.8 }); ping(NOTE.E6 * 2, 0.3, 0.05, 0.06); },
  equip:   () => { tone({ type: 'square', f0: 200, f1: 150, dur: 0.07, vol: 0.2 }); crack(5000, 3000, 0.06, 0.2, 0.04); ping(1200, 0.3, 0.12, 0.05); ping(1800, 0.25, 0.07, 0.06); },
  broke:   () => { for (let i = 0; i < 6; i++) tone({ type: 'noise', f0: 3000 + Math.random() * 5000, f1: 1500, dur: 0.12 + Math.random() * 0.15, vol: 0.2, q: 6, at: i * 0.03, rev: 0.4 }); tone({ type: 'square', f0: 600, f1: 90, dur: 0.35, vol: 0.18, det: 25 }); thump(120, 40, 0.15, 0.5); },
  heal:    () => { arp([[NOTE.C5, 0.07], [NOTE.E5, 0.07], [NOTE.G5, 0.07], [NOTE.C6, 0.07], [NOTE.E6, 0.25]], 'triangle', 0.32, 0, { vib: 6, rev: 0.6 }); arp([[NOTE.G5, 0.14], [NOTE.C6, 0.3]], 'square', 0.07, 0.14, { rev: 0.6 }); },
  mana:    () => { arp([[NOTE.G4, 0.06], [NOTE.D5, 0.06], [NOTE.G5, 0.06], [NOTE.D6, 0.25]], 'triangle', 0.3, 0, { vib: 8, rev: 0.6 }); tone({ type: 'sine', f0: 400, f1: 1600, dur: 0.4, vol: 0.08, rev: 0.6 }); },
  // 進行
  levelup: () => { arp([[NOTE.C5, 0.08], [NOTE.E5, 0.08], [NOTE.G5, 0.08], [NOTE.C6, 0.12]], 'square', 0.17); [NOTE.C6, NOTE.E6, NOTE.G6].forEach(f => tone({ type: 'square', f0: f, dur: 0.6, vol: 0.09, at: 0.36, det: 10, vib: 5, rev: 0.5 })); arp([[NOTE.C4, 0.18], [NOTE.G4, 0.18], [NOTE.C5, 0.5]], 'triangle', 0.3, 0, { det: 0 }); },
  stairs:  () => { arp([[NOTE.G5, 0.07], [NOTE.E5, 0.07], [NOTE.C5, 0.07], [NOTE.G4, 0.2]], 'square', 0.15, 0, { rev: 0.6 }); [0, 0.14, 0.28].forEach(t => thump(110, 50, 0.08, 0.35, t)); },
  door:    () => { thump(70, 25, 0.7, 1); tone({ type: 'noise', f0: 600, f1: 60, dur: 0.8, vol: 0.45, ft: 'lowpass', rev: 0.7 }); tone({ type: 'sawtooth', f0: 90, f1: 45, dur: 0.6, vol: 0.25, det: 30 }); crack(1800, 400, 0.1, 0.3, 0.02); },
  fanfare: () => { arp([[NOTE.G4, 0.11], [NOTE.C5, 0.11], [NOTE.E5, 0.11], [NOTE.G5, 0.2], [NOTE.E5, 0.09], [NOTE.G5, 0.12]], 'square', 0.16); [NOTE.C5, NOTE.E5, NOTE.G5, NOTE.C6].forEach(f => tone({ type: 'square', f0: f, dur: 0.9, vol: 0.08, at: 0.74, det: 10, vib: 5, rev: 0.6 })); arp([[NOTE.C4, 0.33], [NOTE.G4, 0.41], [NOTE.C5, 0.9]], 'triangle', 0.3, 0, { det: 0 }); },
  gameover:() => { arp([[NOTE.G4, 0.22], [NOTE.Eb5 / 2, 0.22], [NOTE.D4, 0.22], [NOTE.C4, 0.8]], 'triangle', 0.32, 0, { vib: 4, rev: 0.7, det: 0 }); arp([[NOTE.G4 / 2, 0.66], [NOTE.C4 / 2, 0.9]], 'square', 0.08, 0, { rev: 0.5 }); },
  home:    () => { arp([[NOTE.C5, 0.09], [NOTE.E5, 0.09], [NOTE.G5, 0.09], [NOTE.E5, 0.09], [NOTE.C6, 0.35]], 'square', 0.16, 0, { vib: 4 }); arp([[NOTE.C4, 0.36], [NOTE.C5, 0.45]], 'triangle', 0.28, 0, { det: 0 }); },
  // 杖・巻物・地形
  zap:     () => { for (let i = 0; i < 5; i++) tone({ type: 'noise', f0: 5000 + Math.random() * 3000, f1: 800, dur: 0.06, vol: 0.28, q: 1.5, at: i * 0.035 }); tone({ type: 'sawtooth', f0: 1800, f1: 100, dur: 0.25, vol: 0.2, det: 30 }); thump(100, 30, 0.3, 0.6, 0.12); },
  blast:   () => { thump(90, 22, 0.8, 1); tone({ type: 'noise', f0: 2500, f1: 50, dur: 1.0, vol: 0.55, ft: 'lowpass', rev: 0.8 }); tone({ type: 'square', f0: 140, f1: 35, dur: 0.5, vol: 0.25, det: 30 }); },
  warp:    () => { tone({ type: 'square', f0: 250, f1: 2200, dur: 0.35, vol: 0.13, det: 15, vib: 30, rev: 0.6 }); tone({ type: 'sine', f0: 2200, f1: 300, dur: 0.35, vol: 0.2, at: 0.3, vib: 20, rev: 0.7 }); },
  burn:    () => { tone({ type: 'noise', f0: 1500, f1: 4000, dur: 0.25, vol: 0.25, q: 0.6 }); thump(90, 50, 0.12, 0.3); },
  slide:   () => tone({ type: 'noise', f0: 6000, f1: 2500, dur: 0.3, vol: 0.13, q: 4, rev: 0.3 }),
  // フロアの出来事（events.js）
  trap:    () => { crack(4000, 1500, 0.05, 0.4); tone({ type: 'square', f0: 900, f1: 300, dur: 0.12, vol: 0.18, at: 0.04 }); thump(140, 60, 0.1, 0.4, 0.04); },
  alarm:   () => { [0, 0.18, 0.36].forEach(t => { tone({ type: 'square', f0: 880, f1: 660, dur: 0.14, vol: 0.18, at: t, det: 10 }); tone({ type: 'square', f0: 440, f1: 330, dur: 0.14, vol: 0.12, at: t }); }); thump(90, 30, 0.4, 0.7, 0.5); },
  omen:    () => { tone({ type: 'sawtooth', f0: 110, f1: 55, dur: 1.4, vol: 0.2, det: 35, vib: 3, rev: 0.8 }); tone({ type: 'triangle', f0: 233, f1: 220, dur: 1.4, vol: 0.18, vib: 5, rev: 0.8 }); thump(60, 25, 0.9, 0.8); },
  // 技
  smash:   () => { tone({ type: 'noise', f0: 500, f1: 3000, dur: 0.12, vol: 0.28 }); thump(110, 25, 0.35, 1, 0.08); tone({ type: 'sawtooth', f0: 220, f1: 40, dur: 0.3, vol: 0.28, det: 25, at: 0.08 }); crack(3000, 200, 0.25, 0.4, 0.08); },
  thrust:  () => { tone({ type: 'noise', f0: 1500, f1: 7000, dur: 0.14, vol: 0.3, q: 2 }); ping(NOTE.A5, 0.3, 0.12, 0.08); thump(150, 50, 0.12, 0.5, 0.08); },
  rush:    () => { tone({ type: 'noise', f0: 400, f1: 3500, dur: 0.18, vol: 0.3, q: 1.2 }); [0, 0.05, 0.1].forEach(t => thump(120, 60, 0.06, 0.3, t)); thump(130, 30, 0.25, 0.8, 0.15); crack(2500, 300, 0.12, 0.35, 0.15); },
  spin:    () => { tone({ type: 'noise', f0: 600, f1: 5000, dur: 0.15, vol: 0.28, q: 1.5 }); tone({ type: 'noise', f0: 5000, f1: 600, dur: 0.18, vol: 0.28, q: 1.5, at: 0.14 }); tone({ type: 'sawtooth', f0: 200, f1: 600, dur: 0.3, vol: 0.06, vib: 40 }); },
  wave:    () => { thump(80, 30, 0.5, 0.8); tone({ type: 'sawtooth', f0: 160, f1: 50, dur: 0.45, vol: 0.25, det: 30 }); tone({ type: 'noise', f0: 1500, f1: 100, dur: 0.5, vol: 0.3, ft: 'lowpass', rev: 0.5 }); tone({ type: 'triangle', f0: 800, f1: 200, dur: 0.4, vol: 0.15, vib: 20, rev: 0.5 }); },
  bolt:    () => { tone({ type: 'square', f0: 1400, f1: 350, dur: 0.2, vol: 0.15, det: 20, rev: 0.5 }); tone({ type: 'triangle', f0: 2800, f1: 700, dur: 0.2, vol: 0.18, vib: 50, rev: 0.5 }); ping(NOTE.E6, 0.35, 0.1, 0.05); },
  blade:   () => { for (let i = 0; i < 3; i++) { tone({ type: 'noise', f0: 2500, f1: 8000, dur: 0.08, vol: 0.22, q: 3, at: i * 0.07 }); ping(1500 + i * 300, 0.15, 0.06, i * 0.07); } },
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
  if (sfxMaster) sfxMaster.gain.value = SFX_LEVELS[sfxLevel].v * SFX_GAIN;
  renderSfxBtn(); sfx('pickup');
});
renderSfxBtn();

// ===== デバッグ：効果音を1つずつ試聴（押すたびに次の音） =====
const SFX_TEST = [['swing','剣を振る'],['hit','命中'],['crit','会心'],['miss','空振り'],['hurt','被ダメージ'],['hurtBig','大ダメージ'],['kill','敵を倒す'],
  ['pickup','拾う'],['coin','ゴールド'],['equip','装備'],['broke','装備が壊れる'],['heal','HP回復'],['mana','ST・MP回復'],['levelup','レベルアップ'],
  ['stairs','階段'],['door','ボスの扉'],['fanfare','ボス撃破'],['home','帰還'],['gameover','ゲームオーバー'],['zap','雷'],['blast','爆発'],['warp','ワープ'],
  ['burn','溶岩の熱'],['slide','氷で滑る'],['trap','罠'],['alarm','モンスターハウス'],['omen','特殊フロア'],['smash','技：強打'],['thrust','技：二段突き'],['rush','技：突進'],['spin','技：回転斬り'],['wave','技：衝撃波'],['bolt','技：魔力弾'],['blade','技：鎌鼬']];
let sfxTestI = 0;
document.getElementById('dbgSfx').addEventListener('click', e => {
  audioInit();
  const [k, label] = SFX_TEST[sfxTestI]; sfxLast[k] = 0; sfx(k);
  e.currentTarget.textContent = `効果音テスト：${sfxTestI + 1}/${SFX_TEST.length} ${label}`;
  sfxTestI = (sfxTestI + 1) % SFX_TEST.length;
});
