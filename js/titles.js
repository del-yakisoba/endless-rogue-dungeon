// Endless Rogue Dungeon — 称号（倒れた階で決まる。いちばん深い称号を端末に保存）
// 各ファイルは index.html の順に読み込まれ、トップレベルの宣言を共有する（ビルド不要）
// 仮実装：倒れた階（死亡地点）が深いほど上の称号。10階以下で倒れたときは称号なし

const TITLE_KEY = 'erd.title';
const TITLES = [
  { min: 11,   name: '赤の勇者', col: '#e5534b' },
  { min: 100,  name: '橙の勇者', col: '#f0883e' },
  { min: 200,  name: '黄の勇者', col: '#e3c53c' },
  { min: 300,  name: '緑の勇者', col: '#57ab5a' },
  { min: 500,  name: '青の勇者', col: '#4a90e2' },
  { min: 800,  name: '藍の勇者', col: '#5a5fd6' },
  { min: 1000, name: '紫の勇者', col: '#b06ed8' },
];

// 倒れた階からもらえる称号の番号（なしは -1）
function titleRankFor(fl) { let r = -1; TITLES.forEach((t, i) => { if (fl >= t.min) r = i; }); return r; }
function loadTitleRank() { try { const r = parseInt(localStorage.getItem(TITLE_KEY), 10); return r >= 0 && r < TITLES.length ? r : -1; } catch (_) { return -1; } }
function saveTitleRank(r) { try { localStorage.setItem(TITLE_KEY, String(r)); } catch (_) {} }
const titleHtml = r => r < 0 ? '<span class="muted">なし</span>' : `<span class="ttl" style="color:${TITLES[r].col}">${TITLES[r].name}</span>`;

// 倒れたときに呼ぶ。今までより上の称号なら保存して、その番号を返す（変わらなければ -1）
let lastTitleGain = -1;
function earnTitle(fl) {
  const r = titleRankFor(fl);
  lastTitleGain = r > loadTitleRank() ? r : -1;
  if (lastTitleGain >= 0) saveTitleRank(lastTitleGain);
  return lastTitleGain;
}
// ゲームオーバー画面に出す一文
function titleLine(fl) {
  const r = titleRankFor(fl);
  if (r < 0) return '';
  return lastTitleGain >= 0 ? `<br>称号「${titleHtml(r)}」を手に入れた！` : `<br>称号「${titleHtml(r)}」に相当（獲得済みの称号 ${titleHtml(loadTitleRank())}）`;
}
