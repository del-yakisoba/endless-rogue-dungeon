// Endless Rogue Dungeon — 称号（端末に保存）
// 各ファイルは index.html の順に読み込まれ、トップレベルの宣言を共有する（ビルド不要）
// 仮実装。称号は2種類
//   生還の称号：帰還地点で「帰還」を選んで生きて帰った階で決まる（いちばん上のものだけ残す）
//   いろいろな称号：倒れたとき・救助などで手に入る（集めたものをすべて残す）

const TITLE_KEY = 'erd.title', BADGE_KEY = 'erd.titles';
const TITLES = [
  { min: 11,   name: '赤の勇者', col: '#e5534b' },
  { min: 100,  name: '橙の勇者', col: '#f0883e' },
  { min: 200,  name: '黄の勇者', col: '#e3c53c' },
  { min: 300,  name: '緑の勇者', col: '#57ab5a' },
  { min: 500,  name: '青の勇者', col: '#4a90e2' },
  { min: 800,  name: '藍の勇者', col: '#5a5fd6' },
  { min: 1000, name: '紫の勇者', col: '#b06ed8' },
];
// いろいろな称号（倒れても手に入る）
const BADGES = [
  { id: 'd_first', name: '土の味を知る者', note: '初めて倒れる' },
  { id: 'd_b1',    name: 'うっかり旅人',   note: 'B1Fで倒れる' },
  { id: 'd_boss',  name: 'ボスに挑みし者', note: 'ボス部屋で倒れる' },
  { id: 'd_deep',  name: '深淵に散る者',   note: 'B100F以降で倒れる' },
  { id: 'd_10',    name: '七転び八起き',   note: '通算10回倒れる' },
  { id: 'd_50',    name: '不屈の旅人',     note: '通算50回倒れる' },
  { id: 'r_saved', name: '助けられし者',   note: '救助されてよみがえる' },
  { id: 'r_saver', name: '救いの手',       note: '倒れた旅人を救助する' },
];
const BADGE_COL = '#d8c48a';

// ===== 保存 =====
function loadTitleRank() { try { const r = parseInt(localStorage.getItem(TITLE_KEY), 10); return r >= 0 && r < TITLES.length ? r : -1; } catch (_) { return -1; } }
function saveTitleRank(r) { try { localStorage.setItem(TITLE_KEY, String(r)); } catch (_) {} }
function loadBadges() { try { return JSON.parse(localStorage.getItem(BADGE_KEY)) || []; } catch (_) { return []; } }
function saveBadges(a) { try { localStorage.setItem(BADGE_KEY, JSON.stringify(a)); } catch (_) {} }

// ===== 表示 =====
const titleHtml = r => r < 0 ? '<span class="muted">なし</span>' : `<span class="ttl" style="color:${TITLES[r].col}">${TITLES[r].name}</span>`;
const badgeHtml = id => `<span class="ttl" style="color:${BADGE_COL}">${BADGES.find(b => b.id === id).name}</span>`;
// 今回の結果で手に入った称号（画面に出す用）。結果画面を出す前に clearTitleGains() で空にする
let titleGains = [];
function clearTitleGains() { titleGains = []; }
const titleGainLine = () => titleGains.map(h => `<br>称号「${h}」を手に入れた！`).join('');

// ===== 手に入れる =====
function titleRankFor(fl) { let r = -1; TITLES.forEach((t, i) => { if (fl >= t.min) r = i; }); return r; }
// 生還したとき：今までより上の生還の称号なら保存
function earnReturnTitle(fl) {
  const r = titleRankFor(fl);
  if (r > loadTitleRank()) { saveTitleRank(r); titleGains.push(titleHtml(r)); }
}
// いろいろな称号：まだ持っていなければ保存（手に入ったら true）
function earnBadge(id) {
  const a = loadBadges();
  if (a.includes(id)) return false;
  a.push(id); saveBadges(a); titleGains.push(badgeHtml(id));
  return true;
}
// 倒れたとき（addDeath() のあとに呼ぶ）
function earnDeathTitles() {
  const n = loadDeaths();
  earnBadge('d_first');
  if (floor === 1) earnBadge('d_b1');
  if (isReturnFloor(floor) && enemies.some(e => e.boss)) earnBadge('d_boss');
  if (floor >= 100) earnBadge('d_deep');
  if (n >= 10) earnBadge('d_10');
  if (n >= 50) earnBadge('d_50');
}

// タイトル画面：生還の称号といろいろな称号の一覧
function renderTitles() {
  const $ = id => document.getElementById(id);
  $('tTitle').innerHTML = titleHtml(loadTitleRank());
  const own = loadBadges();
  $('tBadgeCount').textContent = `${own.length}/${BADGES.length}`;
  $('tBadges').innerHTML = BADGES.map(b => own.includes(b.id)
    ? `<li>${badgeHtml(b.id)}<small>${b.note}</small></li>`
    : `<li class="muted">？？？<small>${b.note}</small></li>`).join('');
}
