# 敵とアイテムの16×16ドット絵をまとめて img/sprites16.png と js/sprites16.js を書き出す（要 Pillow）
# python3 tools/sprites16.py
#
# ・Kenney「Tiny Dungeon」（CC0、元画像は img/src/）から使うもの：輪郭の色を主人公と同じ黒にして、2ドットの外側の輪郭を1ドットにする
#   必要なら色を置き換えて別の物にする（オーガ→ゴーレム、木の盾→鉄の盾）
# ・素材にないもの（薬草・巻物・技の書・防具・骸骨兵など）は、同じ描き方（16ドット・1ドットの黒い輪郭・少ない色数）でここに描く
#   絵は「中身」だけを文字で描き、輪郭はあとから自動で付ける
import os
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..')
SRC = os.path.join(ROOT, 'img', 'src', 'kenney_tiny_dungeon_original.png')
N, COLS = 16, 12
K_OUT, OUT = (63, 38, 49, 255), (26, 20, 34, 255)
T = (0, 0, 0, 0)
NB8 = [(1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (1, -1), (-1, 1), (-1, -1)]

# 素材の色（Kenney のパレットから）
STEEL = [(192, 203, 220), (139, 155, 180), (82, 96, 124)]
LEATHER = [(234, 165, 108), (189, 108, 74), (118, 59, 54)]
STONE = [(170, 168, 160), (128, 126, 120), (88, 86, 84)]
GOLD = [(254, 231, 97), (234, 165, 51), (171, 104, 34)]
PAPER = [(242, 226, 190), (210, 182, 132)]
LEAF = [(140, 214, 92), (82, 170, 64), (40, 112, 58)]
BONE = [(232, 228, 212), (182, 176, 158)]
HARD = [(150, 160, 178), (96, 106, 128), (54, 60, 78)]       # 鋼：鉄より暗く青み
MITHRIL = [(206, 244, 252), (120, 204, 228), (56, 128, 168)] # ミスリル：明るい水色の銀
ADAMAN = [(196, 132, 214), (124, 66, 156), (66, 32, 94)]     # アダマン：黒みがかった紫
def metal(three):   # Kenney の鋼色（剣・斧）を別の金属に置き換える表
    return {STEEL[0]: three[0], STEEL[1]: three[1], STEEL[2]: three[2]}
def shield(three):  # Kenney の木の盾（革色）を別の金属に置き換える表
    return {LEATHER[0]: three[0], LEATHER[1]: three[1], LEATHER[2]: three[2]}

def kenney(i, recolor=None):
    src = Image.open(SRC).convert('RGBA')
    t = src.crop(((i % COLS) * N, (i // COLS) * N, (i % COLS) * N + N, (i // COLS) * N + N))
    px = t.load()
    for y in range(N):
        for x in range(N):
            p = px[x, y]
            if p == K_OUT: px[x, y] = OUT
            elif recolor and p[:3] in recolor: px[x, y] = recolor[p[:3]] + (255,)
    thin(t)
    return t

def thin(t):
    px = t.load()
    get = lambda x, y: px[x, y] if 0 <= x < N and 0 <= y < N else T
    colored = lambda p: p[3] > 0 and p != OUT
    drop = [(x, y) for y in range(N) for x in range(N) if px[x, y] == OUT and not any(colored(get(x + dx, y + dy)) for dx, dy in NB8)]
    for x, y in drop: px[x, y] = T

def art(rows, pal):
    t = Image.new('RGBA', (N, N), T); px = t.load()
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            if ch in pal: px[x, y] = pal[ch] + (255,)
    filled = {(x, y) for y in range(N) for x in range(N) if px[x, y][3] > 0}
    for y in range(N):
        for x in range(N):
            if (x, y) not in filled and any((x + dx, y + dy) in filled for dx, dy in NB8): px[x, y] = OUT
    return t

K = OUT[:3]
def pal(three, **more): return {'a': three[0], 'b': three[1], 'c': three[2], 'k': K, **more}

HELM = ["", "", "", "", "......aaaa......", ".....aabbbba.....", "....abbbbbbba....", "....bbbbbbbbb....",
        "....bbbbbbbbb....", "....ccccccccc....", "....cc.....cc....", "....cc.....cc...."]
BODY = ["", "", "....aa....aa....", "...abba..abba...", "...bbbbbbbbbb...", "...bbbbbbbbbb...", "....bbbbbbbb....",
        "....bbbccbbb....", "....bbbbbbbb....", "....bbbccbbb....", "....cccccccc....", ".....bbbbbb....."]
LEGS = ["", "", "", "....cccccccc....", "....bbbbbbbb....", "....abbbbbba....", "....abb..abb....", "....abb..abb....",
        "....abb..abb....", "....abb..abb....", "....abb..abb....", "....ccc..ccc...."]
BOOT = ["", "", "", "", "", ".....ab...ab....", ".....ab...ab....", ".....ab...ab....", ".....abb..abb...",
        ".....abbb.abbb..", ".....abbb.abbb..", ".....cccc.cccc.."]
SCROLL = ["", "", "", "...bbbbbbbbbb...", "...baaaaaaaab...", "....aaaaaaaa....", "....arrrrrra....", "....aaaaaaaa....",
          "....arrrrraa....", "....aaaaaaaa....", "...baaaaaaaab...", "...bbbbbbbbbb..."]

TREE = ["", ".....aaaa.......", "...aaaaaabb.....", "..aaaaabbbbb....", "..aaabbbbbbbc...", ".aaabbbbbbbbcc..",
        ".aabbbbbbbbccc..", "..abbbbbbbccc...", "...bbcccccccc..."]
TREE_PAL = {'a': LEAF[0], 'b': LEAF[1], 'c': LEAF[2], 'd': (140, 92, 58), 'e': (98, 60, 40), 'k': K}

FLAME = {'a': (214, 246, 255), 'b': (110, 190, 255), 'c': (46, 100, 214), 'd': (70, 140, 235), 'w': (255, 255, 255)}   # 魔女の灯火の青い炎
FLAME_BOTTOM = ["....bbwwwwbb....", "...bbbwwwwbbb...", "...dbbwwwwbbd...", "....dbbwwbbd....", ".....ddbbdd.....", "......cccc......"]
FLAME_TOPS = [   # 先の揺れ方だけ変える（左へなびく／右へ／二股／左右に舌）
    ["", "........a.......", ".......aa.......", ".......ab.......", "..a...abb.......", "..ab..abba......", "...bbabbwba.....", "....bbbwwbba...."],
    ["", ".........a......", ".........aa.....", "........abb.....", ".......abba..a..", "......abbba.ab..", ".....abbwbabb...", "....abbwwbbb...."],
    ["", "......a....a....", "......a...aa....", ".....ab...ab....", ".....abb.abb....", "..a...abbbba....", "..bb.abbwwba..a.", "...bbbbwwbbbab.."],
    ["", ".....a......a...", ".....aa.....a...", ".....abb...ab...", "......abb..b....", "......abba......", "..a..abwbba.....", "...bbbbwwbba...."],
]
def flame(k):   # 輪郭は黒でなく濃い青（黒だと氷のように硬く見える）
    im = art(FLAME_TOPS[k] + FLAME_BOTTOM + ["", ""], FLAME); px = im.load()
    for y in range(N):
        for x in range(N):
            if px[x, y] == OUT: px[x, y] = (22, 40, 104, 255)
    return im

SPRITES = [
    # 敵
    ('slime',  kenney(108)),
    ('bat',    kenney(120)),
    ('goblin', kenney(112)),
    ('golem',  kenney(109, {(247, 194, 130): STONE[0], (225, 154, 101): STONE[1], (189, 108, 74): STONE[1], (118, 59, 54): STONE[2], (255, 255, 255): (255, 170, 60)})),   # オーガを石の色に、目を光らせる
    ('skel',   art(["", "", ".....aaaaaa.....", "....aaaaaaaa....", "....akkaakka....", "....akkaakka....", "....aaaakaaa....",
                    ".....bababa.....", "......aaaa......", ".....aaaaaa.....", "....a.bbbb.a....", ".....aaaaaa.....",
                    "......a..a......", ".....aa..aa....."], pal(BONE + [BONE[1]]))),
    # 消耗品
    ('herb',   art(["", "", "", ".........aa.....", "........abba....", ".......abbba....", "......abbba.....",
                    ".....abbba......", "....abbba.......", "....bbba........", "...cc...........", "..cc............"], pal(LEAF))),
    ('potion', kenney(115)),
    ('ether',  kenney(116)),
    ('elixir', kenney(114)),
    ('blast',  art(SCROLL, {'a': PAPER[0], 'b': PAPER[1], 'r': (214, 62, 52)})),
    ('warp',   art(SCROLL, {'a': PAPER[0], 'b': PAPER[1], 'r': (64, 120, 214)})),
    ('book',   art(["", "", "", "...bbbbbbbbb....", "...baaaaaaab....", "...baaayaaab....", "...baayyyaab....",
                    "...baaayaaab....", "...baaaaaaab....", "...bbbbbbbbb....", "...wwwwwwwwc....", "...cccccccc....."],
                   {'a': (150, 86, 190), 'b': (98, 54, 134), 'y': GOLD[0], 'w': (240, 236, 224), 'c': (176, 168, 152)})),
    ('thunder', kenney(130)),
    ('gold',   art(["", "", "", "", "", "", "......aab.......", ".....aabbc......", "...aab.abbc.....", "..aabbcaabbc....",
                    "..abbbcabbbc....", "...bcc..bcc....."], pal(GOLD))),
    # 武器・盾
    ('stick',  art(["", "", ".........aa.....", "........aab.....", ".......aab......", "......aab.......", ".....aab........",
                    "....aab.........", "...aab..........", "..aab...........", "..bb............"], pal(LEATHER))),
    ('sword',  kenney(104)),
    ('axe',    kenney(118)),
    ('wshield', kenney(66)),
    ('ishield', kenney(66, {(234, 165, 108): STEEL[0], (189, 108, 74): STEEL[1], (118, 59, 54): STEEL[2]})),
    # 防具（革・鉄）
    ('lhat',   art(HELM, pal(LEATHER))), ('ihelm',  art(HELM, pal(STEEL))),
    ('lbody',  art(BODY, pal(LEATHER))), ('ibody',  art(BODY, pal(STEEL))),
    ('llegs',  art(LEGS, pal(LEATHER))), ('ilegs',  art(LEGS, pal(STEEL))),
    ('lboots', art(BOOT, pal(LEATHER))), ('iboots', art(BOOT, pal(STEEL))),
    # アクセサリー
    ('pend',   art(["", "", "", "...a.......a....", "....a.....a.....", ".....a...a......", "......a.a.......", ".......a........",
                    "......brrb......", "......rrrr......", "......brrb......", ".......bb......."], {**pal(GOLD), 'r': (232, 82, 120)})),
    ('brace',  art(["", "", "", "", ".....aaaaaa.....", "....ab....ba....", "...ab......ba...", "...a...rr...a...",
                    "...ab......ba...", "....ab....ba....", ".....bbbbbb....."], {**pal(GOLD), 'r': (214, 62, 52)})),
    ('belt',   art(["", "", "", "", "", "..cccccccccccc..", "..bbbbbaaabbbb..", "..bbbbba.abbbb..", "..bbbbbaaabbbb..",
                    "..cccccccccccc.."], {**pal(LEATHER), 'a': GOLD[0]})),
    ('ankle',  art(["", "", "", "", "", "......aaaa......", ".....a....a.....", "....a..ss..a....", "....a......a....",
                    ".....a....a.....", "......bbbb......"], {**pal(GOLD), 's': (90, 190, 230)})),
    # 操作パネルのアイコン
    ('bag',    art(["", "", "", "......cccc......", ".......cc.......", ".....aaaaaa.....", "....aaaaaaaa....", "...aaabbbbaaa...",
                    "...aabbyybbaa...", "...aabbbbbbaa...", "...aaaaaaaaaa...", "....bbbbbbbb...."], {**pal(LEATHER), 'y': GOLD[0]})),
    ('star',   art(["", "", ".......aa.......", ".......aa.......", "......aaaa......", "..aaaaabbaaaaa..", "...aaabbbbaaa...",
                    "....abbbbbba....", ".....abbbba.....", "....abba.abb....", "....ab....ba....", "...a........a..."], pal(GOLD))),
    ('cure',   art(["", "", "", ".........ww.....", "........wyyw....", ".......abwwa....", "......abbba.....",
                    ".....abbba......", "....abbba.......", "....bbba........", "...cc...........", "..cc............"],
                   {'a': LEAF[0], 'b': LEAF[1], 'c': LEAF[2], 'w': (246, 244, 236), 'y': GOLD[0]})),   # 万能草：薬草に白い花
    # 大きなハート：ボスを倒すと出る、HP・ST・MPを全快するアイテム
    ('heart',  flame(0)),   # 魔女の灯火（ボスの後に出る青い炎。中の名前は heart のまま）。4コマでゆらめく
    # 上位素材（鋼・ミスリル・アダマン）。番号を変えないよう末尾に足す
    ('ssword', kenney(104, metal(HARD))), ('msword', kenney(104, metal(MITHRIL))), ('aaxe', kenney(118, metal(ADAMAN))),
    ('sshield', kenney(66, shield(HARD))), ('mshield', kenney(66, shield(MITHRIL))), ('ashield', kenney(66, shield(ADAMAN))),
    ('shelm',  art(HELM, pal(HARD))), ('mhelm',  art(HELM, pal(MITHRIL))), ('ahelm',  art(HELM, pal(ADAMAN))),
    ('sbody',  art(BODY, pal(HARD))), ('mbody',  art(BODY, pal(MITHRIL))), ('abody',  art(BODY, pal(ADAMAN))),
    ('slegs',  art(LEGS, pal(HARD))), ('mlegs',  art(LEGS, pal(MITHRIL))), ('alegs',  art(LEGS, pal(ADAMAN))),
    ('sboots', art(BOOT, pal(HARD))), ('mboots', art(BOOT, pal(MITHRIL))), ('aboots', art(BOOT, pal(ADAMAN))),
    # 森林・沼地の敵（仮の絵）。番号を変えないよう末尾に足す
    ('wolf',   art(["", "", "", "....a.a.........", "....aaaa......b.", "...ayaab.....bb.", "..kaaaabbbbbbb..", "...aaabbbbbbbb..",
                    "....aabbbbbbbb..", ".....bbbbbbbbb..", ".....bc.b..b.cb.", ".....b..b..b..b.", "....cc.cc.cc.cc."],
                   {'a': (206, 212, 222), 'b': (138, 148, 164), 'c': (88, 96, 112), 'y': (255, 214, 64), 'k': K})),
    ('tree',   art(TREE + ["......dddd......", "......dddd......", "......dede......", ".....ddddddd...."], TREE_PAL)),
    ('treant', art(TREE + ["..d..ddddddd.d..", "..dd.dyddydd.d..", "...ddddddddddd..", "......dkkkd.....", ".....dd...dd...."], {**TREE_PAL, 'y': (255, 214, 64)})),
    ('archer', kenney(112, {(37, 149, 106): (118, 74, 42), (67, 225, 179): (176, 118, 62)})),   # ゴブリンの緑の服を茶色のフードに
    ('frog',   art(["", "", "", "", "....aa....aa....", "...awka..awka...", "...aaaaaaaaaa...", "..aaaaaaaaaaaa..",
                    "..aabbbbbbbbaa..", "..aaccccccccaa..", "..aaccccccccaa..", ".aa.aaaaaaaa.aa.", ".aaa........aaa."],
                   {'a': (150, 92, 204), 'b': (84, 44, 120), 'c': (246, 206, 86), 'w': (250, 250, 250), 'k': K})),
    ('leech',  art(["", "", "", "", "", "", "", "...........aaa..", "...aaaaa..aabba.", "..abbbbbaabkkba.", ".abbbbbbbbbbbba.",
                    ".acbcbcbcbcbcba.", "..aaaaaaaaaaaa.."],
                   {'a': (178, 86, 74), 'b': (128, 52, 50), 'c': (86, 32, 36), 'k': K})),
    ('ghost',  kenney(121, {(192, 203, 220): (190, 232, 202), (139, 155, 180): (112, 172, 138)})),   # 白い幽霊を沼の緑に
    # 範囲攻撃に強い敵。番号を変えないよう末尾に足す
    ('turtle', art(["", "", "", "", "", ".......aaaa.....", ".....aabbbbaa...", "....abbcbbcbba..", "...abbbbccbbbba.",
                    ".ggabbcbbbbcbba.", "gwkgcccccccccc..", "ggggccccccccccc.", ".ggg.gg....gg...", ".....gg....gg..."],
                   {'a': (190, 196, 176), 'b': (122, 132, 112), 'c': (78, 84, 70), 'g': (120, 170, 104), 'w': (250, 250, 240), 'k': K})),   # 鎧亀：岩のような甲羅
    ('trapscroll', art(SCROLL, {'a': PAPER[0], 'b': PAPER[1], 'r': (230, 150, 40)})),   # 罠探しの巻物：橙の文字
    # 魔女の灯火のゆらめき（heart と合わせて4コマ）
    ('heart2', flame(1)), ('heart3', flame(2)), ('heart4', flame(3)),
    # サバンナの雷の敵。番号を変えないよう末尾に足す
    ('raiju',  art(["", "", "", "....a.a.......l.", "....aaaa.....ll.", "...aeaab.....l..", "..kaaaabsbbsbbl.", "...aaabbsbbsbb..",
                    "....aabsbbsbbb..", ".....bbbbbbbbb..", ".....bc.b..b.cb.", ".....b..b..b..b.", "....cc.cc.cc.cc."],
                   {'a': (196, 240, 255), 'b': (110, 196, 236), 'c': (52, 118, 170), 's': (30, 60, 112), 'l': (255, 230, 90), 'e': (255, 230, 90), 'k': K})),   # 雷獣：水色の獣に紺の縞、黄色い稲妻のしっぽ
    ('raicho', art(["", "l..............l", "bl.....ll.....lb", "abl....ll....lba", ".ab...aaa....ba.", ".abb.aeaoo..bba.",
                    "..abbaaaa..bba..", "...abbbbbbbbba..", "....abbbbbbba...", ".....bbbbbbb....", ".....bbccbb.....",
                    "......cccc......", "......c..c......", ".....lc..cl....."],
                   {'a': (204, 244, 255), 'b': (120, 204, 240), 'c': (58, 128, 182), 'o': (255, 170, 50), 'e': K, 'l': (255, 230, 90), 'k': K})),   # 雷鳥：水色の鳥、翼の先に黄色い稲妻   # 雷鳥：黄色い鳥、翼の先に稲妻
    # 巻物の追加分（文字の色で見分ける）。番号を変えないよう末尾に足す
    ('sleepscroll', art(SCROLL, {'a': PAPER[0], 'b': PAPER[1], 'r': (120, 110, 220)})),   # 眠り：藍
    ('confscroll',  art(SCROLL, {'a': PAPER[0], 'b': PAPER[1], 'r': (224, 110, 200)})),   # 混乱：桃
    ('mapscroll',   art(SCROLL, {'a': PAPER[0], 'b': PAPER[1], 'r': (70, 160, 80)})),     # 地図：緑
    ('repair',      art(SCROLL, {'a': PAPER[0], 'b': PAPER[1], 'r': (110, 120, 140)})),   # 修理：鉄色
    ('enhance',     art(SCROLL, {'a': PAPER[0], 'b': PAPER[1], 'r': (230, 170, 30)})),    # 強化：金
    ('sanctuary',   art(SCROLL, {'a': PAPER[0], 'b': PAPER[1], 'r': (90, 200, 230)})),    # 聖域：空色
    ('gather',      art(SCROLL, {'a': PAPER[0], 'b': PAPER[1], 'r': (150, 90, 50)})),     # 引き寄せ：茶
]

def main():
    sheet = Image.new('RGBA', (N * 16, N * ((len(SPRITES) + 15) // 16)), T)
    for k, (name, t) in enumerate(SPRITES): sheet.paste(t, ((k % 16) * N, (k // 16) * N))
    sheet.save(os.path.join(ROOT, 'img', 'sprites16.png'))
    with open(os.path.join(ROOT, 'js', 'sprites16.js'), 'w') as f:
        f.write('// tools/sprites16.py で自動生成。img/sprites16.png の番号（横16列）\n')
        f.write('const SPRITE16 = {' + ', '.join(f"{n}: {k}" for k, (n, _) in enumerate(SPRITES)) + '};\n')

if __name__ == '__main__':
    main()
