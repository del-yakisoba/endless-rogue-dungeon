# バイオームのタイル（24x24）をコードで描く。実行すると img/tiles.png を書き出す（要 Pillow）
# python3 tools/tiles_sprite.py [出力先]
# 行：草原・森林・沼地・サバンナ・荒野・洞窟・火山・メサ・礫砂漠・砂砂漠・雪原砂漠（深く潜る順）。
# 列：床8種・通路8種・壁の上面4種・壁の側面4種・水2種・溶岩2種・氷2種
# マスの境目の影（角のかたまり・途切れた辺）はゲーム側（js/render.js）で、交点の座標から決めて描く
# 4バイオームを同じ作りで描く：床＝地の色＋明暗1段ずつ＋小さなモチーフ数個／壁＝上面＋縁の光＋側面＋足元の影
from PIL import Image, ImageDraw
import random
N=24
def hx(h): h=h.lstrip('#'); return tuple(int(h[i:i+2],16) for i in (0,2,4))+(255,)
OUT=hx('#1a1422')   # 主人公の輪郭と同じ色で影を締める
BIOMES={
 '草原':dict(f='#5c9a48',fl='#73b05a',fd='#4b863b',top='#23402a',topd='#1b3321',lip='#6aae58',face='#3f7c3c',faced='#326634',motif='grass'),
 '洞窟':dict(f='#66574a',fl='#7b6a5a',fd='#54473b',top='#221c18',topd='#1a1512',lip='#7d6b58',face='#4e4136',faced='#40352c',motif='pebble'),
 '火山':dict(f='#4a3b3a',fl='#5d4b49',fd='#3b2f2e',top='#170f0f',topd='#100a0a',lip='#5e4845',face='#3a2c2a',faced='#2c2120',motif='ember'),
 '砂砂漠':dict(f='#cfa96e',fl='#e2c28a',fd='#b48e57',top='#4a321e',topd='#3a2717',lip='#dca66a',face='#b37a42',faced='#986537',motif='ripple'),
 '森林':dict(f='#3f6e3a',fl='#4f8446',fd='#33592f',top='#142a17',topd='#0e1f11',lip='#4e7a3e',face='#5a3d28',faced='#46301f',motif='leaf',wall='trunk'),
 '沼地':dict(water='#3b5246',waterL='#5f7a68',waterD='#2c3e35',f='#4e5a3a',fl='#5f6c47',fd='#3e482e',top='#1e2418',topd='#161b12',lip='#5d6a3f',face='#3d4a2c',faced='#2f3a22',motif='puddle',wall='reed'),
 'サバンナ':dict(f='#b39a4f',fl='#c9b062',fd='#98823f',top='#4a4322',topd='#3a351a',lip='#c4ab5c',face='#8a7a3a',faced='#74662f',motif='grass',wall='grass',noflower=True),
 '荒野':dict(f='#8d7a62',fl='#a08c72',fd='#77664f',top='#2e2720',topd='#241e18',lip='#a38f74',face='#6e5e4b',faced='#5b4d3d',motif='crack',wall='pebble'),
 'メサ':dict(f='#b8673f',fl='#cc7b50',fd='#9a5333',top='#4a2416',topd='#3a1b10',lip='#d98a5c',face='#a8552f',faced='#8a4426',motif='pebble',wall='ripple'),
 '礫砂漠':dict(f='#a39a86',fl='#b8af9a',fd='#857d6b',top='#35302a',topd='#29251f',lip='#bdb49e',face='#7d7564',faced='#665f50',motif='gravel',wall='pebble'),
 '雪原砂漠':dict(f='#d9e2ea',fl='#f1f5f8',fd='#b6c4d1',top='#3a4655',topd='#2d3744',lip='#eef3f7',face='#9fb1c2',faced='#8597aa',motif='ripple',wall='ice'),
}
def floor(b,s,tx=0,ty=0):
    R=random.Random(s); P={k:hx(v) for k,v in b.items() if isinstance(v,str) and v.startswith('#')}
    im=Image.new('RGBA',(N,N),P['f']); p=im.load()
    spots=[(R.randint(2,19),R.randint(3,19)) for _ in range(R.randint(2,3))]
    for x,y in spots:
        m=b['motif']
        if m=='grass':                                   # 草：V字の小さな束
            for dx,dy,c in ((0,0,'fd'),(1,-1,'fl'),(2,0,'fd'),(1,0,'fd')): p[x+dx,y+dy]=P[c]
        elif m=='pebble':                                # 小石：明るい上と暗い下
            for dx,dy,c in ((0,0,'fl'),(1,0,'fl'),(0,1,'fd'),(1,1,'fd')): p[x+dx,y+dy]=P[c]
        elif m=='ember':                                 # ひびと小さな残り火
            for dx,dy in ((0,0),(1,0),(2,1),(3,1)): p[x+dx,y+dy]=P['fd']
            if R.random()<0.5: p[x+1,y]=hx('#ff8a2a'); p[x+2,y+1]=hx('#c2401a')
        elif m=='ripple':                                # 風紋：短い横線
            for dx in range(4): p[x+dx,y]=P['fd']; p[x+dx,y-1]=P['fl'] if dx in (1,2) else p[x+dx,y-1]
        elif m=='leaf':                                  # 落ち葉
            for dx,dy,c in ((0,0,'fl'),(1,0,'fl'),(1,1,'fd'),(2,1,'fd')): p[x+dx,y+dy]=P[c]
        elif m=='puddle':                                # 水たまり（ときどき）か小さな草
            if R.random()<0.45:
                for dx,dy in ((0,0),(1,0),(2,0),(-1,1),(0,1),(1,1),(2,1),(3,1),(0,2),(1,2),(2,2)): p[x+dx,y+dy]=hx('#2c3b38')
                p[x,y]=hx('#6b8a80'); p[x+1,y]=hx('#4d6660')
            else:
                for dx,dy,c in ((0,0,'fd'),(1,-1,'fl'),(2,0,'fd')): p[x+dx,y+dy]=P[c]
        elif m=='crack':                                 # 乾いたひび
            for dx,dy in ((0,0),(1,0),(2,1),(3,1),(3,2)): p[x+dx,y+dy]=P['fd']
            p[x+2,y]=P['fl']
        elif m=='gravel':                                # 小さな礫がたくさん
            for _ in range(3):
                gx,gy=x+R.randint(-2,2),y+R.randint(-2,2); p[gx,gy]=P['fl']; p[gx,gy+1]=P['fd']
    if b['motif']=='grass' and not b.get('noflower') and R.random()<0.25:          # たまに花
        x,y=R.randint(4,18),R.randint(4,18); c=hx(R.choice(['#f2e27a','#f6f2ea','#e98aa8']))
        for dx,dy in ((0,-1),(-1,0),(1,0),(0,1)): p[x+dx,y+dy]=c
        p[x,y]=hx('#f0a63c')
    if EDGES: natural_edges(p,P,b['motif'],s,tx,ty)
    return im

CLUMPS=[  # 交点のかたまりの形（(0,0)＝交点の右下のドット）
 ((-1,-1),(0,0)), ((-1,0),(0,-1),(0,0)), ((-2,-1),(-1,-1),(0,-1),(1,0)), ((-1,-2),(-1,-1),(0,0),(0,1)),
 ((-1,-1),(0,-1),(-1,0),(0,0),(1,0)), ((0,0),), ((-1,-1),(0,-1),(1,-1),(-1,0)), ((-2,0),(-1,0),(-1,-1),(0,0),(0,1)),
]
def natural_edges(p,P,m,s,tx=0,ty=0):
    # マスの境目を自然に：角（4マスが接する点）に小さなかたまり、辺は途切れ途切れの影
    R=random.Random(s*7+3)
    sh=P['fd']; hl=P['fl']
    def dot(x,y,c):
        if 0<=x<N and 0<=y<N: p[x,y]=c
    # 角：交点ごとに形を決め（周りの4マスで同じ形になるよう交点の座標から決める）、自分のマスにかかる分だけ描く
    for ix in (tx,tx+1):
        for iy in (ty,ty+1):
            h=(ix*73856093 ^ iy*19349663) & 0xffff
            shape=CLUMPS[h%len(CLUMPS)]
            for k,(ox,oy) in enumerate(shape):
                lx=(ix-tx)*N+ox; ly=(iy-ty)*N+oy
                c=sh
                if m=='grass' and k==len(shape)-1 and (h>>4)%2: c=hl   # 草むらの先が明るい
                if m=='ember' and k==0 and (h>>5)%3==0: c=hx('#c2401a')
                dot(lx,ly,c)
    # 辺：右と下だけ描く（左と上は隣のマスの右と下）。2〜4ドットの影を、すき間をあけて並べ、少し波打たせる
    for edge in ('r','b'):
        i=3
        while i<N-3:
            run=R.randint(2,4)
            if R.random()<0.55:
                for k in range(run):
                    if i+k>=N-3: break
                    off=R.choice((0,0,1))
                    if edge=='r': dot(N-1-off,i+k,sh); 
                    else: dot(i+k,N-1-off,sh)
                    if m=='grass' and k==run//2:        # 草の影の上に葉先
                        if edge=='r': dot(N-2-off,i+k-1,hl)
                        else: dot(i+k,N-2-off,hl)
            i+=run+R.randint(2,4)
def path(b,s,tx=0,ty=0):                                 # 通路は床を一段暗く
    im=floor(b,s+500,tx,ty); p=im.load()
    for y in range(N):
        for x in range(N):
            r,g,bb,a=p[x,y]; p[x,y]=(int(r*0.82),int(g*0.82),int(bb*0.82),255)
    return im
def wall_top(b,s):
    R=random.Random(s); P={k:hx(v) for k,v in b.items() if isinstance(v,str) and v.startswith('#')}
    im=Image.new('RGBA',(N,N),P['top']); p=im.load()
    for _ in range(2):
        x,y=R.randint(2,19),R.randint(2,19)
        for dx,dy in ((0,0),(1,0),(0,1)): p[x+dx,y+dy]=P['topd']
    return im
def wall_face(b,s):                                       # 上半分は上面、下半分が部屋に面した側面
    R=random.Random(s); P={k:hx(v) for k,v in b.items() if isinstance(v,str) and v.startswith('#')}
    im=wall_top(b,s); p=im.load(); y0=12
    for x in range(N):
        p[x,y0]=P['lip']
        for y in range(y0+1,N-1): p[x,y]=P['face']
        p[x,N-1]=OUT
    m=b.get('wall',b['motif'])
    for x in range(N):                                     # 側面の模様（同じ密度で素材だけ変える）
        if m=='grass':   # 茂みの丸いでこぼこ
            if x%6 in (0,5): p[x,y0]=P['top']; p[x,y0+1]=P['lip']
            if x%6==3: p[x,y0+5]=P['faced']; p[x,y0+6]=P['faced']
        elif m=='pebble':  # 岩のブロック
            if (x+(s%3)*2)%8==0:
                for y in range(y0+1,N-1): p[x,y]=P['faced']
            p[x,y0+6]=P['faced'] if x%8<4 else p[x,y0+6]
        elif m=='ember':   # 黒い岩に溶岩のすじ
            if (x+s)%9==0:
                for y in range(y0+2,N-1): p[x,y]=hx('#ff7a1f') if y%3 else hx('#c2401a')
            if x%7==3: p[x,y0+4]=P['faced']
        elif m=='ripple':  # 砂岩の地層
            p[x,y0+4]=P['faced']; p[x,y0+8]=P['faced']
            if (x+s)%10==0: p[x,y0+6]=P['lip']
        elif m=='trunk':   # 木の幹が並ぶ
            if (x+s)%8 in (0,6,7):
                for y in range(y0+1,N-1): p[x,y]=P['faced']
            if (x+s)%8==3 and x%2==0: p[x,y0+5]=P['faced']
            if (x+s)%8 in (6,7,0): p[x,y0]=P['top']
        elif m=='reed':    # 葦とぬかるみ
            if (x+s)%3==0:
                for y in range(y0+1,y0+1+(x*7+s)%6+2): p[x,y]=P['lip']
            p[x,N-2]=P['faced']
        elif m=='ice':     # 氷の岩：斜めの光
            for y in range(y0+1,N-1):
                if (x+y+s)%9==0: p[x,y]=P['lip']
                elif (x+y+s)%9==1: p[x,y]=P['faced']
    return im

# ===== 地形：水・溶岩・氷（どのバイオームも同じ作り。水の色だけバイオームで変えられる） =====
def water(b,s):
    R=random.Random(s); base=hx(b.get('water','#3d7bb8')); L=hx(b.get('waterL','#79b0dc')); D=hx(b.get('waterD','#2f6399'))
    im=Image.new('RGBA',(N,N),base); p=im.load()
    for _ in range(3):                                     # さざ波：短い横線と下の影
        x,y=R.randint(1,17),R.randint(3,20)
        for dx in range(R.randint(3,5)): p[x+dx,y]=L; p[x+dx,y+1]=D
    for _ in range(4): p[R.randint(0,23),R.randint(0,23)]=D
    return im
def lava(b,s):
    R=random.Random(s); im=Image.new('RGBA',(N,N),hx('#d8481a')); p=im.load()
    for _ in range(5):                                     # 冷えた殻（暗いすじ）
        x,y=R.randint(0,20),R.randint(0,22)
        for dx in range(R.randint(2,4)): p[min(23,x+dx),y]=hx('#7a2410'); p[min(23,x+dx),min(23,y+1)]=hx('#a8331a')
    for _ in range(3):                                     # 明るく沸く点
        x,y=R.randint(1,21),R.randint(1,21)
        for dx,dy in ((0,0),(1,0),(0,1),(1,1)): p[x+dx,y+dy]=hx('#ffb347')
        p[x,y]=hx('#ffe08a')
    return im
def ice(b,s):
    R=random.Random(s); im=Image.new('RGBA',(N,N),hx('#bfe3f2')); p=im.load()
    for _ in range(2):                                     # 斜めの光
        x,y=R.randint(2,14),R.randint(2,14)
        for i in range(R.randint(4,7)): p[x+i,min(23,y+i)]=hx('#f4fbff')
    for _ in range(2):                                     # 細いひび
        x,y=R.randint(2,18),R.randint(2,18)
        for i in range(4): p[min(23,x+i),min(23,y+(i%2))]=hx('#8fc3da')
    for i in range(N): p[N-1,i]=hx('#a6d2e6'); p[i,N-1]=hx('#a6d2e6')   # マス目：ごく薄く
    return im

EDGES=False
ORDER=['草原','森林','沼地','サバンナ','荒野','洞窟','火山','メサ','礫砂漠','砂砂漠','雪原砂漠']
def sheet():
    out=Image.new('RGBA',(N*30,N*len(ORDER)),(0,0,0,0))
    for r,name in enumerate(ORDER):
        b=BIOMES[name]
        for i in range(8): out.paste(floor(b,1000+i*37),(i*N,r*N))
        for i in range(8): out.paste(path(b,2000+i*37),((8+i)*N,r*N))
        for i in range(4): out.paste(wall_top(b,3000+i*37),((16+i)*N,r*N))
        for i in range(4): out.paste(wall_face(b,4000+i*37),((20+i)*N,r*N))
        for i in range(2): out.paste(water(b,5000+i*37+r),((24+i)*N,r*N))
        for i in range(2): out.paste(lava(b,6000+i*37+r),((26+i)*N,r*N))
        for i in range(2): out.paste(ice(b,7000+i*37+r),((28+i)*N,r*N))
    return out

if __name__=='__main__':
    import sys, os
    out=sys.argv[1] if len(sys.argv)>1 else os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','img','tiles.png')
    sheet().save(out)
