// Endless Rogue Dungeon — 状態と乱数（シード）
// 各ファイルは index.html の順に読み込まれ、トップレベルの宣言を共有する（ビルド不要）

// ===== 状態 =====
let map, roomOf, rooms, seen, vis, player, enemies, items, turn, logs, floor, stairs, dead, seed, best, newRecord, paused = false;
let fx = []; // ダメージ表示

const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1)); // プレイ中の乱数（戦闘・徘徊）

// ===== シード付き乱数：マップ・階段・敵の初期配置はシード＋階数で決まる =====
function hashStr(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^ (h >>> 16)) >>> 0;
}
function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
let genRand = Math.random, bagRand = Math.random;
const grnd = (a, b) => a + Math.floor(genRand() * (b - a + 1));
const gshuffle = arr => { for (let i = arr.length - 1; i > 0; i--) { const j = grnd(0, i); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };
const normSeed = str => String(str).trim().toUpperCase().slice(0, 24);
const newSeed = () => { const c = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let r = ''; for (let i = 0; i < 6; i++) r += c[Math.floor(Math.random() * c.length)]; return r; };
const idx = (x, y) => y * W + x;
const inb = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
// ボス部屋の扉：開いているときは通れるが、遠距離攻撃（杖・技・敵の雷）は通らない。ボス部屋に入ると閉まる
let bossLocked = false;
const isDoor = (x, y) => inb(x, y) && map[y][x] === DOOR;
const walkable = (x, y) => inb(x, y) && (map[y][x] === FLOOR || (map[y][x] === DOOR && !bossLocked));
// 斜め移動は、角の両側が床のときだけ可能（シレン式の角抜け禁止）
const canStep = (x, y, dx, dy) =>
  walkable(x + dx, y + dy) && (dx === 0 || dy === 0 || (walkable(x + dx, y) && walkable(x, y + dy)));
const enemyAt = (x, y) => enemies.find(e => e.x === x && e.y === y);
const occupied = (x, y) => (player.x === x && player.y === y) || !!enemyAt(x, y);
const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
const DIRS = [[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1]];
const dirFromVec = (dx, dy) => DIRS[((Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) % 8) + 8) % 8];
