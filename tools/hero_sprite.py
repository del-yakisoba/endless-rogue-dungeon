# 主人公のドット絵（24x24、正面・背面・左・右）をコードで描く。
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
    st=v.get('step',0)                         # 歩き：0=直立、1/-1=左右の足を出したコマ。すそと髪先が揺れる
    # 背中側のマント
    for y in range(13,22):
        w=4+ (y-13)//2; o=st if y>=20 else 0
        for x in range(12-w+o,12+w+o):
            put(x,y,P['cloak'] if x not in (12-w+o,12+w-1+o) else P['cloakS'])
    # ポニーテール
    if v.get('pony'):
        for y in range(5,14):
            o=st if y>=10 else 0
            for x in range(18+o,(21 if y<11 else 20)+o):
                put(x,y,P['hairS'] if y>9 else P['hair'])
    # 後ろ結びのポニーテール（ponyC）：斜め前では向きと反対側に尻尾がのぞく
    if v.get('ponyC') and v.get('turn'):
        for y in range(5,14):
            o=-st if y>=10 else 0
            for x in range(3+o,(6 if y<11 else 5)+o): put(x,y,P['hair'] if y<=9 else P['hairS'])
        for y in range(6,10): put(4,y,hexc(v['pal']['hairH']))
    # 頭（顔）
    cx,cy,rx,ry=11.5,8.5,6.6,6.2
    for y in range(N):
        for x in range(N):
            if ((x-cx)/rx)**2+((y-cy)/ry)**2<=1: put(x,y,P['skin'])
    # 髪：上半分＋横髪＋前髪のギザギザ
    for y in range(N):
        for x in range(N):
            if ((x-cx)/(rx+0.6))**2+((y-cy)/(ry+0.6))**2<=1:
                bd=v.get('bangDown',0); t=v.get('turn',0); bang = y<=6+bd or (y==7+bd and x-t in (7,8,10,13,15,16)) or ((x<=6-t or x>=17) and y<=12)   # turn：斜め前を向くと手前の横髪が細く、毛先がずれる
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
            for x in (6-v.get('turn',0),17):
                if isH(x,y): put(x,y,D)
        # ポニーテール：つやと結び目のリボン
        if v.get('pony'):
            for y in range(6,10):
                if isH(19,y): put(19,y,H)
            for y in range(10,14):
                x=19+st
                if isH(x,y): put(x,y,D)
            Rb=hexc(v['pal']['ribbon']); Rs=hexc(v['pal']['ribbonS'])
            for x,y in ((17,4),(17,5),(17,6),(19,4),(19,5),(19,6),(20,5)): put(x,y,Rb)   # 蝶結びの輪
            for x,y in ((17,6),(19,6)): put(x,y,Rs)
            put(18,5,Rs)                                                                     # 結び目
            for x,y in ((18,6),(18,7),(19,7)): put(x,y,Rb)                                   # 垂れ
    if v.get('ponyC'):
        Rb=hexc(v['pal']['ribbon']); Rs=hexc(v['pal']['ribbonS'])
        if v.get('turn'):                      # リボンは尻尾の根元（向かって左上）
            for x,y in ((3,4),(3,5),(5,4),(5,5),(2,5),(2,4),(2,6),(1,5),(3,3),(5,3),(3,6),(4,6),(4,7)): put(x-(st if y>=6 else 0),y,Rb)   # 垂れは歩くと揺れる
            put(4,5,Rs); put(4,4,Rs)
        else:                                  # 正面：頭の後ろからリボンの輪が左右にのぞく
            k=v.get('ribbonIn',2)               # 輪を頭の中心へ寄せる量
            up=1 if k>=2 else 0                 # 正面のリボンは歩いても揺らさない
            for x,y in ((4,4),(5,3),(4,3),(3,3),(3,4),(4,2),(5,2)): put(x+k,y-up,Rb); put(23-x-k,y-up,Rb)
            put(4+k,4-(1 if k>=2 else 0),Rs); put(19-k,4-(1 if k>=2 else 0),Rs)
            tuft=v.get('tuft',0)                # 頭の上からポニーテールの根元がのぞく（1＝低め、2＝高め）
            if tuft:
                Hh=hexc(v['pal']['hairH'])
                for x in (10,11,12,13): put(x,1,P['hair'])
                if tuft>=2:
                    for x in (11,12): put(x,0,P['hair'])
                    put(11,0,Hh)
                put(11,1,Hh)
                for x in (10,11,12,13): put(x,2,Rs)     # リボンの濃い青で根元と頭頂部を分ける
    if v.get('ahoge'):
        put(12,1,P['hair']); put(13,0,P['hair']); put(11,2,P['hair'])
    # 目・ハイライト・ほお・口
    ey=v.get('eyeDown',0); my=v.get('mouthDown',0)
    t=v.get('turn',0)                          # 斜め前：顔のパーツを向く側へ寄せ、奥のほっぺは隠れる
    if v.get('hurt'):                          # 痛っ：目を「＞＜」に、口を開ける
        for ex,d in ((8+t,1),(15+t,-1)):
            c=ex+(d if d>0 else 0)
            put(c-1 if d>0 else c+1,9+ey,P['eye']); put(c,10+ey,P['eye']); put(c-1 if d>0 else c+1,11+ey,P['eye'])
        put(11+t,12+my,P['mouth']); put(12+t,12+my,P['mouth'])
    else:
        for ex,d in ((8+t,1),(15+t,-1)):
            put(ex,9+ey,P['eye']); put(ex,10+ey,P['eye']); put(ex+d,10+ey,P['eye'])
            put(ex+d,9+ey,hexc('#ffffff'))
        if not v.get('noMouth'): put(11,12+my,P['mouth'])
    put(7+t,11+ey,P['blush'])
    if not t: put(16,11+ey,P['blush'])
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
    # 足（ブーツ）：歩きのコマでは片足を上げる
    for x in (9,10,13,14):
        put(x,21,P['boot'])
        if not ((st==1 and x<12) or (st==-1 and x>12)): put(x,22,P['boot'])
    if v.get('turn') and v.get('diagSword'):
        # 斜め前：剣先を向く方向（右下）へ突き出して構える。左手は体の横
        put(7,18,P['skin'])
        for x,y in ((17,18),(18,19),(19,20),(20,21)): put(x,y,P['blade'])
        for x,y in ((17,19),(18,20),(19,21)): put(x,y,P['bladeS'])
        put(21,22,hexc('#ffffff'))                                          # 剣先
        for x,y in ((15,18),(16,17),(17,16)): put(x,y,P['hilt'])            # つば
        for x,y in ((14,16),(15,16),(15,15)): put(x,y,P['skin'])            # 拳
        put(14,15,P['hilt'])                                                # 柄頭
    elif v.get('grip'):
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
HERO=dict(B,eyeDown=1,mouthDown=1,bangDown=1,noMouth=True,collar=True,grip=True,
          pony=False,ponyC=True,ribbonIn=3,tuft=2)   # 後ろ結びの高いポニーテール＋大きなリボン

# ===== 背面・横向き =====
P={k:hexc(c) for k,c in HERO['pal'].items()}
W_=hexc('#ffffff')
def canvas(): return [[None]*N for _ in range(N)]
def outline(g):
    img=Image.new('RGBA',(N,N),(0,0,0,0))
    for y in range(N):
        for x in range(N):
            if g[y][x]: img.putpixel((x,y),g[y][x])
    out=img.copy()
    for y in range(N):
        for x in range(N):
            if not g[y][x] and any(0<=x+dx<N and 0<=y+dy<N and g[y+dy][x+dx] for dx,dy in ((1,0),(-1,0),(0,1),(0,-1))):
                out.putpixel((x,y),OUT)
    return out
def ell(cx,cy,rx,ry,x,y): return ((x-cx)/rx)**2+((y-cy)/ry)**2<=1

def back(st=0, turn=0, diagSword=False, ponyC=False):
    g=canvas()
    def put(x,y,c):
        if 0<=x<N and 0<=y<N: g[y][x]=c
    # マント（背中全体を覆い、足元まで隠す）
    for y in range(13,23):
        w=4+(y-13)//2; o=st if y>=20 else 0
        for x in range(12-w+o,12+w+o): put(x,y,P['cloakS'] if x in (12-w+o,12+w-1+o) else P['cloak'])
    for y in range(15,22): put(12,y,P['cloakS'])                 # 背中のひだ
    # ポニーテール（正面と左右反対＝向かって左の後頭部）※頭より先に描いて頭の後ろへ
    if not ponyC or turn:                      # 斜め後ろは尻尾をサイドテールの位置まで大きく振る
        for y in range(5,16 if ponyC else 14):
            o=-st if y>=10 else 0
            for x in range(3+o+(1 if y>=14 else 0),(6 if y<11 else 5)+o):
                put(x,y,P['hair'] if y<=9 else P['hairS'])
        for y in range(6,10): put(4,y,P['hairH'])
    # 頭：全部髪
    cx,cy,rx,ry=11.5,8.5,6.9,6.6
    for y in range(N):
        for x in range(N):
            if ell(cx,cy,rx,ry,x,y) and y<=14: put(x,y,P['hair'])
    for y in range(N):
        for x in range(N):
            if g[y][x]==P['hair'] and x>=6 and (x>=16 or y>=12): put(x,y,P['hairS'])
    for x,y in ((9,4),(10,3),(11,3)): put(x,y,P['hairH'])        # つや
    for x,y in ((9,6),(9,7),(12,5),(12,6),(12,7),(14,7),(14,8)): put(x,y,P['hairS'])  # 毛束の筋
    # 首元の襟
    for x in range(9,15): put(x,14,P['cloak'])
    if turn:                                   # 斜め後ろ：向く側の頬がのぞく
        for x,y in ((17,10),(17,11),(18,11),(17,12),(18,12),(16,13),(17,13)): put(x,y,P['skin'])
        put(18,12,P['blush'])
    if ponyC and not turn:
        # 後ろ結び：頭の真後ろに尻尾とリボン
        c=11
        for y in range(6,19):
            o=(-st if y>=12 else 0)
            for x in range(c-1+o+(1 if y>=17 else 0),c+2+o if y<14 else c+1+o): put(x,y,P['hair'] if y<=10 else P['hairS'])
        for y in range(7,10): put(c,y,P['hairH'])
        for x,y in ((c-2,3),(c-3,4),(c-2,4),(c-4,5),(c-3,5),(c-2,5),(c-3,6),(c-2,6),
                    (c+2,3),(c+3,4),(c+2,4),(c+4,5),(c+3,5),(c+2,5),(c+3,6),(c+2,6),(c-1,7),(c+1,7)):
            put(x,y,P['ribbon'])                                                # 背面のリボンは歩いても揺らさない
        for x,y in ((c-1,5),(c,5),(c+1,5),(c,4),(c,6)): put(x,y,P['ribbonS'])
    else:
        # リボン（ポニーテールの根元）
        big=ponyC
        for x,y in ((3,4),(3,5),(3,6),(5,4),(5,5),(5,6),(2,5))+(((2,4),(2,6),(1,5),(3,3),(5,3),(6,4),(6,5)) if big else ()): put(x,y,P['ribbon'])
        for x,y in ((3,6),(5,6)): put(x,y,P['ribbonS'])
        put(4,5,P['ribbonS'])
        for x,y in ((4,6),(4,7),(3,7))+(((5,7),(3,8)) if big else ()): put(x-(st if y>=7 else 0),y,P['ribbon'])   # 垂れが揺れる
    if turn and diagSword:
        # 斜め後ろ：剣先を向く方向（右上）へ突き出して構える
        for x,y in ((18,14),(19,13),(20,12),(21,11)): put(x,y,P['blade'])
        for x,y in ((19,14),(20,13),(21,12)): put(x,y,P['bladeS'])
        put(22,10,W_)                                                       # 剣先
        for x,y in ((16,14),(17,15),(18,16)): put(x,y,P['hilt'])            # つば
        for x,y in ((16,16),(15,16),(16,17)): put(x,y,P['skin'])            # 拳
        put(15,17,P['hilt'])                                                # 柄頭
        return outline(g)
    # 手と剣（正面の反対側＝向かって右）
    for y in range(9,16): put(19,y,P['blade'] if y>9 else W_); put(20,y,P['bladeS']) if y>10 else None
    for x in (18,19,20,21): put(x,16,P['hilt'])
    put(19,17,P['grip']); put(19,19,P['hilt'])
    for x in (18,19,20): put(x,18,P['skin'])
    put(17,18,P['cloakS'])
    return outline(g)

def side(eyeBack=1, st=0, bigRibbon=False, hurt=False):   # 右向き。左向きは左右反転。st：歩きのコマ。hurt：痛っの顔
    g=canvas()
    def put(x,y,c):
        if 0<=x<N and 0<=y<N: g[y][x]=c
    # 後ろにたなびくマント
    for y in range(13,22):
        x0=8-(y-13)//2 + (st if y>=19 else 0)                     # すそがはためく
        for x in range(x0,13): put(x,y,P['cloakS'] if x==x0 else P['cloak'])
    # 体（前側は白い服）
    for y in range(15,21):
        for x in range(11,15): put(x,y,P['cloth'] if x<14 else P['clothS'])
    for x in range(11,15): put(x,18,P['belt'])
    # 足：1＝前後に開く、-1＝後ろ足を上げる
    legs={0:(10,11,13,14),1:(9,10,14,15),-1:(10,11,13,14)}[st]
    for x in legs:
        put(x,21,P['boot'])
        if not (st==-1 and x<12): put(x,22,P['boot'])
    # 頭
    cx,cy,rx,ry=11.5,8.5,6.6,6.2
    for y in range(N):
        for x in range(N):
            if ell(cx,cy,rx,ry,x,y): put(x,y,P['skin'])
    for y in range(N):
        for x in range(N):
            if ell(cx,cy,rx+0.6,ry+0.6,x,y):
                hair = y<=8 or (y==9 and x in (12,13,15,16)) or (x<=9 and y<=13) or (x<=10 and y<=10)   # 前髪を1ドット長く
                if hair: put(x,y,P['hairS'] if (x<=6 and y>=6) or y>=12 or (y==9 and x>=11) else P['hair'])
    for x,y in ((10,3),(11,3),(12,3)): put(x,y,P['hairH'])
    for x,y in ((13,6),(13,7),(15,6),(15,7),(8,8),(8,9),(10,6),(10,7)): put(x,y,P['hairS'])
    for y in range(8,13): put(9,y,P['hairD']) if g[y][9]==P['hairS'] else None
    for x,y in ((15,8),(14,9),(15,9),(13,9)): put(x,y,P['skin'])   # 目の上と目の白の左上は前髪を元の長さに
    put(12,9,P['hair'])
    # 首元の襟
    for y in range(13,15):
        for x in range(N):
            if g[y][x]==P['skin'] and y>=14: put(x,y,P['cloak'])
    # 目・ほお
    e=16-eyeBack
    if hurt: put(e-1,10,P['eye']); put(e,11,P['eye']); put(e-1,12,P['eye']); put(e+1,13,P['mouth'])   # 「＞」の目と開いた口
    else: put(e,10,P['eye']); put(e,11,P['eye']); put(e-1,11,P['eye']); put(e-1,10,W_)
    put(e-2,12,P['blush']); put(e-3,12,P['blush'])   # ほっぺは目より後頭部側に横2ドット
    # ポニーテール（後ろへ）
    for y in range(4,14):
        o=-st if y>=9 else 0                                          # 髪先が揺れる
        for x in range(3+o,6+o):
            if not (y>11 and x==3+o): put(x,y,P['hair'] if y<9 else P['hairS'])
    for y in range(5,9): put(4,y,P['hairH'])
    for x,y in ((5,3),(6,3),(5,4),(6,4),(6,5),(5,5),(7,4))+(((4,2),(5,2),(4,3),(7,3),(8,4),(7,5),(5,6),(6,6)) if bigRibbon else ()): put(x-(st if y>=5 else 0),y,P['ribbon'])   # 歩くと下側が揺れる
    put(6,4,P['ribbonS'])
    # 剣先より前の顔の端は前髪に（横顔のシルエットを髪で締める）
    for y in (8,9):
        if g[y][18]==P['skin']: put(18,y,P['hair'])
    if g[8][17]==P['skin']: put(17,8,P['hair'])                     # 剣先の上も前髪
    # 前に出した手と剣
    for y in range(9,16): put(17,y,P['blade'] if y>9 else W_); put(18,y,P['bladeS']) if y>10 else None
    for x in (16,17,18,19): put(x,16,P['hilt'])
    put(17,17,P['grip']); put(17,19,P['hilt'])
    for x in (16,17,18): put(x,18,P['skin'])
    put(15,18,P['cloth'])
    return outline(g)


# 斜めの絵で剣を向きへ突き出す構えにするか
DIAG_SWORD=True

def sheet(diag_sword=None):
    """img/hero.png：24x24。横に8つ（下・上・左・右・左下・右下・左上・右上）、縦に4段（直立・歩きA・歩きB・痛っ）"""
    out=Image.new('RGBA',(N*8,N*4),(0,0,0,0))
    for row,st in enumerate((0,1,-1)):
        pc=HERO.get('ponyC',False)
        fr=draw(dict(HERO,step=st)); bk=back(st,0,False,pc); rt=side(1,st,pc); lf=rt.transpose(Image.FLIP_LEFT_RIGHT)
        ds=DIAG_SWORD if diag_sword is None else diag_sword
        dr=draw(dict(HERO,step=st,turn=1,diagSword=ds)); dl=dr.transpose(Image.FLIP_LEFT_RIGHT)   # 右下・左下
        ur=back(st,1,ds,pc); ul=ur.transpose(Image.FLIP_LEFT_RIGHT)                                  # 右上・左上
        for i,im in enumerate((fr,bk,lf,rt,dl,dr,ul,ur)): out.paste(im,(i*N,row*N))
    # 4段目：痛っ（顔が見える向きだけ表情を変える。背中側はそのまま）
    pc=HERO.get('ponyC',False); ds=DIAG_SWORD if diag_sword is None else diag_sword
    fr=draw(dict(HERO,hurt=True)); rt=side(1,0,pc,True); dr=draw(dict(HERO,turn=1,diagSword=ds,hurt=True)); ur=back(0,1,ds,pc)
    for i,im in enumerate((fr,back(0,0,False,pc),rt.transpose(Image.FLIP_LEFT_RIGHT),rt,dr.transpose(Image.FLIP_LEFT_RIGHT),dr,ur.transpose(Image.FLIP_LEFT_RIGHT),ur)):
        out.paste(im,(i*N,3*N))
    return out

if __name__=='__main__':
    import sys, os
    args=[a for a in sys.argv[1:] if not a.startswith('--')]
    out=args[0] if args else os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','img','hero.png')
    sheet('--diag-sword' in sys.argv or None).save(out)
