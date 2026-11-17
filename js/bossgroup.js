// Endless Rogue Dungeon — 影の群れ・二体の主（75F以降のボスの型）
// 各ファイルは index.html の順に読み込まれ、トップレベルの宣言を共有する（ビルド不要）
//
// どちらもボス（boss: true）を複数出す。全員を倒すと扉が開いて階段が出る（combat.js の killEnemy）
// 並びや数はシードと階数だけで決まる（救助で同じになるように）

// ===== 影の群れ =====
// そのバイオームの敵から2〜3種の形を選んで混ぜた、小さな影が4〜7体。合計でボス1体分くらいの強さ
// 陣形：corner＝部屋の四隅に散る／ring＝部屋の真ん中で輪になって待つ（入ると囲まれる）／pack＝奥に固まる
// 半分の回は「波」：半分だけ起きていて、残りは扉が閉まってから SWARM_WAVE_TURNS ターン後に起きる
const SWARM_MIN = 4, SWARM_MAX = 7, SWARM_WAVE_TURNS = 5;
const SWARM_FORMS = ['corner', 'ring', 'pack'];
const SWARM_HP = 1.1;                                     // 群れ全体のHP＝ボス1体分×これ
const swarmAtk = n => n <= 4 ? 0.8 : n <= 5 ? 0.72 : 0.62; // 数が少ないほど1体ずつ強い

function setupSwarm(br) {
  const r = mulberry32(hashStr(seed + '#' + floor + '#swarm'));
  const pick = (a, b) => a + Math.floor(r() * (b - a + 1));
  const tb = enemyTable(floor), pool = tb ? tb.pool.map(([id]) => id) : ['goblin', 'skel', 'golem'];
  const kinds = [];                                        // 混ぜる形（2〜3種、重なりなし）
  const nk = Math.min(pool.length, pick(2, 3));
  while (kinds.length < nk) { const id = pool[pick(0, pool.length - 1)]; if (!kinds.includes(id)) kinds.push(id); }
  const n = pick(SWARM_MIN, SWARM_MAX), form = SWARM_FORMS[pick(0, SWARM_FORMS.length - 1)], wave = r() < 0.5;
  const spots = swarmSpots(br, form, n);
  for (let i = 0; i < n; i++) {
    const t = enemyType(kinds[i % kinds.length]);
    const full = bossStats(t);
    const hp = Math.max(1, Math.round(full.hp * SWARM_HP / n)), atk = Math.max(1, Math.round(full.atk * swarmAtk(n)));
    const e = makeBossFrom(t, spots[i].x, spots[i].y, { hp, atk, name: shadowName(t.id), small: true });
    if (wave && i >= Math.ceil(n / 2)) e.waveLate = true;   // 遅れて起きる組
    enemies.push(giveEnemyGauge(e));
  }
  if (DEBUG) addLog(`（影の群れ：${n}体・${{ corner: '四隅', ring: '輪', pack: '奥に固まる' }[form]}${wave ? '・波あり' : ''}）`);
}
// 陣形ごとの位置。重ならないように、足りなければ近くの空いた床を探す
function swarmSpots(br, form, n) {
  const cx = br.x + Math.floor(br.w / 2), cy = br.y + Math.floor(br.h / 2), out = [];
  const want = [];
  if (form === 'corner') {
    const c = [[br.x + 2, br.y + 2], [br.x + br.w - 3, br.y + 2], [br.x + 2, br.y + br.h - 3], [br.x + br.w - 3, br.y + br.h - 3]];
    for (let i = 0; i < n; i++) { const [x, y] = c[i % 4]; want.push([x + (i >= 4 ? (x < cx ? 2 : -2) : 0), y]); }
  } else if (form === 'ring') {
    for (let i = 0; i < n; i++) { const a = Math.PI * 2 * i / n - Math.PI / 2; want.push([Math.round(cx + Math.cos(a) * 5), Math.round(cy - 1 + Math.sin(a) * 3.5)]); }
  } else {
    for (let i = 0; i < n; i++) want.push([cx - 2 + (i % 4) * 1 + (i >= 4 ? 1 : 0), br.y + 2 + Math.floor(i / 4)]);
  }
  for (const [x, y] of want) out.push(freeSpotNear(br, x, y, out));
  return out;
}
function freeSpotNear(br, x, y, taken) {
  const ok = (px, py) => px > br.x && py > br.y && px < br.x + br.w - 1 && py < br.y + br.h - 1 && plainFloor(px, py) && !occupied(px, py) && !taken.some(p => p.x === px && p.y === py);
  for (let d = 0; d < 6; d++) for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) if (ok(x + dx, y + dy)) return { x: x + dx, y: y + dy };
  return { x, y };
}

// ===== 二体の主 =====
// 相性のよい組み合わせの表からシードで選ぶ。2体とも魔神（魔法と技を使う）。1体ずつのHPは少し低め
const DUO_PAIRS = [
  ['turtle', 'archer'],    // 硬い前衛と、後ろから矢
  ['wolf', 'golem'],       // 速い敵と遅い敵
  ['ghost', 'wolf'],       // 壁をすり抜ける敵と、追いかけてくる敵
  ['treant', 'archer'],    // 足止めと、矢
  ['frog', 'leech'],       // 跳ねる敵と、吸う敵
  ['skel', 'ghost'],       // 剣と、混乱の声
  ['golem', 'bat'],        // 石の眼と、超音波
  ['leech', 'turtle'],     // 吸う敵と、硬い敵
];
const DUO_HP = 0.62, DUO_ATK = 0.9;
function setupDuo(br) {
  const r = mulberry32(hashStr(seed + '#' + floor + '#duo'));
  const pair = DUO_PAIRS[Math.floor(r() * DUO_PAIRS.length)];
  const cx = br.x + Math.floor(br.w / 2);
  pair.forEach((id, i) => {
    const t = enemyType(id), full = bossStats(t);
    const hp = Math.max(1, Math.round(full.hp * DUO_HP)), atk = Math.max(1, Math.round(full.atk * DUO_ATK));
    const p = freeSpotNear(br, cx + (i ? 3 : -3), br.y + 3, []);
    enemies.push(giveBossGauge(giveEnemyGauge(makeBossFrom(t, p.x, p.y, { hp, atk }))));
  });
  // 同じ名前になったら、形の名前を添えて見分けられるようにする
  const bs = enemies.filter(e => e.boss);
  if (bs.length === 2 && bs[0].name === bs[1].name) bs.forEach(e => { e.name = `${e.name}（${enemyType(e.id).name}）`; });
}

// 遅れて起きる組：扉が閉まってから SWARM_WAVE_TURNS ターン後に起きる（enemy.js の enemyTurn から）
function bossWaveCheck(e) {
  if (!e.waveLate || !bossLocked || !e.waveAt || turn < e.waveAt) return false;
  e.waveLate = false; e.awake = true;
  if (!bossWaveCheck.said || bossWaveCheck.said !== turn) { addLog('さらに影が目を覚ました！'); interrupt = true; bossWaveCheck.said = turn; }
  return true;
}
