// Endless Rogue Dungeon — 称号（端末に保存）
// 各ファイルは index.html の順に読み込まれ、トップレベルの宣言を共有する（ビルド不要）
// 仮実装。称号は2種類
//   生還の称号：帰還地点で「帰還」を選んで生きて帰った階で決まる「○の旅人」（「旅人」はプレイヤーの呼び名。playerName()）
//   救助の称号：倒れた旅人を救助した階で決まる「○の勇者」
//   いろいろな称号：倒れたとき・救助などで手に入る
// 手に入れた称号はすべて残す（id の一覧で保存。旅人は t0〜t6、勇者は h0〜h6）

const TITLE_KEY = 'erd.title', HERO_KEY = 'erd.heroTitle', BADGE_KEY = 'erd.titles';
// 階の区切りと色（生還は「○の旅人」、救助は「○の勇者」）
const TITLES = [
  { min: 11,   name: '赤', col: '#e5534b' },
  { min: 100,  name: '橙', col: '#f0883e' },
  { min: 200,  name: '黄', col: '#e3c53c' },
  { min: 300,  name: '緑', col: '#57ab5a' },
  { min: 500,  name: '青', col: '#4a90e2' },
  { min: 800,  name: '藍', col: '#5a5fd6' },
  { min: 1000, name: '紫', col: '#b06ed8' },
];
// プレイヤーの呼び名。称号の名前の {name} はここに置き換えて表示する（保存するのは id だけなので、呼び名を変えても称号は消えない）
// 今は「旅人」で固定。将来プレイヤーが名前を決められるようにするときは、この関数だけを変える
const DEFAULT_PLAYER_NAME = '旅人';
function playerName() { return DEFAULT_PLAYER_NAME; }
const titleName = t => t.name.replace('{name}', playerName());
const TRAVELER = '{name}', HERO = '勇者';
// いろいろな称号（倒れても手に入る）
const BADGES = [
  { id: 'd_first', name: '土の味を知る者', note: '初めて倒れる' },
  { id: 'd_b1',    name: 'うっかり{name}', note: 'B1Fで倒れる' },
  { id: 'd_boss',  name: 'ボスに挑みし者', note: 'ボス部屋で倒れる' },
  { id: 'd_deep',  name: '深淵に散る者',   note: 'B100F以降で倒れる' },
  { id: 'd_10',    name: '七転び八起き',   note: '通算10回倒れる' },
  { id: 'd_50',    name: '不屈の{name}',   note: '通算50回倒れる' },
  { id: 'r_saved', name: '助けられし者',   note: '救助されてよみがえる' },
  { id: 'r_saver', name: '救いの手',       note: '倒れた旅人を救助する' },
];
const BADGE_COL = '#d8c48a';

// ===== 保存 =====
function loadBadges() {
  let a; try { a = JSON.parse(localStorage.getItem(BADGE_KEY)) || []; } catch (_) { a = []; }
  // 「いちばん上だけ残す」だった頃のデータを取り込む
  try {
    for (const [key, pre] of [[TITLE_KEY, 't'], [HERO_KEY, 'h']]) {
      const v = localStorage.getItem(key); if (v == null) continue;
      const r = parseInt(v, 10);
      if (r >= 0 && r < TITLES.length && !a.includes(pre + r)) a.push(pre + r);
      localStorage.setItem(BADGE_KEY, JSON.stringify(a)); localStorage.removeItem(key);
    }
  } catch (_) {}
  return a;
}
function saveBadges(a) { try { localStorage.setItem(BADGE_KEY, JSON.stringify(a)); } catch (_) {} }

// ===== 一覧（並び順＝タイトル画面の表示順） =====
const tierList = (pre, kind, what) => TITLES.map((t, i) => ({ id: pre + i, name: `${t.name}の${kind}`, col: t.col,
  note: `B${t.min}F${TITLES[i + 1] ? `〜${TITLES[i + 1].min - 1}F` : '以降'}で${what}` }));
const TITLE_GROUPS = [
  { name: '生還の称号', list: tierList('t', TRAVELER, '帰還する') },
  { name: '救助の称号', list: tierList('h', HERO, '救助する') },
  { name: 'いろいろな称号', list: BADGES.map(b => ({ ...b, col: BADGE_COL })) },
];
const ALL_TITLES = TITLE_GROUPS.flatMap(g => g.list);

// ===== 表示 =====
const badgeHtml = id => { const t = ALL_TITLES.find(x => x.id === id); return `<span class="ttl" style="color:${t.col}">${titleName(t)}</span>`; };
// 今回の結果で手に入った称号（画面に出す用）。結果画面を出す前に clearTitleGains() で空にする
let titleGains = [];
function clearTitleGains() { titleGains = []; }
const titleGainLine = () => titleGains.map(h => `<br>称号「${h}」を手に入れた！`).join('');

// ===== 手に入れる =====
// まだ持っていなければ保存（手に入ったら true）
function earnBadge(id) {
  const a = loadBadges();
  if (a.includes(id)) return false;
  a.push(id); saveBadges(a); titleGains.push(badgeHtml(id));
  return true;
}
function titleRankFor(fl) { let r = -1; TITLES.forEach((t, i) => { if (fl >= t.min) r = i; }); return r; }
const earnTier = (pre, fl) => { const r = titleRankFor(fl); if (r >= 0) earnBadge(pre + r); };
const earnReturnTitle = fl => earnTier('t', fl);   // 生還したとき（帰還した階）：○の旅人
const earnRescueTitle = fl => earnTier('h', fl);   // 救助したとき（救助した階）：○の勇者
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

// タイトル画面：持っている称号の一覧（まだのものは「？？？」と条件）
function renderTitles() {
  const own = loadBadges();
  document.getElementById('tBadgeCount').textContent = document.getElementById('tBadgeCount2').textContent = `${own.length}/${ALL_TITLES.length}`;
  document.getElementById('tBadges').innerHTML = TITLE_GROUPS.map(g =>
    `<li class="tgroup">${g.name}（${g.list.filter(t => own.includes(t.id)).length}/${g.list.length}）</li>` +
    g.list.map(t => own.includes(t.id)
      ? `<li>${badgeHtml(t.id)}<small>${t.note}</small></li>`
      : `<li class="muted">？？？<small>${t.note}</small></li>`).join('')).join('');
}

// 称号の画面（タイトル画面の「称号」ボタンで開く）
document.getElementById('openTitles').addEventListener('click', () => { renderTitles(); const el = document.getElementById('titlesScreen'); el.hidden = false; el.scrollTop = 0; });
document.getElementById('closeTitles').addEventListener('click', () => { document.getElementById('titlesScreen').hidden = true; });
