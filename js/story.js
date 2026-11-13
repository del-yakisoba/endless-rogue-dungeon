// Endless Rogue Dungeon — 軽いストーリー：初回だけ流れるプロローグと、新しいバイオームに着いたときの語り
// 各ファイルは index.html の順に読み込まれ、トップレベルの宣言を共有する（ビルド不要）
//
// ・プロローグ：初めて起動したときだけ、タイトルの上に流す（スキップ可）
// ・バイオームの語り：そのバイオームに初めて着いたときだけカードを出す。2回目以降はログに1行だけ
// ・タイトルの「物語を読む」で、プロローグとこれまでに見た語りを読み返せる

// ===== 見た記録（端末に保存） =====
const STORY_KEY = 'erd.story';   // { prologue: 見たか, seen: [見たバイオームの番号], loop: ループの語りを見たか }
let story = { prologue: false, seen: [], loop: false };
try { const s = JSON.parse(localStorage.getItem(STORY_KEY)); if (s) story = { ...story, ...s, seen: Array.isArray(s.seen) ? s.seen : [] }; } catch (_) {}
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
// バイオームの番号（tiles.js の BIOMES）ごと。草原はプロローグがあるので無し
const BIOME_STORY = [
  null,
  '木々はまだ深く茂っている。\nけれど奥へ進むほど、\n葉の色はくすんでいく。\n命は、たしかに下へ流れている。',
  '水が動きを止めている。\nよどんだ沼には、魚の影ひとつない。',
  '草は黄色く枯れ、\n木はまばらにしか立っていない。\n乾いた風が、マントを強く揺らした。',
  '足もとの草が、とうとう消えかけている。\n命の気配は、もうほとんどない。\nそれでも旅人は、まだ先を見ていた。',
  '空が見えなくなった。ここからは地の底。\n吸い込まれた命は、\nもっと深くへ落ちていったらしい。',
  '大地が燃えている。\n命を失った土が、最後の熱を\n吐き出しているようだった。',
  '削られ尽くした台地が、どこまでも続く。\nかつてここにも、\n緑の丘があったのだろうか。',
  '残っているのは岩だけ。\n音もなく、色もない。\nリボンの青だけが、やけにまぶしい。',
  '岩すら砕けて、砂になった。\n踏みしめるたび、\n足あとはすぐに消えていく。',
  '熱さえ失われた、白い世界。\nここが、命の果て。\n\n……けれど、底はまだ見えない。',
];
const LOOP_STORY = '見覚えのある洞窟に出た。\nけれど、ここは前よりずっと深い。\n\n穴に、終わりはない。\n旅人は、それでも降りていく。';
const biomePage = i => ({ head: BIOMES[i].name, text: BIOME_STORY[i] });
const loopPage = () => ({ head: '終わりなき穴', text: LOOP_STORY });

// ===== 再生 =====
let storyPages = null, storyAt = 0, storyShownAt = 0, storyEnd = null, storyWasPaused = false;
function playStory(pages, onEnd, skipLabel = 'スキップ') {
  if (!pages.length) { if (onEnd) onEnd(); return; }
  storyPages = pages; storyAt = 0; storyEnd = onEnd || null;
  storyWasPaused = paused; paused = true; cancelWalk(); stopRepeat();
  const $ = id => document.getElementById(id);
  $('storySkip').hidden = pages.length < 2; $('storySkip').textContent = skipLabel;
  $('story').classList.toggle('card', pages.length === 1);   // バイオームの語りは、うしろに階がうっすら見える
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
// タイトルの「物語を読む」：プロローグ＋これまでに見た語り
function replayStory() {
  const pages = [...PROLOGUE, ...story.seen.slice().sort((a, b) => a - b).filter(i => BIOME_STORY[i]).map(biomePage)];
  if (story.loop) pages.push(loopPage());
  playStory(pages, null, '閉じる');
}

// 階に降りたとき（game.js の enterFloor／setupBossFloor から呼ぶ）
function biomeStoryCheck() {
  if (floor <= 1 || biomeIndex(floor) === biomeIndex(floor - 1)) return;
  const i = biomeIndex(floor), looped = 1 + Math.floor((floor - 1) / 25) >= BIOMES.length;
  addLog(`景色が変わった。――${BIOMES[i].name}`);
  if (previewing) return;                                       // 救助の画面の確認中（rescue.js）
  let page = null;
  if (looped) { if (!story.loop) { story.loop = true; page = loopPage(); } }
  else if (BIOME_STORY[i] && !story.seen.includes(i)) { story.seen.push(i); page = biomePage(i); }
  if (!page) return;
  saveStory();
  playStory([page]);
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
