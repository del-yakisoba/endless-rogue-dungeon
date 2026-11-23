// Endless Rogue Dungeon — 救助（倒れた挑戦を、同じシードのダンジョンを攻略した別の挑戦が助ける）
// 各ファイルは index.html の順に読み込まれ、トップレベルの宣言を共有する（ビルド不要）
//
// 流れ：倒れる →「救助を求める」で救助依頼コードを出す（挑戦はその場で凍結して保存）
//   → 救助する側はコードを入れて同じシードを1階から攻略し、倒れたマスに着くと救助完了コードが出る
//   → 救助待ちの側は救助完了コードを入れると、倒れた場所でよみがえって続きから遊べる（倒れた回数は残る）
// ボス階で倒れたときは、ボスを倒してからでないと救助できない。よみがえると、ボスは減らしたHPのまま

const WAIT_KEY = 'erd.rescueWait', DEATHS_KEY = 'erd.deaths', USED_KEY = 'erd.rescueUsed';
const RESCUE_MAX = 3;    // 1回の挑戦で救助されるのは3回まで
const RESCUE_SALT = 'erd-rescue-2';
const GEN_VER = TERRAIN_VERSION * 16 + BOSS_LAYOUT;   // マップの作り方の版。違うとマップが合わないので救助できない
let rescueGoal = null;   // 救助しに行っている相手 { seed, floor, x, y, boss, id, done }
let overCode = '';       // 結果画面に出すコード

// ===== コード =====
// 中身（版・階・マス・ボス部屋か・ID・シード）をバイト列にし、検査値で混ぜて読めない形にする。
// 救助依頼：SOS-XXXX-XXXX-…  救助完了：OK-XXXX-XXXX（救助依頼の中身から作る検査値だけ）
// 1文字でも変わると検査に通らない。ただしオフラインなので、ゲームの中身を読める人には破れる
const B32 = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';   // 0/O・1/I の見間違いを避けた32文字
function toB32(bytes) {
  let out = '', buf = 0, bits = 0;
  for (const b of bytes) { buf = (buf << 8) | b; bits += 8; while (bits >= 5) { bits -= 5; out += B32[(buf >> bits) & 31]; } buf &= (1 << bits) - 1; }
  if (bits) out += B32[(buf << (5 - bits)) & 31];
  return out;
}
function fromB32(str) {
  const out = []; let buf = 0, bits = 0;
  for (const ch of str) { const v = B32.indexOf(ch); if (v < 0) return null; buf = (buf << 5) | v; bits += 5; if (bits >= 8) { bits -= 8; out.push((buf >> bits) & 255); } buf &= (1 << bits) - 1; }
  return out;
}
const group = s => s.match(/.{1,4}/g).join('-');
const u32 = n => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const bytesKey = bytes => bytes.map(b => String.fromCharCode(b)).join('');
const keyStream = (n, len) => { const r = mulberry32(n ^ hashStr(RESCUE_SALT)); return Array.from({ length: len }, () => Math.floor(r() * 256)); };
const newRescueId = () => Array.from({ length: 4 }, () => Math.floor(Math.random() * 256).toString(16).padStart(2, '0')).join('');
function sosCode(r, ver = GEN_VER) {   // ver はデバッグの画面確認（バージョン違い）用
  const sb = [...new TextEncoder().encode(r.seed)].slice(0, 255), id = (/^[0-9a-f]{8}$/.test(r.id) ? r.id : hashStr(String(r.id)).toString(16).padStart(8, '0')).match(/../g).map(h => parseInt(h, 16));
  const body = [ver, r.floor >> 8, r.floor & 255, r.x, r.y, r.boss ? 1 : 0, ...id, sb.length, ...sb];
  const chk = hashStr(bytesKey(body) + RESCUE_SALT), ks = keyStream(chk, body.length);
  return 'SOS-' + group(toB32([...u32(chk), ...body.map((b, i) => b ^ ks[i])]));
}
function parseSos(text) {
  const m = String(text || '').toUpperCase().match(/(?<![A-Z0-9])SOS-([2-9A-HJ-NP-Z-]+)/); if (!m) return { err: '救助依頼コードが見つかりません。' };
  const str = m[1].replace(/-/g, ''), raw = fromB32(str), bad = { err: 'コードが途中で切れているか、まちがっています。' };
  if (!raw || raw.length < 15 || toB32(raw) !== str) return bad;   // 最後の1文字の余りのビットも含めて、完全に一致するものだけ
  const chk = ((raw[0] << 24) | (raw[1] << 16) | (raw[2] << 8) | raw[3]) >>> 0;
  const ks = keyStream(chk, raw.length - 4), body = raw.slice(4).map((b, i) => b ^ ks[i]);
  const len = body[10];
  if (body.length < 11 + len) return bad;
  const use = body.slice(0, 11 + len);
  if (hashStr(bytesKey(use) + RESCUE_SALT) !== chk) return bad;
  if (use[0] !== GEN_VER) return { err: `救助依頼主とこのゲームのバージョンが違うため、救助できません。（依頼 v${use[0]}／このゲーム v${GEN_VER}）<br>おたがいのゲームのバージョンを揃えてから、もう一度試してください。` };
  let seedStr; try { seedStr = new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(use.slice(11))); } catch (_) { return bad; }
  return { seed: seedStr, floor: (use[1] << 8) | use[2], x: use[3], y: use[4], boss: use[5] === 1,
           id: use.slice(6, 10).map(b => b.toString(16).padStart(2, '0')).join(''), done: false };
}
// 救助完了：救助依頼の中身から作る検査値（5バイト＝8文字）
const okBytes = r => { const h1 = hashStr(['OK', r.id, r.seed, r.floor, r.x, r.y, RESCUE_SALT].join('|')), h2 = hashStr(h1 + r.id + RESCUE_SALT); return [...u32(h1), h2 & 255]; };
const okCode = r => 'OK-' + group(toB32(okBytes(r)));
function checkOk(text, sos) {
  const m = String(text || '').toUpperCase().match(/(?<![A-Z0-9])OK-([2-9A-HJ-NP-Z]{4}-?[2-9A-HJ-NP-Z]{4})(?![A-Z0-9])/); if (!m) return '救助完了コードが見つかりません。';
  if (m[1].replace(/-/g, '') !== toB32(okBytes(sos))) return 'このコードは使えません。（別の救助依頼のものか、途中で切れているか、まちがっています）';
  return null;
}
// 人に送る文面（コードはこの中から読み取るので、まるごと貼ってもらえばよい）
const sosMessage = r => `【救助依頼】エンドレスローグダンジョン\nB${r.floor}F${r.boss ? 'のボス部屋' : ''}で力尽きた。救助求む！\n${sosCode(r)}`;
const okMessage = r => `【救助完了】エンドレスローグダンジョン\nB${r.floor}Fで救助した！ タイトルの「救助」に入れてね\n${okCode(r)}`;

// ===== 倒れた回数（端末全体の記録） =====
function loadDeaths() { try { return parseInt(localStorage.getItem(DEATHS_KEY), 10) || 0; } catch (_) { return 0; } }
function addDeath() { try { localStorage.setItem(DEATHS_KEY, String(loadDeaths() + 1)); } catch (_) {} }

// ===== 救助待ち（端末に1つだけ。待っている間は、待つ以外のことはできない） =====
function peekWait() {
  let w; try { w = JSON.parse(localStorage.getItem(WAIT_KEY)); } catch (_) { return null; }
  if (w && w.sos && !/^[0-9a-f]{8}$/.test(w.sos.id)) w.sos.id = hashStr(String(w.sos.id)).toString(16).padStart(8, '0');   // 古い形のID
  return w;
}
function clearWait() { try { localStorage.removeItem(WAIT_KEY); } catch (_) {} }

// 倒れた画面の「救助を求める」：倒れた瞬間の状態（装備・持ち物・ボスの残りHPなど）をそのまま凍結する
// 救助待ちの間はほかの挑戦ができないので、救助待ちは常に1つだけ
function requestRescue() {
  const sos = { seed, floor, x: player.x, y: player.y, boss: isReturnFloor(floor) && enemies.some(e => e.boss), id: newRescueId() };
  const d = snapshotRun(); d.sos = sos; d.at = Date.now();
  try { localStorage.setItem(WAIT_KEY, JSON.stringify(d)); } catch (_) { addLog('保存できなかった…'); return; }
  overCode = sosMessage(sos);
  showOverlay('sos');
}

// タイトルの「復活する」：救助完了コードを確かめて、倒れた場所でよみがえる
function reviveFromWait(text) {
  const d = peekWait(); if (!d) return '救助待ちのデータはありません。';
  const err = checkOk(text, d.sos); if (err) return err;
  clearSave();
  applyRunData(d);
  player.hp = player.maxHp; player.st = player.maxSt; player.mp = player.maxMp;   // HP・スタミナ・魔力は全快
  player.sts = {};                                                               // 状態異常も治る
  stayAfterRevive();                                                             // 滞在上限で倒れていたら残り300ターンに（events.js）
  takeFloorSnap();
  player.rescues = (player.rescues || 0) + 1;
  // 倒れた瞬間からそのまま再開する（周りの敵もそのまま。容赦なし）
  clearWait();
  computeVis();
  sfx('heal'); popup(player.x, player.y, '復活', COL.accent);
  addLog(`救助された！ B${floor}F でよみがえった。（救助 ${player.rescues}/${RESCUE_MAX}回）`);
  if (d.sos.boss && enemies.some(e => e.boss)) addLog('ボスは傷ついたまま待ち構えている。');
  clearTitleGains(); if (earnBadge('r_saved')) addLog('称号「助けられし者」を手に入れた！');
  draw(); saveRun();
  return null;
}

// ===== 救助に向かう側 =====
// 1つの救助依頼コードで救助できるのは1回だけ（この端末で救助を終えたIDを覚えておく）
function usedIds() { try { return JSON.parse(localStorage.getItem(USED_KEY)) || []; } catch (_) { return []; } }
function markUsed(id) { try { localStorage.setItem(USED_KEY, JSON.stringify([...usedIds().filter(x => x !== id), id].slice(-200))); } catch (_) {} }
const USED_MSG = 'この救助依頼は、救助済みです。（1つの救助依頼で救助できるのは1回だけです）';
function parseSosFresh(text) { const g = parseSos(text); return g.err || !usedIds().includes(g.id) ? g : { err: USED_MSG }; }
let rescueArmed = false;
function startRescue(text) {
  const goal = parseSosFresh(text); if (goal.err) return goal.err;
  if (hasSave() && !rescueArmed) { rescueArmed = true; return 'confirm'; }
  clearSave(); rescueArmed = false; rescueMode = false; rescueShop = false;
  startDive(goal.seed);
  rescueGoal = goal;
  addLog(`救助に向かう：B${goal.floor}F${goal.boss ? 'のボス部屋' : ''}で旅人が待っている。`);
  rescueFloorNote();
  draw(); saveRun();
  return null;
}
const onGoalFloor = () => rescueGoal && !rescueGoal.done && rescueGoal.seed === seed && rescueGoal.floor === floor;
// 階に降りたとき
function rescueFloorNote() {
  if (!onGoalFloor()) return;
  addLog(rescueGoal.boss ? 'この階のボス部屋で、旅人が救助を待っている。ボスを倒さねば近づけない。' : 'この階のどこかで旅人が救助を待っている。（地図の赤い印）');
}
// ターンの終わりに：倒れたマスに着いたら救助完了（滑る氷の上なら隣でもよい）
let bossWarned = false;
function rescueCheck() {
  if (!onGoalFloor()) return;
  const g = rescueGoal, near = plainFloor(g.x, g.y) ? player.x === g.x && player.y === g.y : cheb(player.x, player.y, g.x, g.y) <= 1;
  if (!near) { bossWarned = false; return; }
  if (enemies.some(e => e.boss)) {
    if (!bossWarned) { bossWarned = true; addLog('旅人が倒れている…ボスを倒さないと救助できない！'); interrupt = true; }
    return;
  }
  // 救助を終えたら、救助した側の挑戦はそこで終わり（持っていたゴールドは持ち帰れない＝救助で稼ぐ周回を防ぐ）
  g.done = true; interrupt = true;
  sfx('fanfare'); popup(player.x, player.y, '救助', COL.accent);
  addLog('倒れていた旅人を救助した！ 救助完了コードを相手に送ろう。');
  overCode = okMessage(g);
  clearTitleGains(); earnBadge('r_saver'); earnRescueTitle(g.floor);                           // 称号（titles.js）
  markUsed(g.id);                                                    // 同じ救助依頼では二度と救助できない
  saveRecentOk(g);                                                   // タイトルから見直せるよう、直近3回分を残す
  dead = true; cancelWalk(); stopRepeat(); clearSave();
  document.getElementById('descend').hidden = true;
  showOverlay('rescued');
}
// 地図に救助先の印（まだ見ていない場所でも出す）
// 救助先の印：ふわふわ浮かぶ棺桶（ドット絵）。足元の影は高く浮くほど小さく薄くなる
const COFFIN = [
  '...oooo...',
  '..owwwwo..',
  '.owwccwlo.',
  'owwwccwwlo',
  'owccccccwo',
  'owwwccwwlo',
  'owwwccwwlo',
  '.owwccwlo.',
  '.owwccwlo.',
  '.owwwwwlo.',
  '..owwwlo..',
  '..owwwlo..',
  '..owwwlo..',
  '...owlo...',
  '...oooo...',
];
const COFFIN_COL = { o: '#1e120c', w: '#7a4a2a', l: '#9c6538', c: '#e3c98e' };
function drawRescueMark(ox, oy, ts) {
  if (!onGoalFloor()) return;
  const g = rescueGoal, px = ox + g.x * ts, py = oy + g.y * ts, t = performance.now();
  const u = ts / 24, bob = (0.5 + 0.5 * Math.sin(t / 420)) * 3 * u;                      // 0〜3ドット浮く
  const cw = COFFIN[0].length * u, chh = COFFIN.length * u;
  const cx = Math.round(px + (ts - cw) / 2), cy = Math.round(py + ts - chh - 4 * u - bob);
  ctx.save();
  ctx.globalAlpha = 0.35 - bob / (3 * u) * 0.15; ctx.fillStyle = '#000';                    // 影
  const sw = ts * (0.42 - bob / (3 * u) * 0.08);
  ctx.beginPath(); ctx.ellipse(px + ts / 2, py + ts - 3 * u, sw / 2, ts * 0.07, 0, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 0.18 + 0.12 * Math.sin(t / 420);                                      // ほのかな赤い光
  ctx.fillStyle = COL.hp; ctx.beginPath(); ctx.ellipse(cx + cw / 2, cy + chh / 2, cw * 0.85, chh * 0.6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;
  COFFIN.forEach((row, y) => { for (let x = 0; x < row.length; x++) { const c = COFFIN_COL[row[x]]; if (!c) continue; ctx.fillStyle = c; ctx.fillRect(cx + Math.round(x * u), cy + Math.round(y * u), Math.ceil(u), Math.ceil(u)); } });
  ctx.restore();
  keepCoffinAlive();
}
// 浮かぶ動きのための再描画（ほかの演出がないときも、救助先が画面にあれば少しずつ描き直す）
let coffinT = 0;
function keepCoffinAlive() {
  if (coffinT || paused) return;
  coffinT = setTimeout(() => { coffinT = 0; if (map && !paused && onGoalFloor()) draw(); }, 60);
}
function drawRescueMini(mx, my, s) {
  if (!onGoalFloor()) return;
  if ((performance.now() / 400 | 0) % 2) return;                               // 点滅
  ctx.fillStyle = COL.hp; ctx.fillRect(mx + rescueGoal.x * s - s / 2, my + rescueGoal.y * s - s / 2, s * 2, s * 2);
}

// ===== 最近の救助完了コード（直近3回。うっかり控え忘れたときにタイトルから見直せる） =====
const RECENT_KEY = 'erd.recentOk', RECENT_MAX = 3;
function recentOks() { try { return JSON.parse(localStorage.getItem(RECENT_KEY)) || []; } catch (_) { return []; } }
function saveRecentOk(g) {
  const list = [{ floor: g.floor, boss: g.boss, at: Date.now(), msg: okMessage(g) }, ...recentOks()].slice(0, RECENT_MAX);
  try { localStorage.setItem(RECENT_KEY, JSON.stringify(list)); } catch (_) {}
}
function renderRecentOk() {
  const list = recentOks(), el = document.getElementById('recentList');
  document.getElementById('openRecent').hidden = !list.length;
  const two = n => String(n).padStart(2, '0');
  el.innerHTML = list.map((r, i) => {
    const d = new Date(r.at), when = `${d.getMonth() + 1}/${d.getDate()} ${two(d.getHours())}:${two(d.getMinutes())}`;
    const code = (r.msg.match(/OK-[0-9A-Z-]+/) || [''])[0];
    return `<li><span class="rwhen">${when}・B${r.floor}F${r.boss ? '（ボス部屋）' : ''}</span><b class="rcode">${code}</b><button type="button" data-recent="${i}">コピー</button></li>`;
  }).join('');
}
async function copyRecent(i, btn) {
  const r = recentOks()[i]; if (!r) return;
  try { await navigator.clipboard.writeText(r.msg); btn.textContent = 'コピーした'; }
  catch (_) { btn.textContent = '失敗…長押しで選んでね'; }
  setTimeout(() => { btn.textContent = 'コピー'; }, 2000);
}

// ===== コードのコピー =====
// 文面は自由に書き換えてよい（ひとこと添えるなど）。ただしコードが消えたり壊れたりしていたらコピーしない
const hasValidCode = text => !parseSos(text).err || /(?<![A-Z0-9])OK-[2-9A-HJ-NP-Z]{4}-?[2-9A-HJ-NP-Z]{4}(?![A-Z0-9])/i.test(text);
async function copyText(box, b, label) {
  if (!hasValidCode(box.value)) { b.textContent = 'コードが消えているか壊れています'; setTimeout(() => { b.textContent = label; }, 2500); return; }
  try { await navigator.clipboard.writeText(box.value); b.textContent = 'コピーした！'; }
  catch (_) { box.focus(); box.select(); b.textContent = '選択したので長押しでコピーしてね'; }
  setTimeout(() => { b.textContent = label; }, 2000);
}
const copyCode = () => copyText(document.getElementById('codeBox'), document.getElementById('copyCode'), '文面をコピー');

// ===== タイトルの「救助」欄 =====
let dropWaitArmed = false, rescueMode = false, rescueShop = false;
function openRescueMode(on) {
  rescueMode = on; rescueShop = false; rescueArmed = false; rescueMsg('sosMsg');
  renderTitle();
  document.getElementById('title').scrollTop = 0;
}
// 貼った文面を読み取って、どこへ助けに行くのかを見せる
function renderSosPreview() {
  const $ = id => document.getElementById(id), text = $('sosInput').value.trim(), g = text ? parseSosFresh(text) : null;
  $('sosPreview').hidden = !text;
  if (g && !g.err) $('sosPreview').innerHTML = `<span><b>B${g.floor}F${g.boss ? '・ボス部屋' : ''}</b> で旅人が待っている</span><small>シード ${g.seed}</small>`;
  else if (g) $('sosPreview').innerHTML = `<span class="bad">${g.err}</span>`;
  $('sosPreview').classList.toggle('ok', !!(g && !g.err));
  $('goRescue').disabled = !(g && !g.err);
  $('goRescue').textContent = rescueArmed ? 'もう一度押すと、中断中の挑戦をあきらめて救助に出発' : g && !g.err ? `B${g.floor}F へ救助に出発` : '救助に出発';
  const names = cart.items.map(id => shopType(id).name).concat(cart.sp ? [`SP+${cart.sp}`] : []);
  $('goCart').textContent = `所持金 ${bank}G・持ち込み：${names.length ? names.join('、') : 'なし'}`;
  $('goShop').textContent = rescueShop ? 'ショップを閉じる' : 'ショップに寄る';
}
function renderRescueTitle() {
  const $ = id => document.getElementById(id), w = previewing ? previewWait : peekWait();   // 画面確認中は、本物の救助待ちがあっても見本だけを使う
  $('dbgPreview').hidden = !DEBUG;
  $('tWait').hidden = !w;
  $('rescueHead').textContent = w ? '救助待機中' : '救助';
  // 救助待ちの間は、待つ以外のこと（新しく潜る・続きから・ショップ・救助に向かう）はできない
  if (w) rescueMode = false;
  $('openRescue').hidden = !!w;
  // 「救助に向かう」を押したら、救助に向かうためだけの画面にする
  $('diveSec').hidden = !!w || rescueMode;
  $('rescueSec').hidden = rescueMode;
  if (w || (rescueMode && !rescueShop)) $('shopSec').hidden = true;
  if (rescueMode && rescueShop) $('shopSec').hidden = false;
  $('shopBack').hidden = !(rescueMode && rescueShop);
  $('goSec').hidden = !rescueMode;
  $('title').classList.toggle('rescuing', rescueMode);
  if (rescueMode) renderSosPreview();
  if (!w) $('waitCode').hidden = $('copyWait').hidden = $('resetWait').hidden = true;
  $('dbgWait').hidden = !(DEBUG && w);
  if (w) $('tWaitInfo').innerHTML = `B${w.sos.floor}F${w.sos.boss ? '（ボス部屋）' : ''}で救助を待っている。シード ${w.seed}・所持 ${w.player.gold}G`;
  $('dropWait').textContent = dropWaitArmed ? `もう一度押すとあきらめる（${w ? w.player.gold : 0}Gを失い、届く救助も無駄になる）` : '救助待ちをやめて、最初からやり直す';
  renderRecentOk();
  $('tDeaths').textContent = w ? (w.player.deaths || 1) : loadDeaths();
}
function rescueMsg(id, msg) { const el = document.getElementById(id); el.innerHTML = msg || ''; el.hidden = !msg; }

// ===== デバッグ：救助まわりの画面を、ボタン1つで順に見る =====
// 見ている間は画面のボタンを押しても何も起きない（保存データは変えない）。上のバーの「次へ」「終わる」だけ効く
let previewing = false, previewWait = null, pvStep = 0, pvSaved = null;
const PV_SOS = { seed: 'SAMPLE', floor: 12, x: 0, y: 0, boss: false, id: '0badcafe' };
const PREVIEWS = [
  ['倒れた画面', () => { hideTitle(); runActive = true; showOverlay('over'); runActive = false; }],
  ['救助依頼', () => { hideTitle(); overCode = sosMessage(PV_SOS); showOverlay('sos'); }],
  ['救助待ちのタイトル', () => { hideOverlay(); previewWait = { sos: PV_SOS, seed: PV_SOS.seed, player: { gold: 123, deaths: 1, rescues: 0 } }; renderTitle(); document.getElementById('title').hidden = false; paused = true; }],
  ['救助に向かう', () => { previewWait = null; rescueMode = true; document.getElementById('sosInput').value = sosMessage({ ...PV_SOS, boss: true, floor: 10 }); renderTitle(); document.getElementById('title').hidden = false; }],
  ['バージョン違いの救助依頼', () => { const t = document.getElementById('sosInput'); t.value = `【救助依頼】エンドレスローグダンジョン\nB3Fで力尽きた。救助求む！\n${sosCode({ ...PV_SOS, floor: 3 }, GEN_VER - 1)}`; renderTitle(); }],
  ['救助中のゲーム画面', () => { rescueMode = false; hideTitle(); hideOverlay(); rescueGoal = { seed, floor, x: player.x + 2, y: player.y, boss: false, id: '0badcafe', done: false }; paused = true; draw(); }],
  ['救助成功', () => { rescueGoal = null; overCode = okMessage(PV_SOS); showOverlay('rescued'); }],
];
function startPreview() {
  PV_SOS.floor = floor; PV_SOS.seed = seed;   // 画面の文章（いまの階）と見本のコードをそろえる
  previewing = true; pvStep = 0; pvSaved = { goal: rescueGoal, input: document.getElementById('sosInput').value };
  document.getElementById('pvBar').hidden = false; showPreview();
}
function showPreview() {
  const [name, fn] = PREVIEWS[pvStep];
  document.getElementById('pvName').textContent = `確認 ${pvStep + 1}/${PREVIEWS.length}：${name}`;
  fn(); draw();
}
function endPreview() {
  previewing = false; previewWait = null; rescueMode = false;
  rescueGoal = pvSaved.goal; document.getElementById('sosInput').value = pvSaved.input;
  document.getElementById('pvBar').hidden = true;
  hideOverlay(); showTitle(); draw();
}
