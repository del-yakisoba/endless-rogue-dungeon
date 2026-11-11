# Kenney「Tiny Dungeon」（CC0）をゲーム用に加工して img/kenney_tiny_dungeon.png を書き出す（要 Pillow）
# python3 tools/kenney_sprite.py
# ・輪郭の色（#3f2631）を主人公と同じ黒（#1a1422）に置き換える
# ・THIN に入れた番号の絵は、2ドットある外側の輪郭を1ドットにする（色のついたドットに接していない輪郭を消す）
import os
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, '..', 'img', 'src', 'kenney_tiny_dungeon_original.png')
OUT = os.path.join(HERE, '..', 'img', 'kenney_tiny_dungeon.png')
N, COLS = 16, 12
OLD, NEW = (63, 38, 49, 255), (26, 20, 34, 255)
THIN = [108]   # スライム

def main():
    im = Image.open(SRC).convert('RGBA'); px = im.load()
    for y in range(im.height):
        for x in range(im.width):
            if px[x, y] == OLD: px[x, y] = NEW
    for i in THIN:
        sx, sy = (i % COLS) * N, (i // COLS) * N
        get = lambda x, y: px[sx + x, sy + y] if 0 <= x < N and 0 <= y < N else (0, 0, 0, 0)
        colored = lambda p: p[3] > 0 and p != NEW
        drop = [(x, y) for y in range(N) for x in range(N)
                if get(x, y) == NEW and not any(colored(get(x + dx, y + dy)) for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (1, -1), (-1, 1), (-1, -1)))]
        for x, y in drop: px[sx + x, sy + y] = (0, 0, 0, 0)
    im.save(OUT)

if __name__ == '__main__':
    main()
