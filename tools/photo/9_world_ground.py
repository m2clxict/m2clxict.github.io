# 바닥을 새로 깖: 색·재질·치수는 원본 사진에서, 차선·횡단보도·화살표는 다시 그려 또렷하게. near=카메라 가까운 구역(3.5cm), far=전체(7cm)
import cv2,numpy as np,json,os
from PIL import Image
src=open('/home/claude/xict-real/tools/photo/3_assets.py').read(); ns={'np':np,'cv2':cv2,'v0':np.arange(256,dtype=np.float32)}; i=src.index('def look'); j=src.index('# 물체 윤곽'); exec(src[i:j],ns); look=ns['look']
tone=lambda c: look(np.full((8,8,3),c,np.uint8))[4,4].astype(np.float32)
_k=cv2.imread('/home/claude/key/K4_station.png'); GRASS=look(np.full((8,8,3),np.median(_k[470:600,1420:1640].reshape(-1,3),0),np.uint8))[4,4].astype(np.float32); CONC=look(np.full((8,8,3),np.median(_k[770:800,1190:1260].reshape(-1,3),0),np.uint8))[4,4].astype(np.float32)
ASP,PAV,SLAB,GRN,SOIL,KERB,YEL,WHT=[tone(c) for c in ((139,142,145),(158,166,171),(172,181,187),(150,170,162),(62,88,98),(168,174,178),(92,168,222),(226,230,232))]
TREES=json.load(open('trees.json')); ZC=[z for z in range(-410,331,80)]; TY=np.tan(np.radians(16)); TX=TY*16/9; RC=4.6
rng=np.random.default_rng(5); NZ={k:rng.random((k,k)).astype(np.float32) for k in (512,509,503,251)}
def noise(X,Z,sz,k=512,ox=0): a=NZ[k]; return cv2.remap(a,np.mod(X/sz+ox,k-1).astype(np.float32),np.mod(Z/sz+ox*1.7,k-1).astype(np.float32),1)-.5
def fbm(X,Z,sz,ox=0): return noise(X,Z,sz,512,ox)+.5*noise(X,Z,sz/2.1,509,ox+3)+.25*noise(X,Z,sz/4.3,503,ox+7)
def render(X0,X1,Z0,Z1,S):
    w,h=int(round((X1-X0)/S)),int(round((Z1-Z0)/S)); X,Z=np.meshgrid(X0+(np.arange(w,dtype=np.float32)+.5)*S,Z0+(np.arange(h,dtype=np.float32)+.5)*S); zc=np.round((Z+10)/80)*80-10; dz=np.abs(Z-zc); ax=np.abs(X); aa=lambda d:np.clip(.5-d/S,0,1)  # d<0 안쪽
    M=lambda:np.zeros((h,w),np.float32)
    def poly(m,P,v=1.): cv2.fillPoly(m,[np.rint((np.array([[(x-X0)/S-.5,(z-Z0)/S-.5] for x,z in P]))*256).astype(np.int32)],v,cv2.LINE_AA,8)
    U8=lambda:np.zeros((h,w),np.uint8)
    def draw(L): m=U8(); [poly(m,p,255) for p in L]; return m.astype(np.float32)/255
    box=lambda x,z,a,b:[(x-a/2,z-b/2),(x+a/2,z-b/2),(x+a/2,z+b/2),(x-a/2,z+b/2)]
    # 차도까지의 거리(음수=차도 안). 모퉁이는 둥글게
    gs=(X>-294)&(X<-106)&(Z>161)&(Z<299); p1,p2=np.abs(ax-100)-6,np.abs(ax-200)-6; p2=np.where((X<0)&(Z>150),99,p2); v=np.minimum(np.minimum(ax-12,p1),p2); hz=np.where((zc==230)&(X<-106),99,dz-7)
    dr=np.where((v<RC)&(hz<RC),RC-np.hypot(np.minimum(v-RC,0),np.minimum(hz-RC,0)),np.minimum(v,hz)); dr=np.where(gs,9,dr); road=aa(dr)
    # 아스팔트
    g=fbm(X,Z,.045); n1=fbm(X,Z,.5,11); n2=fbm(X,Z,7,23); lane=np.where(dz>8,np.minimum(np.minimum(np.abs(ax-3.6),np.abs(ax-6.95)),np.abs(ax-10.2)),9); tr=np.exp(-((lane-.75)/.33)**2)
    A=1+.10*g+.035*n1+.075*n2-.035*tr; seam=np.exp(-(np.minimum(np.abs(ax-5.0),np.abs(ax-8.5))/.03)**2)*(fbm(X,Z,2.5,31)>-.1)*.10; ck=np.abs(fbm(X,Z,5.5,57)+.12*fbm(X,Z,.6,5)); crack=np.clip(1-ck/(.006+S*.05),0,1)*np.clip((fbm(X,Z,14,71)-.22)*6,0,1)*.16; A=A*(1-seam)*(1-crack); C=ASP*A[...,None]
    # 보도블록(0.5×0.25m)과 건물 앞 큰 판석
    row=np.floor(X/.25); zz=Z/.5+np.mod(row,2)*.5; f1,f2=np.mod(X/.25,1),np.mod(zz,1); jw=.012; j=np.maximum(np.clip(1-np.minimum(f1,1-f1)*.25/jw,0,1),np.clip(1-np.minimum(f2,1-f2)*.5/jw,0,1)); r=NZ[251][np.mod(row,251).astype(int),np.mod(np.floor(zz),251).astype(int)]-.5; fade=np.clip(.06/S,0,1)
    P=PAV*((1+.085*r*fade-.24*j*fade+.10*fbm(X,Z,.05,3)*fade+.06*n1+.09*fbm(X,Z,4,41)))[...,None]
    q1,q2=np.mod(X/1.2,1),np.mod(Z/1.2,1); j2=np.maximum(np.clip(1-np.minimum(q1,1-q1)*1.2/.014,0,1),np.clip(1-np.minimum(q2,1-q2)*1.2/.014,0,1)); r2=NZ[251][np.mod(np.floor(X/1.2),251).astype(int),np.mod(np.floor(Z/1.2),251).astype(int)]-.5; B=SLAB*(1+.09*r2-.26*j2*np.clip(.09/S,0,1)+.07*n1+.05*fbm(X,Z,.06,9)*fade)[...,None]
    sl=aa(np.maximum(np.maximum(19.2-ax,11.2-dz),4.2-np.minimum(p1,p2)))[...,None]; P=P*(1-sl)+B*sl; C=P*(1-road[...,None])+C*road[...,None]
    def over(m,col,tex=None): nonlocal C; m=m[...,None]; C=C*(1-m)+(col if tex is None else col*tex[...,None])*m
    # 연석·측구
    ck=1-.12*np.clip(1-np.minimum(np.mod((X+Z),1),1-np.mod((X+Z),1))/.03,0,1); over(aa(np.abs(dr-.13)-.13),KERB,ck*(1+.06*n1)); over(aa(np.abs(dr+.17)-.15)*.55,KERB*.86); over(aa(np.abs(dr+.01)-.025)*.6,ASP*.55)
    # 중앙분리대
    in_=aa(ax-1.8); over(in_*(dz>7.35),SOIL,1+.5*fbm(X,Z,.12,13)+.3*n1); over(in_*(dz<=7.35),GRN,1+.05*g+.07*n2+.05*n1); over(aa(np.abs(ax-1.72)-.09),KERB,ck); over(aa(np.abs(dz-7.35)-.07)*in_,KERB)
    wear=np.clip(.93+.9*fbm(X,Z,.35,77)*.25-.55*(fbm(X,Z,.09,19)>.55),.35,1)
    Y,W=[],[]
    for z in [q for q in ZC if Z0-60<q<Z1+60]:
        for s in (-1,1):
            for k in range(9): W.append(box(s*(2.95+k),z+9.2,.5,3.6)); W.append(box(s*(2.95+k),z-9.2,.5,3.6))
            sz=z+s*13.9; W.append([(s*2.4,sz-.22),(s*11.6,sz-.22),(s*11.6,sz+.22),(s*2.4,sz+.22)])                       # 정지선
            for x in (5.25,8.65):
                W.append(box(s*x,sz+s*3.9,.15,7.6)); [W.append(box(s*x,c,.15,4.3)) for c in range(int(z)-50,int(z)+41,10) if 24<abs(c-z)<=40 or (9<abs(c-z)<36 and (c-z)*s<0 and abs(c-z)>15)]
            t=lambda P,x: [(s*(x+a),z+s*(15.6+b)) for a,b in P]                                                              # 화살표(b: 앞→뒤)
            W.append(t([(0,0),(.55,2.2),(.09,2.2),(.09,5.2),(-.09,5.2),(-.09,2.2),(-.55,2.2)],6.95))
            for x,d in ((3.6,-1),(10.25,1)): W.append(t([(d*.1-d*.1,1.9),(d*.1,1.35),(d*.55,1.15),(d*.55,.35),(d*1.15,1.35),(d*.55,2.35),(d*.55,1.55),(d*.2,1.75),(d*.1,2.3),(d*.1,5.2),(-d*.08,5.2),(-d*.08,2.2)],x-d*.25))
            for e in (-1,1):
                for q in (8.5,9.9): W.append([(s*(11.95),z+e*q-.0),(s*12.3,z+e*q-.17),(s*12.3,z+e*q-.06),(s*12.75,z+e*q-.06),(s*12.75,z+e*q+.06),(s*12.3,z+e*q+.06),(s*12.3,z+e*q+.17)])
                a,b=z+e*(7+RC),z+e*(73-RC) if abs(z+e*80)<900 else z; lo,hi=sorted((z+e*7.4,z+e*40)); Y.append(box(s*2.12,(lo+hi)/2,.13,hi-lo)); lo,hi=sorted((a,z+e*40)); Y.append(box(s*11.55,(lo+hi)/2,.13,hi-lo))
                x0=12+RC; Y+= [box(s*(x0+4+k*9),z+e*6.55,6.6,.13) for k in range(7)]
                an=np.linspace(0,np.pi/2,14); R1,R2=RC+.38,RC+.51; Y.append([(s*(12+RC-R1*np.cos(t_)),z+e*(7+RC-R1*np.sin(t_))) for t_ in an]+[(s*(12+RC-R2*np.cos(t_)),z+e*(7+RC-R2*np.sin(t_))) for t_ in an[::-1]])
                Y+= [box(s*(24+31),z+e*.13,66,.12)]; W+= [box(s*(28+k*8),z+e*3.45,3.8,.14) for k in range(7)]
            x=20.4 if z==-10 else 24.6; W.append(box(s*x,z-s*3.4,.42,6.2))
            if z!=-10: W+= [box(s*20.3,z+k,3.6,.5) for k in np.arange(-6,6.1,1.)]
    if X0<-90 or X1>94:
        for xs in (-200,-100,100,200):
            for z in ZC:
                if xs==-200 and z>140: continue
                Y+=[box(xs+e*.13,z+40,.12,54) for e in (-1,1)]+[box(xs+e*5.6,z+40,.13,56) for e in (-1,1)]; W+=[box(xs+e*2.9,z+c,.14,4.2) for e in (-1,1) for c in range(16,66,9)]
                for e in (-1,1): W+=[box(xs+k,z+e*9.2,.5,3.2) for k in np.arange(-5,5.1,1.)]; W+=[box(xs+e*8.4,z+k,3.2,.5) for k in np.arange(-6,6.1,1.)] if not(z==230 and -300<xs+e*9<-106) else []
    over(draw(Y)*wear*.9,YEL); over(draw(W)*wear,WHT)
    # 점자블록·맨홀·나무 화분턱
    T,H=[],[]
    for z in [q for q in ZC if Z0-60<q<Z1+60]:
        for s in (-1,1):
            for e in (-1,1):
                an=np.linspace(.35,1.2,9); f=lambda R:[(s*(12+RC-R*np.cos(t_)),z+e*(7+RC-R*np.sin(t_))) for t_ in an]; T.append(f(RC-.7)+f(RC-1.35)[::-1]); T.append([(s*(13.7+a),z+e*(9.0+b)) for a,b in ((.35,0),(.0,.42),(1.35,1.55),(1.7,1.1))])
        H+= [(4.3,z+31.3),(-7.6,z-22.6),(9.7,z-3.1),(15.6,z+19.2),(-16.3,z-27.4),(30.2,z+5.2)]
    over(draw(T)*.72,YEL*np.array([1.05,.98,.97],np.float32),1+.12*fbm(X,Z,.3,3)); m=U8()
    for x,z in H: cv2.circle(m,(int(((x-X0)/S-.5)*256),int(((z-Z0)/S-.5)*256)),int(.36/S*256),255,-1,cv2.LINE_AA,8)
    over(m.astype(np.float32)/255*.55,ASP*.62)
    st=[t for t in TREES if X0-9<t[0]<X1+9 and Z0-9<t[1]<Z1+9]; pl=lambda x,z:19<x<45 and 9<z<51
    pit=[box(t[0],t[1],1.25,1.25) for t in st if abs(t[0])>12 and not pl(t[0],t[1])]; over(draw(pit),KERB*.93); over(draw([box(t[0],t[1],1.0,1.0) for t in st if abs(t[0])>12 and not pl(t[0],t[1])]),SOIL*.95,1+.6*fbm(X,Z,.1,8))
    if gs.any():
        gx,gz=X+200,Z-230; b1=fbm(X,Z,.10,3); b2=fbm(X,Z,.6,12); b3=fbm(X,Z,5,33); b4=fbm(X,Z,22,44); GR=GRASS*(1+.34*b1*np.clip(.09/S,.25,1)+.20*b2+.20*b3+.12*b4)[...,None]; dry=np.clip((b3+.5*b2-.35)*2.2,0,1)[...,None]*.35; GR=GR*(1-dry)+GRASS*np.array([1.02,1.22,1.38],np.float32)*dry
        rc=lambda a,b,c,d:np.maximum(np.maximum(a-gx,gx-c),np.maximum(b-gz,gz-d)); path=np.minimum.reduce([rc(-4,-62,4,40),rc(-58,8,58,14),rc(-20,-62,32,-42),rc(-58,-24.4,-4,-22),rc(-27.2,4,-24.8,8),rc(-41.4,-22,-39,-6),rc(-41.4,-8.4,-34,-6),rc(4,-23,8,-21)]+[rc(px_-a_,pz_-a_,px_+a_,pz_+a_) for px_,pz_,a_ in ((-26,-4,6.2),(8,-22,3.4),(30,6,3.6),(-36,-34,2.4))]+[np.hypot(gx-34,gz+30)-7.6])
        q1,q2=np.mod(X+200,4),np.mod(Z,3); jo=np.maximum(np.clip(1-np.minimum(q1,4-q1)/.025,0,1),np.clip(1-np.minimum(q2,3-q2)/.025,0,1)); CP=CONC*(1-.22*jo*np.clip(.12/S,0,1)+.09*b2+.09*b3+.07*fbm(X,Z,.05,6))[...,None]; e=aa(path+.10*b2)[...,None]; ed=np.exp(-np.clip(path,0,9)/.18)[...,None]*.30; GR=GR*(1-ed)+SOIL*ed; GR=GR*(1-e)+CP*e
        for px_,pz_,rr_ in ((-26,-4,6.6),(8,-22,4.4),(30,6,4.4),(-36,-34,2.9),(34,-30,7.4)): d_=np.hypot((gx-px_-rr_*.95)/1.12,gz-pz_+rr_*.45)/rr_; GR=GR*(1-.42*np.clip((1.06-d_)/.2,0,1))[...,None]
        C=np.where(gs[...,None],GR,C)
    gr=plaza(X,Z); ip=(X>19)&(X<45)&(Z>9)&(Z<51); C=np.where(ip[...,None],gr,C)
    # 나무 그늘(흐린 날의 옅은 그늘, 사진과 같은 방향)
    k=max(1,int(round(.14/S))); hs,ws=h//k+1,w//k+1; sh=np.zeros((hs,ws),np.float32); XX,ZZ=np.meshgrid(X0+(np.arange(ws)+.5)*S*k,Z0+(np.arange(hs)+.5)*S*k); wb=.55*fbm(XX.astype(np.float32),ZZ.astype(np.float32),.8,91)
    for t in st:
        a=max(0,int((t[0]-2-X0)/S/k)); b=int((t[0]+9-X0)/S/k); c=max(0,int((t[1]-8-Z0)/S/k)); d=int((t[1]+5-Z0)/S/k)
        if b<=0 or d<=0: continue
        q=np.hypot((XX[c:d,a:b]-t[0]-3.5)/1.15,ZZ[c:d,a:b]-t[1]+1.8)/(2.5*t[2])+wb[c:d,a:b]; v=np.clip((1.12-q)/.42,0,1)*.30; sh[c:d,a:b]=np.maximum(sh[c:d,a:b],v)
    sh=cv2.resize(cv2.GaussianBlur(sh,(0,0),1.2),(ws*k,hs*k),interpolation=1)[:h,:w]; ao=.22*np.exp(-np.clip(np.minimum(np.where((ax>19)&(dz>11),0,9),9),0,9)); C=C*(1-sh[...,None]*np.array([.90,.97,1.],np.float32))
    return C.clip(0,255).astype(np.uint8)
# 광장: 고해상도 원본에서 판석을 위에서 본 모양으로 → 얼룩을 평평하게 → 가린 곳은 판석 간격만큼 옮겨 채움
def bake_plaza(S=.03):
    hi=cv2.imread('/mnt/user-data/uploads/7a0c865f-image.png'); H,W=hi.shape[:2]; cl=cv2.resize(cv2.imread('/tmp/vid/p3/clean_1.png'),(W,H),interpolation=2); mk=cv2.dilate(cv2.resize(np.load('/tmp/vid/p3/mask_1.npy').astype(np.uint8),(W,H),interpolation=0),np.ones((41,41))); al=cv2.resize(np.array(Image.open('pub/p1_a.webp').convert('L')),(W,H)); d=np.array(Image.open('pub/p1_d.png').convert('RGB')).astype(np.float32); d=.5*2**((d[...,0]*256+d[...,1])/65535*13)
    w,h=int(26/S),int(42/S); X,Z=np.meshgrid(19+(np.arange(w,dtype=np.float32)+.5)*S,9+(np.arange(h,dtype=np.float32)+.5)*S); m=np.array([l for l in json.load(open('pub/layers.json')) if l['n']=='p1'][0]['m']).reshape(4,4).T; P=np.stack([X-m[0,3],0*X+.155-m[1,3],Z-m[2,3]],-1)@m[:3,:3]; z=np.maximum(-P[...,2],.1); u,v=(P[...,0]/z/TX+1)/2,(1-P[...,1]/z/TY)/2; f=lambda im,i=1:cv2.remap(im,(u*im.shape[1]-.5).astype(np.float32),(v*im.shape[0]-.5).astype(np.float32),i,borderMode=0)
    ok=(np.minimum(u,1-u)>.004)&(np.minimum(v,1-v)>.004)&(np.abs(f(d,0)/z-1)<.03)&(f(al)>200)&(f(mk,0)==0)&(np.abs(X-36)<8.6)&(Z>17); ok=cv2.erode(ok.astype(np.uint8),np.ones((9,9)))>0; I=f(look(hi)).astype(np.float32); q=ok.astype(np.float32)[...,None]; b=cv2.GaussianBlur(I*q,(0,0),1.1/S)/np.maximum(cv2.GaussianBlur(q,(0,0),1.1/S),1e-3)[...,None]; mu=np.median(I[ok],0); print('광장 원본 %.0f%%'%(100*ok.mean()),mu); I=np.clip(I/np.maximum(b,20)*mu,0,255); I[~ok]=0; cv2.imwrite('pl0.jpg',np.rot90(I)); return I,ok,S
PL=None
def plaza(X,Z):
    global PL
    if PL is None: PL=fill_plaza()
    I,S=PL; return cv2.remap(I,((X-19)/S-.5).astype(np.float32),((Z-9)/S-.5).astype(np.float32),1,borderMode=1)
def fill_plaza():
    I,ok,S0=bake_plaza(); q=40; S=1.2/q; assert abs(S-S0)<1e-6; h,w=ok.shape; bench=np.zeros_like(ok)
    X=19+(np.arange(w)+.5)*S; Z=9+(np.arange(h)+.5)*S; bench[np.ix_((Z>17)&(Z<22.4),(X>33)&(X<37.2))]=1; bench[np.ix_((Z>25)&(Z<28.6),(X>35.6)&(X<39.4))]=1; ok&=~bench
    # 판석 한 장씩: 줄눈이 1.2m 배수 자리에 있음
    ox=int(round((np.ceil(19/1.2)*1.2-19)/S)); oz=int(round((np.ceil(9/1.2)*1.2-9)/S)); cells=[(b,a) for b in range(oz-q,h,q) for a in range(ox-q,w,q)]; lib=[]; star=(37.6-1.0,45.2) # 표식이 있는 판석은 복제하지 않음(그 자리는 그대로 둠)
    for b,a in cells:
        if b<0 or a<0 or b+q>h or a+q>w or not ok[b:b+q,a:a+q].all(): continue
        x,z=X[a+q//2],Z[b+q//2]; px=(z-9)/S,(45-x)/S
        if abs(px[0]-985)<60 and abs(px[1]-218)<60: continue
        lib.append(I[b:b+q,a:a+q].copy())
    print('판석',len(lib)); g=np.random.default_rng(3); out=I.copy()
    for b,a in cells:
        y0,x0,y1,x1=max(b,0),max(a,0),min(b+q,h),min(a+q,w); k=ok[y0:y1,x0:x1]
        if k.all(): continue
        t=lib[g.integers(len(lib))]; t=t[::-1] if g.random()<.5 else t; t=t[:,::-1] if g.random()<.5 else t; t=np.rot90(t) if g.random()<.5 else t
        t=t[y0-b:y1-b,x0-a:x1-a]
        out[y0:y1,x0:x1]=t if k.mean()<.8 or 1 else 0
    X_,Z_=np.meshgrid(X.astype(np.float32),Z.astype(np.float32)); out*=(1+.05*fbm(X_,Z_,5,61))[...,None]; return out.clip(0,255).astype(np.float32),S
if __name__=='__main__':
    B={}
    for n,b,S,q in (('gn',(-22,48,-40,55),.035,84),('gf',(-64,72,-250,70),.07,80),('gs',(-300,-98,152,306),.07,80),('gw',(-310,310,-430,345),.2,82)):
        G=render(*b,S); Image.fromarray(cv2.cvtColor(G,cv2.COLOR_BGR2RGB)).save(f'pub/{n}.webp',quality=q,method=5); B[n]=b; print(n,G.shape,round(os.path.getsize(f'pub/{n}.webp')/1e6,2)); cv2.imwrite(f'{n}.jpg',np.rot90(G),[1,90])
    json.dump([B[k] for k in ('gf','gn','gs','gw')],open('pub/ground.json','w'))
