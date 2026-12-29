# 원본 사진에서 벽·옥상 재료(이어 붙는 타일)를 뽑습니다: 띠창 24m, 창 24m, 유리 17.4x24m, 옥상 12.8m
from rect import *
from PIL import Image
ns={'np':np,'cv2':cv2,'v0':np.arange(256,dtype=np.float32)}; exec(open('/home/claude/world/look_src.py').read(),ns); look=ns['look']; OUT='/home/claude/xict-real/public/world/'
rng=np.random.default_rng(4); N=1024
def flat(t,s=.16):   # 큰 얼룩(조명 차이)만 고르게
    f=t.astype(np.float32); h,w=f.shape[:2]; q=cv2.resize(f,(48,48),interpolation=cv2.INTER_AREA); p=cv2.GaussianBlur(np.tile(q,(3,3,1)),(0,0),48*s)[48:96,48:96]; b=cv2.resize(np.tile(p,(3,3,1)),(w*3,h*3))[h:2*h,w:2*w]; return (f*(p.mean((0,1))/b)).clip(0,255).astype(np.uint8)
def wrap(t,k=10):     # 좌우 이음매 부드럽게
    return t
def save(t,n,sh=.5):
    t=cv2.resize(t,(N,N),interpolation=cv2.INTER_CUBIC if t.shape[0]<N else cv2.INTER_AREA); b=cv2.GaussianBlur(t,(0,0),1.6,borderType=cv2.BORDER_WRAP if 0 else cv2.BORDER_REFLECT); t=cv2.addWeighted(t,1+sh,b,-sh,0); t=look(t); Image.fromarray(t[...,::-1]).save(OUT+n+'.webp',quality=84); return t
pp=42
# A 띠창: 15칸(1.6m)×6층, 층 위치는 땅 기준 4m 배수
def fix(n,O,U,V,w,h): return rect(n,O,U,V,w,h,pp)
A=fix('p3',(28.2,36,-24.55),(1,0,0),(0,-1,0),24,24); A=flat(A)
# B 창 난 벽: 10칸(2.4m)×6층
b1=fix('p3',(24.98,12,-23),(1,0,0),(0,-1,0),24,4); b1b=fix('p3',(32.18,12,-23),(1,0,0),(0,-1,0),24,4)
def C(z,y): return fix('p3',(-23,y,z),(0,0,-1),(0,-1,0),24,4)
res=[]
for z0 in np.arange(29.5,32,.1): res.append((z0,C(z0,12)))
# 창 위치가 b1 과 맞는 시작점
g=lambda t:cv2.cvtColor(t,6).astype(float).mean(0)-cv2.cvtColor(t,6).mean()
z0,c1=max(res,key=lambda r:(g(r[1])*g(b1)).sum()); c2=C(z0,8); print('C 시작',z0)
def match(t,r): return (t.astype(np.float32)*(np.percentile(r,75,axis=(0,1))/np.percentile(t,75,axis=(0,1)))).clip(0,255).astype(np.uint8)
c1,c2=match(c1,b1),match(c2,b1); s=lambda t,k:np.roll(t,int(k*2.4*pp),1); B=np.vstack([b1,s(c1,3),s(b1,5),s(c1,8),s(b1,2),s(c1,5)]); B=flat(B,.25)
# G 유리: 한 칸씩 잘라 섞음
G=cv2.imread('G.png'); bl=[]
for y0,x0,n in((380,200,4),(500,157,5),(618,113,4),(738,70,5)):
    for i in range(n): x=x0+i*43.6; bl.append(cv2.resize(G[y0:y0+120,int(round(x)):int(round(x+43.6))],(64,176),interpolation=cv2.INTER_CUBIC))
bl=[b for b in bl if not ((b[...,2]>200)&(b[...,1]<90)&(b[...,0]>200)).any()]; print('유리 조각',len(bl)); m=np.mean([b.mean((0,1)) for b in bl],0)*1.12; bl=[(b*(1+.75*(m/b.mean((0,1))-1))).clip(0,255).astype(np.uint8) for b in bl]
rows=[]; last=None
for r in range(6):
    o=[]; 
    for c in range(12):
        ch=[i for i in range(len(bl)) if (not o or i!=o[-1]) and (last is None or i!=last[c])]; o.append(int(rng.choice(ch)))
    last=o; rows.append(np.hstack([bl[i] for i in o]))
Gt=np.vstack(rows)
# R 옥상: 조각을 겹쳐 짜 맞춤
R=cv2.imread('R.png').astype(np.float32); src=R[95:800,300:402]; n=384; acc=np.zeros((n,n,3)); W=np.zeros((n,n,1)); k=96; win=np.minimum(np.minimum(np.arange(k),np.arange(k)[::-1]),22)/22.; win=(win[:,None]*win[None])[...,None]+1e-3
for yy in range(0,n,48):
    for xx in range(0,n,48):
        a=int(rng.integers(0,src.shape[0]-k)); a-=a%10; b=int(rng.integers(0,src.shape[1]-k+1)); p=src[a:a+k,b:b+k]; p=p*(src.mean((0,1))/p.mean((0,1)))**.7; iy=(np.arange(k)+yy)%n; ix=(np.arange(k)+xx)%n; w=win**3; acc[np.ix_(iy,ix)]+=p*w; W[np.ix_(iy,ix)]+=w
Rt=(acc/W).clip(0,255).astype(np.uint8)
T=[save(A,'w0'),save(B,'w1'),save(Gt,'w2',.4),save(Rt,'w3',.8)]
print([t.mean((0,1))[::-1].round() for t in T]); cv2.imwrite('/tmp/vid/c.jpg',np.vstack([np.hstack([cv2.resize(np.tile(t,(1,2,1)),(1000,500)) for t in T[:2]]),np.hstack([cv2.resize(np.tile(t,(1,2,1)),(1000,500)) for t in T[2:]])]))
