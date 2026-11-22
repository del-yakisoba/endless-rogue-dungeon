// Endless Rogue Dungeon — 設定とデータ：キャラ・スキルツリー・技・敵・アイテム・装備
// 各ファイルは index.html の順に読み込まれ、トップレベルの宣言を共有する（ビルド不要）

// ===== 定数 =====
const W = 48, H = 36, WALL = 0, FLOOR = 1, DOOR = 2;
// 地形：水と溶岩は入れないが投擲物（杖・技の遠距離・敵の雷）と視界は通る。氷は乗ると滑る
const WATER = 3, LAVA = 4, ICE = 5;
const VIEW_TILES = 11;      // 画面の横に表示するマス数
const ENEMY_BASE = 4;       // 1階の敵の数（3階ごとに+1、最大9）
// 敵の湧き：一定ターンごとに、プレイヤーから見えない部屋に1体湧く。深い階ほど間隔が短い
const respawnTurns = f => Math.max(8, 40 - f);               // B1F 40ターン → B32F以降 8ターン
const respawnCap = f => Math.min(14, ENEMY_BASE + 4 + Math.floor(f / 3)); // フロアにいられる敵の上限
const CORRIDOR_VIEW = 2;    // 通路での視界（周囲何マス見えるか）
const WALK_MS = 90;         // 自動移動の1歩の間隔
const DEBUG = true;         // 本番では false（敵の数などを隠す）
const PLAYER = { maxHp: 30, atk: 5, def: 0 };
// 旅人（1人だけ）の初期能力。育て方はスキルツリーと持ち込みで決まる
const ADVENTURER = { maxHp: 35, atk: 5, def: 0, st: 50, mp: 50 };

// ===== ゴールド・帰還・ショップ =====
// 倒れたらその挑戦で拾ったゴールドは全損。帰還地点で「帰還」を選んだときだけ持ち帰れる
// ボス階は10階と25階ごと。ボスを倒すと階段が現れ、降りるときに帰還か旅を続けるかを選ぶ
const isReturnFloor = f => f === 10 || f % 25 === 0;
// ボス（型A：超強化モンスター）。その階で出る敵のうち一番新しい種類を強化する
const BOSS = { hp: 4, hpCut: 50, atk: 1.3, def: 2, hit: 0.9 };   // ボスのHP＝元の敵のHP×4から50引く
const bossGold = f => 30 + f * 8;                             // 倒したときに手に入るゴールド
const goldPile = (f, rng) => rng(5, 12) + f * 3;            // 床のゴールド1山の量
const goldPilesPerFloor = rng => rng(1, 3);
const KILL_GOLD_RATE = 0.3;                                   // 敵を倒したときにゴールドを落とす確率
// 潜る直前に買える持ち込み品と初期SP
const BLAST_DMG = 30;                                         // 爆発の巻物のダメージ（階数で伸びない。中盤から決め手でなくなる）
const SHOP_ITEMS = [
  { id: 'herb', price: 40 }, { id: 'potion', price: 150 }, { id: 'cure', price: 100 }, { id: 'ether', price: 80 },
  { id: 'blast', price: 120 }, { id: 'warp', price: 80 },
  { id: 'book', price: 300, note: '技はランダム' },
  { id: 'stick', price: 60 }, { id: 'sword', price: 160 }, { id: 'wshield', price: 120 }, { id: 'lbody', price: 120 },
];
const SHOP_SP_MAX = 10;                                       // 1回の挑戦で買える初期SP
const spPrice = n => 500 * 2 ** n;                            // n＝すでに買った数（500, 1000, 2000, 4000, 8000）
// 魔女の灯火：ボスを倒すと出る青い炎。持ち物に入れず、触れた瞬間にHP・ST・MPを全快（player.js の pickUp）。中の名前は heart のまま
const HEART = { id: 'heart', icon: 'heart', col: 'heal', name: '魔女の灯火' };
const BANK_KEY = 'erd.gold', CART_KEY = 'erd.cart', LAST_SEED_KEY = 'erd.lastSeed';
// ===== スキルツリー =====
// 各系統は5段。3段目と5段目は二択（opt: 'A'/'B'、片方を取るともう片方は取れない）
// max＝ランク上限（Infinity は上限なし）。wip＝状態異常など未実装の仕組みが必要（準備中）。active＝手動発動
// 次のランクに必要なSP＝今のランク＋1。段は「その系統に使ったSPの合計」がTIER_SPに達し、上の段を1つ以上取ると開く
const TIER_SP = [0, 3, 6, 10, 15];
const INF = Infinity;
const N = (id, tier, name, desc, max, extra = {}) => ({ id, tier, name, desc, max, ...extra });
const SKILLS = {
  warrior: [
    { name: '剛力', nodes: [
      N('w_str1', 1, '剛力', '攻撃+4%', INF),
      N('w_str2', 2, '会心', '5%でダメージ1.5倍', 5),
      N('w_str3a', 3, '薙ぎ払い', '通常攻撃が、正面の左右の敵にも30%のダメージ（ランクごと+10%）', 5, { opt: 'A' }),
      N('w_str3b', 3, '一点突破', '通常攻撃と物理の技のダメージ+10%', 5, { opt: 'B' }),
      N('w_str4', 4, '武器の達人', '装備中の武器の攻撃+1', INF),
      N('w_str5a', 5, '連撃', '通常攻撃が10%で2回攻撃になる', 5, { opt: 'A' }),
      N('w_str5b', 5, '破壊者', '通常攻撃と物理の技が、敵の防御を15%無視', 6, { opt: 'B' }) ] },
    { name: '鉄壁', nodes: [
      N('w_def1', 1, '鉄壁', '防御+2', INF),
      N('w_def2', 2, '頑丈', '防具の耐久が10%で減らない', 5),
      N('w_def3a', 3, '盾の心得', '盾を装備中、敵の攻撃を5%で完全に防ぐ', 5, { opt: 'A' }),
      N('w_def3b', 3, '重装', '装備中の防具1部位ごとに防御+0.5（端数切り捨て）', 3, { opt: 'B' }),
      N('w_def4', 4, '不屈', '各階1回、HP1で踏みとどまる（ランクごとに回数+1）', 3),
      N('w_def5a', 5, '反撃', '攻撃を受けるたび10%で、攻撃力の半分でやり返す', 5, { opt: 'A' }),
      N('w_def5b', 5, '要塞', '足踏みすると、次に受けるダメージ-20%', 3, { opt: 'B' }) ] },
    { name: '闘気', nodes: [
      N('w_fur1', 1, '血の渇き', '敵を倒すとHP+3', 5),
      N('w_fur2', 2, '背水', 'HP30%以下のとき与えるダメージ+15%', 5),
      N('w_fur3a', 3, '狂化', '失ったHP10%ごとに攻撃+2%', 5, { opt: 'A' }),
      N('w_fur3b', 3, '闘魂', '攻撃を受けると、次の攻撃+10%（重ならない）', 5, { opt: 'B' }),
      N('w_fur4', 4, '捨て身', '防御が半分になる代わりに攻撃+10%', 3),
      N('w_fur5a', 5, '鬼神', 'HP50%以下のとき、10%で2回行動', 5, { opt: 'A' }),
      N('w_fur5b', 5, '不死鳥', '1回の挑戦で1度だけ、倒れてもHP50%で復活', 1, { opt: 'B' }) ] },
    { name: '戦技', nodes: [
      N('w_tec1', 1, '手入れ', '武器の耐久が10%で減らない', 5),
      N('w_tec2', 2, '修理術', '階を降りるたび、装備中の全部位の耐久+2', 5),
      N('w_tec3a', 3, '盾殴り', '盾の防御の25%を攻撃に加える', 4, { opt: 'A' }),
      N('w_tec3b', 3, '両手持ち', '盾なしのとき、武器の攻撃+20%', 5, { opt: 'B' }),
      N('w_tec4', 4, '剥ぎ取り', '敵が落とす装備の耐久+20%', 5),
      N('w_tec5a', 5, '武器破壊', '攻撃した敵の装備の耐久をさらに-1', 3, { opt: 'A' }),
      N('w_tec5b', 5, '戦利品', '装備している敵を倒すと、10%で装備をもう1つ落とす', 5, { opt: 'B' }) ] },
    { name: '威圧', nodes: [
      N('w_int1', 1, '威圧', '隣の敵の命中率-5%', 5),
      N('w_int2', 2, '圧倒', 'HP30%以下の敵へのダメージ+15%', 5),
      N('w_int3a', 3, '雄叫び', '階に降りたとき、見えている敵を40%で足止め（0〜2ターン。ランクごとに確率+30%）', 3, { opt: 'A' }),
      N('w_int3b', 3, '挑発', '敵を倒したときの経験値+10%', 5, { opt: 'B' }),
      N('w_int4', 4, '王者の風格', '見えている敵の攻撃-4%', 5),
      N('w_int5a', 5, '一喝', '手動で発動（技パネルから）。隣の敵全員を1マス押し返し、1ターン動けなくする（クールタイム20ターン、ランクごと-3）', 3, { opt: 'A', active: true }),
      N('w_int5b', 5, '恐怖', '攻撃した敵が10%で3ターン恐怖状態になって逃げる', 5, { opt: 'B' }) ] },
  ],
  mage: [
    { name: '魔力', nodes: [
      N('m_mp1', 1, '節約', '魔法を使っても5%で魔力が減らない', 8),
      N('m_mp2', 2, '増幅', '巻物の効果+20%（いまは爆発の巻物のダメージ）', 5),
      N('m_mp3a', 3, '命を削る', '魔力が足りなくてもHPを使って魔法を使える（消費HP5、ランクごと-1）', 3, { opt: 'A' }),
      N('m_mp3b', 3, '魔力の泉', '階を降りるたび、魔力がランク×5回復', 3, { opt: 'B' }),
      N('m_mp4', 4, '巻物の達人', '巻物を10%で読んでも消えない', 4),
      N('m_mp5a', 5, '魔力暴走', '魔法や巻物の効果が10%でもう一度発動', 5, { opt: 'A' }),
      N('m_mp5b', 5, '秘術', '魔力の自然回復が早くなる（5ターンに1→ランクごとに1ターン短く、最短2ターン）', 5, { opt: 'B' }) ] },
    { name: '護身', nodes: [
      N('m_gd1', 1, '護身', '受けるダメージ-3%', 5),
      N('m_gd2', 2, '見切り', '敵の攻撃と雷を3%でかわす', 8),
      N('m_gd3a', 3, '反発', '攻撃してきた隣の敵を20%で1マス押し返す', 5, { opt: 'A' }),
      N('m_gd3b', 3, '障壁', '各階の最初の1回、受けるダメージが0（ランクごと+1回）', 3, { opt: 'B' }),
      N('m_gd4', 4, '緊急転移', 'HP25%以下で攻撃を受けると、10%で部屋のどこかへワープ', 5),
      N('m_gd5a', 5, '鏡の守り', '敵の雷を10%で跳ね返す', 5, { opt: 'A' }),
      N('m_gd5b', 5, '生命変換', '魔法を使うとHP+3', 5, { opt: 'B' }) ] },
    { name: '呪術', nodes: [
      N('m_cu1', 1, '弱体', '魔法が当たった敵の攻撃-5%（その階の間）', 5),
      N('m_cu2', 2, '鈍化', '魔法が当たった敵が10%で鈍足になる（動ける→動けない×2回）', 5),
      N('m_cu3a', 3, '混乱', '魔法が当たった敵が10%で3〜5ターン混乱する', 5, { opt: 'A' }),
      N('m_cu3b', 3, '吸収', '魔法で与えたダメージの5%分HPを回復', 5, { opt: 'B' }),
      N('m_cu4', 4, '呪いの目', '見えている敵の防御-1', 5),
      N('m_cu5a', 5, '石化', '魔法が当たった敵が2%で石になって倒れる（経験値なし。ボスには効かない）', 5, { opt: 'A' }),
      N('m_cu5b', 5, '死の宣告', 'HP20%以下の敵に魔法が当たると倒す', 1, { opt: 'B' }) ] },
    { name: '時空', nodes: [
      N('m_tm1', 1, '時の砂', '魔法を使っても5%でターンが進まない', 5),
      N('m_tm2', 2, '予知', '雷を撃ってきそうな敵が、オレンジの枠で分かる', 1),
      N('m_tm3a', 3, '加速', '階に降りて最初の3ターンは2回行動（ランクごと+2ターン）', 3, { opt: 'A' }),
      N('m_tm3b', 3, '停滞', '足踏みするたび5%で、見えている敵が1ターン止まる', 5, { opt: 'B' }),
      N('m_tm4', 4, '延命', '各階1回、HP1で踏みとどまる', 1),
      N('m_tm5a', 5, '時間停止', '手動で発動（技パネルから）。見えている敵が2ターン止まる（クールタイム60ターン、ランクごと-10ターン）', 3, { opt: 'A', active: true }),
      N('m_tm5b', 5, '巻き戻し', '倒れたとき、その階に降りた直後まで戻る（1回の挑戦で1度）', 1, { opt: 'B' }) ] },
  ],
  // 属性魔法：各系統の1段目で、その属性の魔法を覚える（MP制。spells.js）
  element: [
    { name: '魔弾', nodes: [
      N('e_mb1', 1, '魔弾', '魔法「魔力弾」を覚える（MP5・射程5、属性なしで弱点も耐性もない）。ランクごとに魔力弾のダメージ+12（基本ダメージに足す）', INF),
      N('e_mb2', 2, '集中', '魔力弾の消費MP-1', 2),
      N('e_mb3a', 3, '貫通弾', '魔力弾が敵を貫く（2体目以降は範囲攻撃）', 1, { opt: 'A' }),
      N('e_mb3b', 3, '遠当て', '魔力弾の射程+2（ランクごと）', 2, { opt: 'B' }),
      N('e_mb4', 4, '連射', '15%で魔力弾がもう1発（ランクごと+5%）', 3),
      N('e_mb5a', 5, '拡散', '魔力弾が当たった敵の周り8マスにも50%（範囲攻撃）', 1, { opt: 'A' }),
      N('e_mb5b', 5, '狙い撃ち', 'HPが減っていない敵への魔力弾+30%（ランクごと+10%）', 3, { opt: 'B' }) ] },
    { name: '雷術', nodes: [
      N('m_th1', 1, '雷術', '魔法「雷」を覚える（MP10・射程10マス、向いた方向のいちばん近い敵に雷）。ランクごとに雷のダメージ+12（基本ダメージに足す）', INF),
      N('m_th2', 2, '充填', '雷の消費MP-1', 2),
      N('m_th3a', 3, '貫く雷', '雷が敵を貫通し、2体目以降に70%（ランクごと+10%）', 3, { opt: 'A' }),
      N('m_th3b', 3, '連鎖雷', '当たった敵の隣の敵にも30%（ランクごと+10%）', 5, { opt: 'B' }),
      N('m_th4', 4, '射程', '雷の届く距離+2マス', 3),
      N('m_th5a', 5, '落雷', '雷を放つたび10%で、見えている別の敵にも雷が落ちる', 5, { opt: 'A' }),
      N('m_th5b', 5, '極大雷', '魔力が足りれば2倍使い、雷のダメージ2倍（ランクごと+20%）', 3, { opt: 'B' }) ] },
    { name: '火術', nodes: [
      N('e_fi1', 1, '火術', '魔法「火球」を覚える（MP10・射程6、当たった敵を3ターン燃焼させる）。ランクごとに火の魔法のダメージ+12（基本ダメージに足す）', INF),
      N('e_fi2', 2, '火加減', '火球の消費MP-1', 2),
      N('e_fi3a', 3, '爆炎', '火球が当たった敵の周り8マスにも40%（ランクごと+10%）', 3, { opt: 'A' }),
      N('e_fi3b', 3, '業火', '燃焼のターン+1（ランクごと）', 3, { opt: 'B' }),
      N('e_fi4', 4, '延焼', '燃焼のダメージ+10%（ランクごと。基本は毎ターン火球のダメージの25%）', 3),
      N('e_fi5a', 5, '火柱', '火球が敵を貫いて射程の端まで届く（2体目以降は範囲攻撃）', 1, { opt: 'A' }),
      N('e_fi5b', 5, '焦熱', '燃えている敵への火の魔法のダメージ+30%（ランクごと+10%）', 3, { opt: 'B' }) ] },
    { name: '氷術', nodes: [
      N('e_ic1', 1, '氷術', '魔法「氷の矢」を覚える（MP10・射程6、25%で凍結＝1〜2ターン動けない。ボスは半分）。ランクごとに氷の魔法のダメージ+12（基本ダメージに足す）', INF),
      N('e_ic2', 2, '冷気', '凍結の確率+10%（ランクごと）', 3),
      N('e_ic3a', 3, '氷柱', '氷の矢が敵を貫く（2体目以降は範囲攻撃）', 1, { opt: 'A' }),
      N('e_ic3b', 3, '霜', '氷の矢が当たった敵が30%で鈍足になる（ランクごと+10%）', 3, { opt: 'B' }),
      N('e_ic4', 4, '凍てつく', '凍結が1ターン長く続く（ランクごと）', 2),
      N('e_ic5a', 5, '吹雪', '氷の矢を放つと、周り8マスの敵にも50%と凍結の判定（範囲攻撃）', 1, { opt: 'A' }),
      N('e_ic5b', 5, '砕氷', '凍っている敵への氷の魔法のダメージ2倍（凍結は解ける）', 1, { opt: 'B' }) ] },
    { name: '水術', nodes: [
      N('e_wa1', 1, '水術', '魔法「水流」を覚える（MP8・射程5、一直線の敵すべてを2マス押し流し、5ターン濡らす。濡れた敵は雷のダメージ1.5倍）。ランクごとに水の魔法のダメージ+12（基本ダメージに足す）', INF),
      N('e_wa2', 2, '激流', '押し流す距離+1（ランクごと）', 2),
      N('e_wa3a', 3, '水圧', '押し流されて壁や敵にぶつかった敵に、さらに25%のダメージ（ランクごと）', 3, { opt: 'A' }),
      N('e_wa3b', 3, '癒しの水', '水流を使うと、最大HPの3%回復（ランクごと）', 3, { opt: 'B' }),
      N('e_wa4', 4, '水浸し', '濡れのターン+3、濡れた敵への雷+25%（ランクごと）', 2),
      N('e_wa5a', 5, '津波', '水流を使うと、周り8マスの敵もすべて押し流す（範囲攻撃）', 1, { opt: 'A' }),
      N('e_wa5b', 5, '渦潮', '水流が当たった敵が10%で1〜2ターン足止め（ランクごと）', 3, { opt: 'B' }) ] },
    { name: '風術', nodes: [
      N('e_wi1', 1, '風術', '魔法「旋風」を覚える（MP12・周囲2マスの敵すべてに範囲攻撃、1マス吹き飛ばす）。ランクごとに風の魔法のダメージ+12（基本ダメージに足す）', INF),
      N('e_wi2', 2, '追い風', '旋風の消費MP-1', 2),
      N('e_wi3a', 3, '竜巻', '旋風の範囲+1マス（周囲3マス）', 1, { opt: 'A' }),
      N('e_wi3b', 3, '鎌風', '旋風のダメージ+15%（ランクごと）', 3, { opt: 'B' }),
      N('e_wi4', 4, '天空', '飛ぶ敵への風の魔法のダメージ+50%（ランクごと）', 2),
      N('e_wi5a', 5, '暴風', '吹き飛ばす距離+1。壁や敵にぶつかると1ターン足止め', 1, { opt: 'A' }),
      N('e_wi5b', 5, '真空', '範囲攻撃に強い敵にも旋風が全部通り、吹き飛ばせる', 1, { opt: 'B' }) ] },
    { name: '岩術', nodes: [
      N('e_ro1', 1, '岩術', '魔法「岩石落とし」を覚える（MP12・射程4、最初の敵に大きなダメージ）。ランクごとに岩の魔法のダメージ+12（基本ダメージに足す）', INF),
      N('e_ro2', 2, '岩砕き', '当たった敵の防具の耐久-2（ランクごと）', 3),
      N('e_ro3a', 3, '落石', '当たった敵の周り8マスにも30%（ランクごと+10%。範囲攻撃）', 3, { opt: 'A' }),
      N('e_ro3b', 3, '岩の守り', '岩石落としを使うと、次に受けるダメージ-15%（ランクごと）', 3, { opt: 'B' }),
      N('e_ro4', 4, '衝撃', '当たった敵が30%で1ターン足止め（ランクごと+10%）', 3),
      N('e_ro5a', 5, '隕石', '岩石落としの射程+3、ダメージ+30%', 1, { opt: 'A' }),
      N('e_ro5b', 5, '石化の呪い', '当たった敵が5%で石になって倒れる（ランクごと+3%。経験値なし。ボスには効かない）', 3, { opt: 'B' }) ] },
    { name: '木術', nodes: [
      N('e_wo1', 1, '木術', '魔法「茨」を覚える（MP10・射程5、与えたダメージの20%を吸収、20%で根が絡んで足止め）。ランクごとに木の魔法のダメージ+12（基本ダメージに足す）', INF),
      N('e_wo2', 2, '生命樹', '吸収の割合+10%（ランクごと）', 3),
      N('e_wo3a', 3, '茨の鞭', '当たった敵の隣の敵1体にも70%（ランクごと+10%。範囲攻撃）', 3, { opt: 'A' }),
      N('e_wo3b', 3, '根縛り', '足止めの確率+15%（ランクごと）', 3, { opt: 'B' }),
      N('e_wo4', 4, '森の加護', '森林・沼地では木の魔法のダメージ+30%', 1),
      N('e_wo5a', 5, '毒の棘', '茨が当たった敵が30%で毒になる（ランクごと+10%）', 3, { opt: 'A' }),
      N('e_wo5b', 5, '再生', '茨を使うたび、最大HPの2%回復（ランクごと+1%）', 3, { opt: 'B' }) ] },
  ],
  common: [
    { name: '探索', common: true, nodes: [
      N('c_ex2', 1, '宝探し', 'その階のアイテム数+1', 3),
      N('c_ex4', 2, '気配察知', '視界の外の敵が、周囲3マス分ミニマップに表示される', 5),
      N('c_ex3a', 3, '収納上手', '持ち物の上限+2', 4, { opt: 'A' }),
      N('c_ex3b', 3, '目利き', '拾う装備の補正値+1', 3, { opt: 'B' }),
      N('c_ex1', 4, '地図読み', 'アイテムの位置がミニマップに表示される', 1),
      N('c_ex5a', 5, '掘り出し物', '補正値+2以上の装備が出る確率+10%', 5, { opt: 'A' }),
      N('c_ex5b', 5, '近道', '階段の位置がミニマップに表示される', 1, { opt: 'B' }) ] },
    { name: '生存', common: true, nodes: [
      N('c_sv1', 1, '頑健', '最大HP+4', INF),
      N('c_sv2', 2, '自然治癒', '自然回復の量+1', 5),
      N('c_sv3a', 3, '薬師', '薬草・回復の薬の回復量+20%', 5, { opt: 'A' }),
      N('c_sv3b', 3, '粘り', 'HP10%以下のとき、受けるダメージ-10%', 5, { opt: 'B' }),
      N('c_sv4', 4, '鍛冶の心得', '装備の耐久が残り5になると、一度だけ10回復する（ランクの数だけ）', 3),
      N('c_sv5a', 5, '経験豊富', '得られる経験値+10%', 5, { opt: 'A' }),
      N('c_sv5b', 5, '再起', '1回の挑戦で1度だけ、倒れてもHP30%で立ち上がる', 1, { opt: 'B' }) ] },
    { name: '耐性', common: true, nodes: [
      N('c_rs1', 1, '心頭滅却', '状態異常にかかる確率-3%', 5),
      N('c_rs2', 2, '早期回復', '状態異常の続くターン-1（鈍足は「動けない」が1回減る）', 3),
      N('c_rs3a', 3, '不動', '足止め・鈍足にかかる確率-15%', 4, { opt: 'A' }),
      N('c_rs3b', 3, '明鏡止水', '混乱にかかる確率-15%', 4, { opt: 'B' }),
      N('c_rs4', 4, '浄化', '状態異常になっても、5%ですぐ治る', 5),
      N('c_rs5a', 5, '石の心', '石化にかかる確率-15%。石化しても1ターンで治る', 4, { opt: 'A' }),
      N('c_rs5b', 5, '反射', '状態異常をかけてきた敵に、10%で同じ状態異常を返す', 5, { opt: 'B' }) ] },
    // 罠はB51F（50階のボスの後）から出る（events.js）
    { name: '罠', common: true, nodes: [
      N('c_tr1', 1, '罠察知', '周囲1マスの罠が見える（ランクごと+1マス）', 3),
      N('c_tr2', 2, '身のこなし', '罠を踏んでも10%で作動しない（ランクごと+10%）', 5),
      N('c_tr3a', 3, '罠外し', '見つけた罠に向かって攻撃すると、50%で罠を外す（ランクごと+10%）', 4, { opt: 'A' }),
      N('c_tr3b', 3, '受け身', '罠のダメージ（落とし穴・地雷・毒矢）-20%（ランクごと）', 4, { opt: 'B' }),
      N('c_tr4', 4, '罠の勘', '階に降りたとき、罠を1つ見つける（ランクの数だけ）', 3),
      N('c_tr5a', 5, '罠使い', '見つけた罠を敵が踏むと作動する（召喚の罠を除く。飛ぶ敵・すり抜ける敵は踏まない）', 1, { opt: 'A' }),
      N('c_tr5b', 5, '見透かし', '部屋に入ると、その部屋の罠がすべて見える', 1, { opt: 'B' }) ] },
  ],
};
// ===== 技（通常攻撃より少し強い特殊攻撃） =====
// 物理の技はスタミナ、魔法の技は魔力を消費。どちらも自然回復はしない（階を降りると最大値の1割回復）
// 覚えられるのは4つまで。技の書を読んで覚える。phys＝敵の防御で軽減、magic＝防御を無視
const TECH_MAX = 4;          // 技と魔法を合わせた枠（技の書の技＋スキルで覚えた魔法で4つまで）
const TECHS = {
  // 物理の技はスタミナ、魔法の技は魔力を使う（後で1つのゲージに統合するかもしれない）
  smash:  { name: '強打',     cost: 10, kind: 'phys',  aim: true,  desc: '正面の敵に1.6倍のダメージ' },
  rush:   { name: '突進',     cost: 13, kind: 'phys',  aim: true,  desc: '最大2マス踏み込んでから、正面の敵に1.3倍のダメージ' },
  thrust: { name: '二段突き', cost: 13, kind: 'phys',  aim: true,  desc: '正面とその奥の敵に1.2倍のダメージ' },
  spin:   { name: '回転斬り', cost: 17, kind: 'phys',  aim: false, desc: '周囲8マスの敵すべてに1.0倍のダメージ' },
  bolt:   { name: '魔力弾',   cost: 5, kind: 'magic', aim: true,  desc: '直線5マスの最初の敵に1.4倍のダメージ。防御を無視' },
  blade:  { name: '斬撃',     cost: 13, kind: 'phys',  aim: true,  desc: '直線3マスの敵すべてに1.0倍のダメージ' },
  wave:   { name: '衝撃波',   cost: 17, kind: 'phys',  aim: false, desc: '周囲8マスの敵に0.9倍のダメージを与え、1マス押し返す' },
  trip:   { name: '足払い',   cost: 10, kind: 'phys',  aim: true,  desc: '正面の敵に0.8倍のダメージ。1〜2ターン足止め' },
  helm:   { name: '兜割り',   cost: 12, kind: 'phys',  aim: true,  desc: '正面の敵に1.4倍のダメージ。敵の防御を50%無視（硬い敵に強い）' },
  flurry: { name: '乱れ突き', cost: 14, kind: 'phys',  aim: true,  desc: '正面の敵に0.5倍のダメージを3回（1回ずつ防御で減る）' },
  slam:   { name: 'ぶちかまし', cost: 13, kind: 'phys', aim: true, desc: '正面の敵に0.8倍のダメージを与え、3マス吹き飛ばす。壁や敵にぶつかると、さらに0.4倍' },
  knife:  { name: '投げナイフ', cost: 8, kind: 'phys', aim: true,  desc: '直線4マスの最初の敵に0.9倍のダメージ' },
  leap:   { name: '飛び退き斬り', cost: 10, kind: 'phys', aim: true, desc: '正面の敵に1.0倍のダメージを与えてから、1マス後ろに下がる' },
  desperate: { name: '渾身の一撃', cost: 15, kind: 'phys', aim: true, desc: '正面の敵に1.0倍のダメージ。HPが減っているほど強くなる（HP1で2.5倍）' },
  reckless:  { name: '捨て身',   cost: 12, kind: 'phys', aim: true, desc: '正面の敵に2.0倍のダメージ。自分も最大HPの5%のダメージ（HPは1残る）' },
};
const TECH_IDS = Object.keys(TECHS).filter(id => id !== 'bolt');   // 技の書で覚えられる技（魔力弾はスキル「魔弾」で覚える魔法。spells.js）
// 属性魔法（雷・火・氷・水・風・岩・木）は spells.js で TECHS に足す（技の書では覚えない）
const REGEN_TURNS = 4;      // 何ターンごとにHPが1回復するか
// 敵の種類。from＝出現し始める階。草原（〜10F）では出現済みの新しい3種から、森林より先は ENEMY_BY_BIOME の表から選ばれる
const ENEMY_TYPES = [
  { id: 'slime',  name: 'スライム', from: 1, hp: 8,  atk: 3, def: 0, hit: 0.85, gear: 'acc' }, // アクセサリーだけ装備する
  { id: 'bat',    name: 'コウモリ', from: 2, hp: 6,  atk: 3, def: 0, hit: 0.80, erratic: true, fly: true }, // ふらふら動く。飛ぶので水・溶岩の上も行ける
  { id: 'goblin', name: 'ゴブリン', from: 3, hp: 14, atk: 5, def: 1, hit: 0.85, gear: 'all', uses: ['herb', 'potion', 'ether'], bagMax: 2, start: ['herb', 0.3] }, // 全部位を装備し、HPが減ると薬草などで回復する
  { id: 'skel',   name: '骸骨兵',   from: 5, hp: 20, atk: 6, def: 2, hit: 0.85, gear: 'all', uses: ['ether'], bagMax: 2, zapRate: 0.3 }, // 3割は雷の魔法を離れた位置から撃つ（MPを使う。enemy.js）
  { id: 'golem',  name: 'ゴーレム', from: 8, hp: 34, atk: 9, def: 3, hit: 0.90, slow: true }, // 2ターンに1回行動
  // 森林（B11-25F）
  { id: 'wolf',   name: '狼',         from: 11, hp: 11, atk: 5, def: 1, hit: 0.85, fast: true, pack: true },   // 追うときは1ターンに2マス。2〜3匹の群れで出る（攻撃は1回）
  { id: 'treant', name: '木の精',     from: 11, hp: 30, atk: 8, def: 3, hit: 0.85, mimic: true },             // 木に化けて動かない。隣に来るか、傷つけられると動き出す
  { id: 'archer', name: 'ゴブリン弓兵', from: 11, hp: 12, atk: 5, def: 1, hit: 0.85, shoot: 3 },              // 2〜3マス先から矢を撃つ。隣に来られると下がる
  // 沼地（B26-50F）
  { id: 'frog',   name: '毒ガエル',   from: 26, hp: 15, atk: 6, def: 1, hit: 0.85, hop: true, swim: true },   // 1ターンおきに2マス跳ぶ。水の中も泳げる
  { id: 'leech',  name: 'ヒル',       from: 26, hp: 18, atk: 5, def: 1, hit: 0.90, drain: 0.5 },              // 与えたダメージの半分だけHPが回復する
  { id: 'ghost',  name: '沼の亡霊',   from: 26, hp: 14, atk: 6, def: 0, hit: 0.85, phase: true },             // 壁をすり抜ける。壁の中にいる間は攻撃しないし、されない
  // サバンナ（B51-75F）
  { id: 'raiju',  name: '雷獣',       from: 51, hp: 16, atk: 6, def: 1, hit: 0.85, fast: true },                 // 追うときは1ターンに2マス（狼と同じ）。牙で痺れさせる
  { id: 'raicho', name: '雷鳥',       from: 51, hp: 12, atk: 6, def: 0, hit: 0.85, fly: true, shoot: 4, shotName: '雷撃', shotSfx: 'zap', shotEl: 'thunder' },   // 飛ぶ。2〜4マス先から雷を撃ち、隣に来られると下がる
  { id: 'turtle', name: '鎧亀',       from: 26, hp: 22, atk: 6, def: 4, hit: 0.85, aoeRes: 0.75 },             // 甲羅で範囲攻撃（回転斬り・爆発の巻物など）のダメージを1/4にし、押し返されない（events.js）
];
// 敵の属性：weak＝弱点（魔法のダメージ1.5倍）、resist＝耐性（0.5倍）。魔力弾は属性なし。ボスも同じ（spells.js）
const ENEMY_ELEM = {
  slime:  { weak: ['thunder'],        resist: ['water'] },
  bat:    { weak: ['thunder', 'rock'], resist: ['wind'] },
  goblin: { weak: ['fire'],           resist: [] },
  skel:   { weak: ['rock'],           resist: ['ice', 'water'] },
  golem:  { weak: ['water', 'wood'],  resist: ['thunder', 'rock'] },
  wolf:   { weak: ['fire'],           resist: ['ice'] },
  treant: { weak: ['fire'],           resist: ['water', 'wood'] },
  archer: { weak: ['thunder'],        resist: [] },
  frog:   { weak: ['ice'],            resist: ['water'] },
  leech:  { weak: ['fire'],           resist: ['water'] },
  ghost:  { weak: ['thunder', 'fire'], resist: ['rock', 'wood'] },
  turtle: { weak: ['thunder'],        resist: ['rock', 'water'] },
  raiju:  { weak: ['rock'],           resist: ['thunder'] },
  raicho: { weak: ['rock'],           resist: ['thunder', 'wind'] },
};
const ELEM_WEAK = 1.5, ELEM_RESIST = 0.5;
// バイオームごとの出る敵（tiles.js の BIOMES と同じ順）。pool＝[種類, 出やすさ]、boss＝ボス階のボス。null は草原の決め方（from の新しい3種）
const ENEMY_BY_BIOME = [
  null,                                                                                                             // 草原
  { pool: [['wolf', 1], ['archer', 3], ['treant', 2], ['skel', 1], ['golem', 1]], boss: 'wolf' },                  // 森林
  { pool: [['frog', 3], ['leech', 3], ['ghost', 3], ['turtle', 2], ['archer', 1], ['treant', 1]], boss: 'frog' },                  // 沼地
  { pool: [['raiju', 3], ['raicho', 3], ['wolf', 2], ['archer', 1], ['golem', 1], ['goblin', 1]], boss: 'raiju' },                 // サバンナ
];
// まだ専用の敵がいないバイオーム（荒野〜）：これまでの敵から満遍なく
const ENEMY_FALLBACK = { pool: ['goblin', 'skel', 'golem', 'wolf', 'archer', 'treant', 'frog', 'leech', 'ghost', 'turtle', 'raiju', 'raicho'].map(id => [id, 1]), boss: 'golem' };
const enemyTable = f => f <= 10 ? null : (ENEMY_BY_BIOME[biomeIndex(f)] || ENEMY_FALLBACK);
const enemyType = id => ENEMY_TYPES.find(t => t.id === id);
// 階数による強化：HP +15%/階、攻撃 +10%/階（1階が基準）
const HP_SCALE = 0.15, ATK_SCALE = 0.10;
const CHASE_TURNS = 20;      // 見失ってから追い続けるターン数
const ENEMY_HEAL_AT = 0.4;   // このHP割合以下で回復アイテムを使う

// アイテム。w＝出やすさ。効果の数値は仮
const INV_MAX = 20;
const ITEM_TYPES = [
  { id: 'herb',    icon: 'herb',   name: '薬草',         w: 30, desc: 'HPを25回復する。HPが満タンなら最大HPが1上がる。' },
  { id: 'potion',  icon: 'potion', name: '回復の薬',     w: 10, desc: 'HPを全回復し、最大HPが2上がる。状態異常も治る。' },
  { id: 'cure',    icon: 'herb', col: 'acc', name: '万能草', w: 10, from: 20, desc: '状態異常をすべて治す。状態異常がなければ、HPを10回復する。' },
  { id: 'blast',   icon: 'scroll', name: '爆発の巻物',   w: 9, desc: '見えている敵すべてに、30のダメージを与える。' },
  { id: 'warp',    icon: 'scroll', name: 'ワープの巻物', w: 9, desc: 'このフロアのどこかへ瞬間移動する。' },
  { id: 'sleepscroll', icon: 'scroll', name: '眠りの巻物', w: 7, desc: '見えている敵すべてを、1〜2ターン動けなくする（ボスは半分の確率）。' },
  { id: 'confscroll',  icon: 'scroll', name: '混乱の巻物', w: 6, desc: '見えている敵すべてを、3〜5ターン混乱させる。混乱した敵はでたらめに動き、ほかの敵も攻撃する。' },
  { id: 'mapscroll',   icon: 'scroll', name: '地図の巻物', w: 7, desc: 'このフロアの地形・階段・アイテムがすべて分かる。' },
  { id: 'repair',      icon: 'scroll', name: '修理の巻物', w: 4, from: 3, desc: '装備しているすべての部位の耐久を、最大耐久の3割回復する。' },
  { id: 'enhance',     icon: 'scroll', name: '強化の巻物', w: 2, from: 3, desc: '装備している武器の補正を+1する（武器がなければ、装備している防具のどれか）。' },
  { id: 'sanctuary',   icon: 'scroll', name: '聖域の巻物', w: 3, from: 5, desc: '足元に8ターン続く結界を張る。そのマスにいる間、敵は攻撃してこない（ボスはときどき破ってくる）。' },
  { id: 'gather',      icon: 'scroll', name: '引き寄せの巻物', w: 2, from: 5, desc: 'このフロアに落ちているアイテムを、すべて足元のまわりに集める。' },
  { id: 'trapscroll', icon: 'scroll', name: '罠探しの巻物', w: 12, from: 51, desc: 'このフロアの罠がすべて見えるようになる。' },
  { id: 'ether',   icon: 'potion', col: 'heal', name: '気力の水',   w: 12, desc: 'スタミナと魔力をそれぞれ30回復する。' },
  { id: 'elixir',  icon: 'potion', col: 'heal', name: '気力の秘薬', w: 4, from: 3, desc: 'スタミナと魔力を全回復し、最大値がそれぞれ6上がる。' },
  { id: 'book',    icon: 'book',   col: 'book', name: '技の書',     w: 3,  desc: '読むと技を覚える。' },
];
// 装備の部位。防具＝盾・頭・胴・脚・足、アクセサリー＝首・腕・帯・踝
const SLOTS = [
  { key: 'weapon',   label: '武器',         short: '武器' },
  { key: 'shield',   label: '盾',           short: '盾' },
  { key: 'head',     label: '頭',           short: '頭' },
  { key: 'body',     label: '胴',           short: '胴' },
  { key: 'legs',     label: 'レギンス',     short: 'レギンス' },
  { key: 'feet',     label: 'ブーツ',       short: 'ブーツ' },
  { key: 'pendant',  label: 'ペンダント',   short: 'ペンダント' },
  { key: 'bracelet', label: 'ブレスレット', short: 'ブレスレット' },
  { key: 'belt',     label: 'ベルト',       short: 'ベルト' },
  { key: 'anklet',   label: 'アンクレット', short: 'アンクレット' },
];
const ARMOR_SLOTS = ['shield', 'head', 'body', 'legs', 'feet'];
const ACC_SLOTS = ['pendant', 'bracelet', 'belt', 'anklet'];
const slotLabel = k => SLOTS.find(s => s.key === k).label;

const DUR_WARN = 5; // 装備の残り耐久がこの値以下になったら黄色で警告（ログ・装備バー・耐久ゲージ）

// 装備。pow＝攻撃（武器）・防御（防具）・効果の強さ（アクセサリー）の基本値、dur＝耐久の範囲、from＝出始める階、to＝出なくなる階（それより深いと落ちていない）、col＝色
// 素材の段階：木・革（〜11F）→ 銅（〜15F）→ 鉄（4/5F〜30F）→ 鋼（12F〜60F）→ ミスリル（26F〜）→ アダマン（51F〜）
const EQUIP_TYPES = [
  { id: 'stick',   slot: 'weapon',   col: 'weapon',  name: '木の棒',             w: 8, from: 1, to: 11, pow: 2, dur: [30, 40] },
  { id: 'sword',   slot: 'weapon',   col: 'weapon',  name: '銅の剣',             w: 6, from: 1, to: 15, pow: 4, dur: [25, 35] },
  { id: 'axe',     slot: 'weapon',   col: 'weapon',  name: '鉄の斧',             w: 4, from: 4, to: 30, pow: 7, dur: [20, 28] },
  { id: 'wshield', slot: 'shield',   col: 'leather', name: '木の盾',             w: 6, from: 1, to: 11, pow: 2, dur: [30, 40] },
  { id: 'ishield', slot: 'shield',   col: 'iron',    name: '鉄の盾',             w: 4, from: 4, to: 30, pow: 5, dur: [25, 35] },
  { id: 'lhat',    slot: 'head',     col: 'leather', name: '革の帽子',           w: 4, from: 1, to: 11, pow: 1, dur: [30, 40] },
  { id: 'lbody',   slot: 'body',     col: 'leather', name: '革の服',             w: 4, from: 1, to: 11, pow: 3, dur: [30, 40] },
  { id: 'llegs',   slot: 'legs',     col: 'leather', name: '革のズボン',         w: 4, from: 1, to: 11, pow: 2, dur: [30, 40] },
  { id: 'lboots',  slot: 'feet',     col: 'leather', name: '革のブーツ',         w: 4, from: 1, to: 11, pow: 1, dur: [30, 40] },
  { id: 'ihelm',   slot: 'head',     col: 'iron',    name: '鉄の兜',             w: 3, from: 5, to: 30, pow: 2, dur: [25, 35] },
  { id: 'ibody',   slot: 'body',     col: 'iron',    name: '鉄の鎧',             w: 3, from: 5, to: 30, pow: 5, dur: [25, 35] },
  { id: 'ilegs',   slot: 'legs',     col: 'iron',    name: '鉄のレギンス',       w: 3, from: 5, to: 30, pow: 4, dur: [25, 35] },
  { id: 'iboots',  slot: 'feet',     col: 'iron',    name: '鉄のブーツ',         w: 3, from: 5, to: 30, pow: 2, dur: [25, 35] },
  // 鋼（12F〜60F）
  { id: 'ssword',  slot: 'weapon',   col: 'weapon',  name: '鋼の剣',             w: 4, from: 12, to: 60, pow: 10, dur: [25, 35] },
  { id: 'sshield', slot: 'shield',   col: 'steel',   name: '鋼の盾',             w: 4, from: 12, to: 60, pow: 7,  dur: [25, 35] },
  { id: 'shelm',   slot: 'head',     col: 'steel',   name: '鋼の兜',             w: 3, from: 12, to: 60, pow: 3,  dur: [25, 35] },
  { id: 'sbody',   slot: 'body',     col: 'steel',   name: '鋼の鎧',             w: 3, from: 12, to: 60, pow: 7,  dur: [25, 35] },
  { id: 'slegs',   slot: 'legs',     col: 'steel',   name: '鋼のレギンス',       w: 3, from: 12, to: 60, pow: 6,  dur: [25, 35] },
  { id: 'sboots',  slot: 'feet',     col: 'steel',   name: '鋼のブーツ',         w: 3, from: 12, to: 60, pow: 3,  dur: [25, 35] },
  // ミスリル（26F〜）：軽くて丈夫
  { id: 'msword',  slot: 'weapon',   col: 'weapon',  name: 'ミスリルの剣',       w: 3, from: 26, pow: 14, dur: [30, 40] },
  { id: 'mshield', slot: 'shield',   col: 'mithril', name: 'ミスリルの盾',       w: 3, from: 26, pow: 9,  dur: [30, 40] },
  { id: 'mhelm',   slot: 'head',     col: 'mithril', name: 'ミスリルの兜',       w: 2, from: 26, pow: 4,  dur: [30, 40] },
  { id: 'mbody',   slot: 'body',     col: 'mithril', name: 'ミスリルの鎧',       w: 2, from: 26, pow: 9,  dur: [30, 40] },
  { id: 'mlegs',   slot: 'legs',     col: 'mithril', name: 'ミスリルのレギンス', w: 2, from: 26, pow: 8,  dur: [30, 40] },
  { id: 'mboots',  slot: 'feet',     col: 'mithril', name: 'ミスリルのブーツ',   w: 2, from: 26, pow: 4,  dur: [30, 40] },
  // アダマン（51F〜）
  { id: 'aaxe',    slot: 'weapon',   col: 'weapon',  name: 'アダマンの斧',       w: 2, from: 51, pow: 19, dur: [30, 40] },
  { id: 'ashield', slot: 'shield',   col: 'adaman',  name: 'アダマンの盾',       w: 2, from: 51, pow: 12, dur: [35, 45] },
  { id: 'ahelm',   slot: 'head',     col: 'adaman',  name: 'アダマンの兜',       w: 2, from: 51, pow: 6,  dur: [35, 45] },
  { id: 'abody',   slot: 'body',     col: 'adaman',  name: 'アダマンの鎧',       w: 2, from: 51, pow: 12, dur: [35, 45] },
  { id: 'alegs',   slot: 'legs',     col: 'adaman',  name: 'アダマンのレギンス', w: 2, from: 51, pow: 10, dur: [35, 45] },
  { id: 'aboots',  slot: 'feet',     col: 'adaman',  name: 'アダマンのブーツ',   w: 2, from: 51, pow: 6,  dur: [35, 45] },
  { id: 'pend',    slot: 'pendant',  col: 'acc',     name: '癒しのペンダント',   w: 3, from: 2, pow: 1, dur: [15, 25] },
  { id: 'brace',   slot: 'bracelet', col: 'acc',     name: '力のブレスレット',   w: 3, from: 2, pow: 3, dur: [15, 25] },
  { id: 'belt',    slot: 'belt',     col: 'acc',     name: '守りのベルト',       w: 3, from: 2, pow: 2, dur: [15, 25] },
  { id: 'ankle',   slot: 'anklet',   col: 'acc',     name: '疾風のアンクレット', w: 3, from: 2, pow: 3, dur: [15, 25] },
];
const EQUIP_DESC = {
  weapon:   '攻撃力が上がる。敵を攻撃するたびに耐久が1減る。',
  armor:    '防御力が上がる。攻撃を受けるたびに、装備中の防具すべての耐久が1減る。',
  pendant:  'HPが自然回復するとき、さらに回復する。発動するたびに耐久が1減る。',
  bracelet: '敵にダメージを与えるとき、ダメージが増える。発動するたびに耐久が1減る。',
  belt:     '攻撃を受けるとき、ダメージが減る。発動するたびに耐久が1減る。',
  anklet:   '敵の攻撃をかわすことがある。発動するたびに耐久が1減る。',
};
EQUIP_TYPES.forEach(t => {
  t.icon = ACC_SLOTS.includes(t.slot) ? 'acc' : t.slot;
  t.desc = EQUIP_DESC[ARMOR_SLOTS.includes(t.slot) ? 'armor' : t.slot] + '耐久が0になると壊れる。';
  ITEM_TYPES.push(t);
});
// 補正値：-1〜+1。6階ごとに上限が1上がる（最大+3）
const bonusRange = f => [-1, 1 + Math.min(2, Math.floor(f / 6))];
// その階で落ちている・敵が落とすアイテムの候補（from〜to の階だけ）
// 技の書は序盤ほど出やすい（B1〜10F：14、B11〜25F：8、それより深い：3）。最初の技を早めに手に入れられるように（巻物が増えたぶん少し上げた）
const bookWeight = f => f <= 10 ? 14 : f <= 25 ? 8 : 3;
const itemPool = f => ITEM_TYPES.filter(t => (t.from || 1) <= f && (t.to || Infinity) >= f).map(t => t.id === 'book' ? { ...t, w: bookWeight(f) } : t);
const itemsPerFloor = f => Math.min(7, 5 + Math.floor(f / 6));   // 序盤から5個（B6Fで6個、B12F以降7個）
const PLAYER_HIT = 0.95;
// 仮のレベルアップ（手順5で本格的な成長システムに置き換える）
const LV_UP = { hp: 4, atk: 0.5, st: 3, mp: 3 }; // レベルアップごとの自動上昇。さらにスキルポイント1。攻撃は2レベルごとに+1（combat.js の gainExp）
const MP_REGEN_TURNS = 5;   // 魔力は何ターンごとに1回復するか（秘術で短くなる）
const ST_REGEN_TURNS = 5;   // スタミナは何ターンごとに1回復するか
const expToNext = lv => Math.round(12 * Math.pow(lv, 1.6));
