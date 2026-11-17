#!/usr/bin/env python3
"""index.html の js・css の読み込みに、中身から作った ?v=（ハッシュ8文字）を付け直す。
ブラウザ（特にiPhoneのSafari）が古いファイルをキャッシュから使い、新旧が混ざって動かなくなるのを防ぐ。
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
else: print('no change')
