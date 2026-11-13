// Endless Rogue Dungeon — ストーリー：初回だけ流れるプロローグ
// 各ファイルは index.html の順に読み込まれ、トップレベルの宣言を共有する（ビルド不要）
//
// ・初めて起動したときだけ、タイトルの上に流す（スキップ可）
// ・タイトルの「プロローグを見る」で読み返せる

// ===== 見た記録（端末に保存） =====
const STORY_KEY = 'erd.story';   // { prologue: 見たか }
let story = { prologue: false };
try { const s = JSON.parse(localStorage.getItem(STORY_KEY)); if (s) story.prologue = !!s.prologue; } catch (_) {}
function saveStory() { try { localStorage.setItem(STORY_KEY, JSON.stringify(story)); } catch (_) {} }

// ===== 文章 =====
// hero：主人公の絵（'front' 正面で立つ／'back' 背中を向けて歩く）
const PROLOGUE = [
  { head: 'プロローグ', text: 'かつて、この世界は命にあふれていた。\n草は風にゆれ、川はきらめき、\n森は歌っていた。' },
  { text: 'ある日、大地に穴があいた。\n底の見えない、深い深い穴だった。' },
  { text: 'その日から、世界の命は少しずつ\n穴へと吸い込まれていった。\n花は色をなくし、川は細り、\n風は冷たくなっていった。' },
  { text: '穴に挑んだ者は数多い。\nけれど、その底を見た者はいない。' },
  { text: 'ある朝、ひとりの旅人が穴の前に立った。\n金色の髪に、青いリボン。\n青いマントが風にひるがえる。', hero: 'front' },
  { text: '「吸い込まれた命は、きっとこの下にある」\n\n「――取り戻しにいこう」', hero: 'back' },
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

// ===== 入力 =====
document.getElementById('story').addEventListener('click', e => { if (!e.target.closest('#storySkip')) nextStory(); });
document.getElementById('storySkip').addEventListener('click', endStory);
document.getElementById('openStory').addEventListener('click', replayStory);
window.addEventListener('keydown', e => {
  if (!storyPages) return;
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopImmediatePropagation(); nextStory(); }
  else if (e.key === 'Escape') { e.stopImmediatePropagation(); endStory(); }
}, true);
