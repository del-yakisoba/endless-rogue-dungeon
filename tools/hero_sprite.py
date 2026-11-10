# 主人公のドット絵（24x24・正面）をコードで描く。
# 実行：python3 tools/hero_sprite.py  → img/hero.png を書き出す（要 Pillow）
from PIL import Image, ImageDraw
N=24
def hexc(h): h=h.lstrip('#'); return tuple(int(h[i:i+2],16) for i in (0,2,4))+(255,)
OUT=hexc('#1a1422')
def draw(v):
    g=[[None]*N for _ in range(N)]
    def put(x,y,c):
        if 0<=x<N and 0<=y<N: g[y][x]=c
    P={k:hexc(c) for k,c in v['pal'].items()}
    # 背中側のマント
    for y in range(13,22):
        w=4+ (y-13)//2
        for x in range(12-w,12+w):
            put(x,y,P['cloak'] if x not in (12-w,12+w-1) else P['cloakS'])
    # ポニーテール
    if v.get('pony'):
        for y in range(5,14):
            for x in range(18,21 if y<11 else 20):
                put(x,y,P['hairS'] if y>9 else P['hair'])
    # 頭（顔）
    cx,cy,rx,ry=11.5,8.5,6.6,6.2
    for y in range(N):
        for x in range(N):
            if ((x-cx)/rx)**2+((y-cy)/ry)**2<=1: put(x,y,P['skin'])
    # 髪：上半分＋横髪＋前髪のギザギザ
    for y in range(N):
        for x in range(N):
            if ((x-cx)/(rx+0.6))**2+((y-cy)/(ry+0.6))**2<=1:
                bd=v.get('bangDown',0); bang = y<=6+bd or (y==7+bd and x in (7,8,10,13,15,16)) or (bd>=2 and y==7+bd-1 and False) or ((x<=6 or x>=17) and y<=12)
                if v.get('hood'): bang = y<=5 or (y==6 and x in (7,9,10,13,14,16)) or ((x<=5 or x>=18) and y<=12)
                if bang: put(x,y,P['hair'] if y<5 or (7<=x<=16 and y<7+v.get('bangDown',0)) else P['hairS'])
    if v.get('hood'):
        for y in range(N):
            for x in range(N):
                d=((x-cx)/(rx+1.6))**2+((y-cy+0.5)/(ry+1.6))**2
                if d<=1 and (y<=3 or x<=4 or x>=19) and y<=13: put(x,y,P['cloak'] if y<=3 else P['cloakS'])
    if v.get('shade'):
        H=hexc(v['pal']['hairH']); Sd=P['hairS']; D=hexc(v['pal']['hairD'])
        isH=lambda x,y: g[y][x] in (P['hair'],Sd)
        # 右側（光の反対）に影
        for y in range(2,13):
            for x in range(15,19):
                if isH(x,y) and (x>=17 or y<=4 and x>=16): put(x,y,Sd)
        # つやの輪（左上から斜めに）
        for x,y in ((9,4),(10,3),(11,3)): 
            if isH(x,y): put(x,y,H)
        # 毛束の筋（前髪の分け目）
        for x,y in ((11,6),(11,7),(14,5),(14,6),(14,7),(8,6),(8,7)):
            if isH(x,y): put(x,y,Sd)
        # 前髪の毛先の下に濃い影
        for x,y in ((9,8),(12,8),(13,8),(16,8)):
            if isH(x,y): put(x,y,Sd)
        # 横髪の内側の濃い影
        for y in range(8,13):
            for x in (6,17):
                if isH(x,y): put(x,y,D)
        # ポニーテール：つやと結び目のリボン
        if v.get('pony'):
            for y in range(6,10):
                if isH(19,y): put(19,y,H)
            for y in range(10,14):
                for x in (18,19,20):
                    if isH(x,y) and x==19: put(x,y,D)
            Rb=hexc(v['pal']['ribbon']); Rs=hexc(v['pal']['ribbonS'])
            for x,y in ((17,4),(17,5),(17,6),(19,4),(19,5),(19,6),(20,5)): put(x,y,Rb)   # 蝶結びの輪
            for x,y in ((17,6),(19,6)): put(x,y,Rs)
            put(18,5,Rs)                                                                     # 結び目
            for x,y in ((18,6),(18,7),(19,7)): put(x,y,Rb)                                   # 垂れ
    if v.get('ahoge'):
        put(12,1,P['hair']); put(13,0,P['hair']); put(11,2,P['hair'])
    # 目・ハイライト・ほお・口
    ey=v.get('eyeDown',0); my=v.get('mouthDown',0)
    for ex in (8,15):
        put(ex,9+ey,P['eye']); put(ex,10+ey,P['eye']); put(ex+(1 if ex==8 else -1),10+ey,P['eye'])
        put(ex+(1 if ex==8 else -1),9+ey,hexc('#ffffff'))
    put(7,11+ey,P['blush']); put(16,11+ey,P['blush'])
    if not v.get('noMouth'): put(11,12+my,P['mouth'])
    if v.get('collar'):                       # 首元をマントの青でつなぐ（襟）
        for y in range(13,16):
            for x in range(N):
                if g[y][x]==P['skin'] and y>=14: put(x,y,P['cloak'] if 9<=x<=14 else P['cloakS'])
    # 体（服）
    for y in range(15,21):
        w=3+(y-15)//3
        for x in range(12-w,12+w): put(x,y,P['cloth'] if x<12+w-1 else P['clothS'])
    for x in range(9,15): put(x,18,P['belt'])
    # 手（右手は体の横、左手は剣の柄を握る）
    put(16,18,P['skin'])
    # 足（ブーツ）
    for x in (9,10,13,14): put(x,21,P['boot']); put(x,22,P['boot'])
    if v.get('grip'):
        # 剣：刃をまっすぐ立て、つば→柄→柄頭。柄を手で握る
        for y in range(9,16): put(4,y,P['blade'] if y>9 else hexc('#ffffff')); put(3,y,P['bladeS']) if y>10 else None
        for x in (2,3,4,5): put(x,16,P['hilt'])
        put(4,17,P['grip']); put(4,19,P['hilt'])
        for x in (3,4,5): put(x,18,P['skin'])                               # 握った手（拳）
        put(6,18,P['clothS'] if v.get('sleeve') else P['cloakS'])   # 腕：シャツの袖がマントの下から出る                                               # 腕（マントの袖）
    else:
        put(7,18,P['skin'])
        for y in range(10,18): put(4,y,P['blade'] if y>10 else hexc('#ffffff')); put(3,y,P['bladeS']) if y>11 else None
        put(2,18,P['hilt']); put(3,18,P['hilt']); put(4,18,P['hilt']); put(5,18,P['hilt']); put(4,19,P['hilt']); put(6,18,P['skin'])
    # 輪郭線
    img=Image.new('RGBA',(N,N),(0,0,0,0))
    for y in range(N):
        for x in range(N):
            if g[y][x]: img.putpixel((x,y),g[y][x])
    out=img.copy()
    for y in range(N):
        for x in range(N):
            if not g[y][x] and any(0<=x+dx<N and 0<=y+dy<N and g[y+dy][x+dx] for dx,dy in ((1,0),(-1,0),(0,1),(0,-1))):
                out.putpixel((x,y),OUT)
    if v.get('chin'):                         # 頬の下の角を削って小顔に
        for x,y in ((7,13),(16,13)): out.putpixel((x,y),OUT)
    return out
base=dict(skin='#ffd9b8',eye='#2b1d3a',blush='#ff9fa8',mouth='#c2566a',blade='#dfe8f5',bladeS='#9fb0c8',hilt='#b8862e',belt='#6b4a2e',boot='#5a3a28')
B=dict(pal={**base,'hair':'#f5cf5a','hairS':'#c99a32','cloak':'#4d8fd6','cloakS':'#33669e','cloth':'#f4f0e6','clothS':'#cfc6b2','eye':'#2a5aa8'}, pony=True)
B.update(shade=True); base['grip']='#6b4a2e'; B['pal'].update(hairH='#fff3b0', hairD='#9a6f22', ribbon='#4d8fd6', ribbonS='#2f5f9c')
B['pal']['grip']='#5a3a28'
# 確定版（正面）：B案＋目と口を1ドット下げ・前髪+1・髪の影とリボン・口なし・首元の襟・拳で握る剣
HERO=dict(B,eyeDown=1,mouthDown=1,bangDown=1,noMouth=True,collar=True,grip=True)

if __name__=='__main__':
    import sys, os
    out=sys.argv[1] if len(sys.argv)>1 else os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','img','hero.png')
    draw(HERO).save(out)
