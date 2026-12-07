#!/usr/bin/env python3
"""ホーム画面のアイコン（PWA）を img/hero.png の直立・下向きの絵から作る。
出力：img/icon-192.png・img/icon-512.png・img/apple-touch-icon.png（180）
使い方：python3 tools/icon.py"""
import pathlib
from PIL import Image, ImageDraw, ImageFilter

root = pathlib.Path(__file__).resolve().parent.parent
BG = (14, 16, 22, 255)          # --bg
GLOW = (60, 110, 200)           # 青マントに合わせたうすい光

hero = Image.open(root / 'img/hero.png').convert('RGBA').crop((0, 0, 24, 24))
hero = hero.crop(hero.getbbox())   # 余白を切る（20×24）

def make(size):
    im = Image.new('RGBA', (size, size), BG)
    # 背景の光（中央がほんのり明るい）
    glow = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(glow)
    r = size * 0.36
    d.ellipse((size / 2 - r, size / 2 - r, size / 2 + r, size / 2 + r), fill=GLOW + (90,))
    glow = glow.filter(ImageFilter.GaussianBlur(size * 0.12))
    im = Image.alpha_composite(im, glow)
    # 主人公：ドットがにじまないよう整数倍で拡大（マスク可能アイコンの安全域に収まる大きさ）
    k = max(1, int(size * 0.56 / hero.height))
    h = hero.resize((hero.width * k, hero.height * k), Image.NEAREST)
    x = (size - h.width) // 2
    y = (size - h.height) // 2
    # 足もとの影
    sh = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    ImageDraw.Draw(sh).ellipse((x + h.width * 0.15, y + h.height - k * 1.5, x + h.width * 0.85, y + h.height + k * 1.5), fill=(0, 0, 0, 110))
    im = Image.alpha_composite(im, sh)
    im.alpha_composite(h, (x, y))
    return im.convert('RGB')

for name, size in (('icon-192.png', 192), ('icon-512.png', 512), ('apple-touch-icon.png', 180)):
    make(size).save(root / 'img' / name, optimize=True)
    print('wrote img/' + name)
