#!/usr/bin/env python3
"""index.html の js・css の読み込みに、中身から作った ?v=（ハッシュ8文字）を付け直す。
ブラウザ（特にiPhoneのSafari）が古いファイルをキャッシュから使い、新旧が混ざって動かなくなるのを防ぐ。
あわせて sw.js（オフライン用）の VERSION と保存するファイル一覧も書き換える。
ファイルを変えたら、公開・コミットの前に実行する：python3 tools/stamp.py"""
import hashlib, pathlib, re
root = pathlib.Path(__file__).resolve().parent.parent
html = root / 'index.html'
s = html.read_text(encoding='utf-8')
def fix(m):
    attr, path = m.group(1), m.group(2)
    f = root / path
    if not f.exists(): return m.group(0)
    h = hashlib.sha1(f.read_bytes()).hexdigest()[:8]
    return f'{attr}="{path}?v={h}"'
s2 = re.sub(r'(src|href)="((?:js|css)/[^"?]+)(?:\?v=[0-9a-f]*)?"', fix, s)
if s2 != s: html.write_text(s2, encoding='utf-8'); print('updated index.html')
else: print('index.html: no change')

# --- sw.js：オフラインで使うファイル一覧と版（全ファイルの中身から作るハッシュ） ---
sw = root / 'sw.js'
if sw.exists():
    refs = re.findall(r'(?:src|href)="((?:js|css)/[^"]+)"', s2)
    imgs = sorted(p.relative_to(root).as_posix() for p in list((root / 'img').glob('*.png')) + list((root / 'fonts').glob('*.woff2')))
    assets = ['./', 'manifest.webmanifest'] + refs + imgs
    h = hashlib.sha1()
    for a in ['index.html', 'manifest.webmanifest'] + [r.split('?')[0] for r in refs] + imgs:
        f = root / a
        if f.exists(): h.update(a.encode()); h.update(f.read_bytes())
    block = ("// --- stamp.py ここから ---\n"
             f"const VERSION = '{h.hexdigest()[:8]}';\n"
             "const ASSETS = [\n" + ''.join(f"  '{a}',\n" for a in assets) + "];\n"
             "// --- stamp.py ここまで ---")
    t = sw.read_text(encoding='utf-8')
    t2 = re.sub(r'// --- stamp\.py ここから ---.*?// --- stamp\.py ここまで ---', lambda m: block, t, flags=re.S)
    if t2 != t: sw.write_text(t2, encoding='utf-8'); print('updated sw.js')
    else: print('sw.js: no change')
