// Endless Rogue Dungeon — ストーリー：初回だけ流れるプロローグ
// 各ファイルは index.html の順に読み込まれ、トップレベルの宣言を共有する（ビルド不要）
//
// ・初めて起動したときだけ、タイトルの上に流す（スキップ可）
// ・タイトルの「プロローグを見る」で読み返せる

// ===== 見た記録（端末に保存） =====
const STORY_KEY = 'erd.story';   // { prologue: 見たか, boss: 初めてのボスの後の話を見たか }
let story = { prologue: false, boss: false };
try { const s = JSON.parse(localStorage.getItem(STORY_KEY)); if (s) { story.prologue = !!s.prologue; story.boss = !!s.boss; } } catch (_) {}
function saveStory() { try { localStorage.setItem(STORY_KEY, JSON.stringify(story)); } catch (_) {} }

// ===== 文章 =====
// hero：主人公の絵（'front' 正面で立つ／'back' 背中を向けて歩く）
const PROLOGUE = [
  { text: '今からはるか昔のこと' },
  { text: '人々は時に喧嘩をしながらも、\n平和に暮らしていました。' },
  { text: 'そんなある日、\n絶大な魔力を持つ魔神が現れ、\n人々を恐怖に陥れました。' },
  { text: '世界が滅ぶ。' },
  { text: '人々がそう思い始めた時。' },
  { text: 'どこからともなく現れた1人の魔女が、\n魔法の力で魔神を封じ込めました。' },
  { text: '魔女は人々に言いました。' },
  { text: '「混沌は、より深く、\n暗いものとなるだろう」' },
  { text: '「未来に希望を抱くなら\n私を求めなさい」' },
  { text: '「力を授けよう。\n私はいつまでも砂漠の中で待っている」' },
  { text: 'それから魔女は\n人々の前から姿を消しました。' },
  { text: 'そして数百年経った今。' },
  { text: '各地で新たな魔神の痕跡が\n見つかりつつあった。' },
];
// 初めてボスを倒して、大きなハートを拾ったとき
const BOSS_STORY = [
  { text: '旅人よ' },
  { text: '傷跡が痛むのなら\n私の腕で眠りなさい' },
];

// ===== 再生 =====
let storyPages = null, storyAt = 0, storyShownAt = 0, storyEnd = null, storyWasPaused = false;
function playStory(pages, onEnd, skipLabel = 'スキップ') {
  if (!pages.length) { if (onEnd) onEnd(); return; }
  storyPages = pages; storyAt = 0; storyEnd = onEnd || null;
  storyWasPaused = paused; paused = true; cancelWalk(); stopRepeat();
  const $ = id => document.getElementById(id);
  $('storySkip').hidden = pages.length < 2; $('storySkip').textContent = skipLabel;
  $('story').hidden = false;
  showStoryPage();
}
function showStoryPage() {
  const p = storyPages[storyAt], $ = id => document.getElementById(id);
  $('storyHead').hidden = !p.head; $('storyHead').textContent = p.head || '';
  $('storyText').textContent = p.text;
  $('storyHero').hidden = !p.hero; $('storyHero').className = `story-hero ${p.hero || ''}`;
  $('storyTap').textContent = storyAt < storyPages.length - 1 ? 'タップで次へ' : 'タップで閉じる';
  const inner = $('storyInner');                                  // フェードインをやり直す
  inner.classList.remove('fade'); void inner.offsetWidth; inner.classList.add('fade');
  storyShownAt = performance.now();
}
function nextStory() {
  if (!storyPages || performance.now() - storyShownAt < 350) return;   // 連打で読み飛ばさない
  if (++storyAt < storyPages.length) showStoryPage(); else endStory();
}
function endStory() {
  if (!storyPages) return;
  document.getElementById('story').hidden = true;
  storyPages = null; paused = storyWasPaused;
  const f = storyEnd; storyEnd = null; if (f) f();
}

// 初回起動のプロローグ（見終わるかスキップしたら、二度と自動では流れない）
function playPrologue() { playStory(PROLOGUE, () => { story.prologue = true; saveStory(); }); }
// タイトルの「プロローグを見る」
function replayStory() { playStory(PROLOGUE, null, '閉じる'); }

// 大きなハートを拾ったとき（player.js の pickUp から呼ぶ）。初めての1回だけ
function bossHeartStory() {
  if (story.boss || previewing) return;
  story.boss = true; saveStory();
  // ハートの演出（render.js）が終わってから流す。演出中も操作は止めない（そのまま階段を降りてもよい）
  setTimeout(() => { if (!dead && floor && document.getElementById('title').hidden) playStory(BOSS_STORY); }, MOVE_MS + HEART_ANIM_MS + 250);
}

// ===== 入力 =====
document.getElementById('story').addEventListener('click', e => { if (!e.target.closest('#storySkip')) nextStory(); });
document.getElementById('storySkip').addEventListener('click', endStory);
document.getElementById('openStory').addEventListener('click', replayStory);
window.addEventListener('keydown', e => {
  if (!storyPages) return;
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopImmediatePropagation(); nextStory(); }
  else if (e.key === 'Escape') { e.stopImmediatePropagation(); endStory(); }
}, true);
