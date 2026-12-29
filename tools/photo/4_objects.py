# 움직이는 물체: 사진에서 차·로봇·사람·드론을 오려 스프라이트(3D 조각)로 만들고, 그 자리는 바닥 무늬로 메운 깨끗한 사진을 만듦
import cv2,numpy as np,json
K='/home/claude/key/'; P='/tmp/vid/p3/'; C0='/tmp/vid/car/'; N=['K1_plaza','K2_avenue','K3_above_avenue']
ty=np.tan(np.radians(16)); tx=ty*16/9; yy,xx=np.mgrid[0:1080,0:1920].astype(np.float32); RX=((xx+.5)/960-1)*tx; RY=(1-(yy+.5)/540)*ty
cam=lambda k:np.array(json.load(open(f'/tmp/vid/dep/{k}.json'))['m']).reshape(4,4).T
def sample(im,u,v): a0,b0=np.floor(u).astype(int),np.floor(v).astype(int); fa,fb=(u-a0)[:,None],(v-b0)[:,None]; return im[b0,a0]*(1-fa)*(1-fb)+im[b0,a0+1]*fa*(1-fb)+im[b0+1,a0]*(1-fa)*fb+im[b0+1,a0+1]*fa*fb
def ground_fill(im,mask,D,m,dirs,h0,other=None):
    # 가려진 바닥 점의 색을, 바닥 위에서 dirs 방향으로 조금 옮긴 점의 색으로 채움(차선 무늬가 이어짐). 남은 곳은 일반 메우기
    M=mask>0; Pw=np.stack([RX*D,RY*D,-D],-1)@m[:3,:3].T+m[:3,3]; g=M&(np.abs(Pw[...,1]-h0)<.6); W=np.linalg.inv(m); out=im.copy(); left=g.copy(); acc=np.zeros((1080,1920,3),np.float32); cnt=np.zeros((1080,1920),np.float32)
    ys,xs=np.where(g); Q=Pw[ys,xs]; n=np.zeros(len(ys),np.float32); A=np.zeros((len(ys),3),np.float32)
    if other is not None:                                    # 다른 사진에 찍힌 같은 자리를 먼저 씀
        im2,D2,M2,m2=other; q=(Q-m2[:3,3])@np.linalg.inv(m2)[:3,:3].T; z=-q[:,2]; u=((q[:,0]/z/tx+1)*960-.5); v=((1-q[:,1]/z/ty)*540-.5); ok=(z>1)&(u>40)&(u<1880)&(v>40)&(v<1040); ui,vi=np.clip(u,0,1919).round().astype(int),np.clip(v,0,1079).round().astype(int); ok&=~(M2[vi,ui]>0)&(np.abs(D2[vi,ui]/np.maximum(z,1)-1)<.015)
        if ok.any(): A[ok]=sample(im2,u[ok],v[ok]); n[ok]=1; print('다른 사진으로 메움 %.0f%%'%(100*ok.mean()))
    for r in np.arange(1.2,46,.8):
        for d in dirs:
            for s in (1,-1):
                q=(Q+np.array([d[0]*r*s,0,d[1]*r*s]))@W[:3,:3].T+W[:3,3]; z=-q[:,2]; u=((q[:,0]/z/tx+1)*960-.5); v=((1-q[:,1]/z/ty)*540-.5); ok=(z>1)&(u>2)&(u<1917)&(v>2)&(v<1077)&(n<1); ui,vi=np.clip(u,0,1919).round().astype(int),np.clip(v,0,1079).round().astype(int)
                ok&=~M[vi,ui]&(np.abs(D[vi,ui]/np.maximum(z,1)-1)<.02)
                if ok.any(): U,Vv=u[ok],v[ok]; a0,b0=np.floor(U).astype(int),np.floor(Vv).astype(int); fa,fb=(U-a0)[:,None],(Vv-b0)[:,None]; A[ok]+=(im[b0,a0]*(1-fa)*(1-fb)+im[b0,a0+1]*fa*(1-fb)+im[b0+1,a0]*(1-fa)*fb+im[b0+1,a0+1]*fa*fb); n[ok]+=1
        if (n>=1).all(): break
    ok=n>0; F=im.copy(); F[ys[ok],xs[ok]]=A[ok]/n[ok,None]; rest=M.copy(); rest[ys[ok],xs[ok]]=0
    if rest.any(): F=cv2.inpaint(F,rest.astype(np.uint8),5,cv2.INPAINT_TELEA)
    k=cv2.GaussianBlur(cv2.erode(M.astype(np.uint8),np.ones((3,3))).astype(np.float32),(0,0),1.6)[...,None]; k=np.maximum(k,cv2.erode(M.astype(np.uint8),np.ones((7,7)))[...,None]); return (im*(1-k)+F*k).clip(0,255).astype(np.uint8)
SP=[]                                                       # (이름, 사진, 오린 그림 RGBA, 깊이, 상자, 기준 위치)
def sprite(name,k,im,mask,dep,pos,pad=6):
    y,x=np.where(mask>0); x0,x1,y0,y1=max(0,x.min()-pad),min(1920,x.max()+pad+1),max(0,y.min()-pad),min(1080,y.max()+pad+1); m=mask[y0:y1,x0:x1].astype(np.uint8); a=cv2.GaussianBlur(cv2.erode(m,np.ones((3,3))).astype(np.float32),(0,0),.9)
    c=cv2.inpaint(im[y0:y1,x0:x1],1-cv2.erode(m,np.ones((3,3))),3,cv2.INPAINT_TELEA); d=dep[y0:y1,x0:x1].copy(); d[m==0]=0; md=np.median(d[m>0])
    md=np.median(d[d>0]); d[np.abs(d/md-1)>.09]=0; e=(d>0).astype(np.uint8); f=d.copy()
    while (e==0).any():                                     # 깊이를 바깥으로 넓힘
        n=cv2.dilate(f,np.ones((3,3))); g=(e==0)&(n>0); 
        if not g.any(): break
        f[g]=n[g]; e[g]=1
    f=np.clip(cv2.medianBlur(f.astype(np.float32),5),md*.92,md*1.08); SP.append((name,k,np.dstack([c,(a*255).astype(np.uint8)]),f,(x0,y0,x1-x0,y1-y0),pos)); print(name,(x1-x0,y1-y0))
Q2={}
for k,extra in ((2,[]),(3,[(1078,452,48,98),(1140,164,30,28),(1072,262,30,28),(1030,76,38,54),(1140,208,34,70),(1170,52,26,26)])):
    im=cv2.imread(f'{K}{N[k-1]}.png'); A=np.load(f'{C0}{k}_all.npy'); B=np.load(f'{C0}{k}_none.npy'); m=(A<B*.995).astype(np.uint8); D=np.load(f'{P}depth_{k}.npy')
    if k==3: B[150:235,790:915]=D[150:235,790:915]
    w=m.copy()
    for a,b,c,d in extra: w[b:b+d,a:a+c]=1
    big=cv2.dilate(w,np.ones((9,9))); sh=np.zeros_like(big)
    for s_ in range(3,13): sh|=np.roll(big,s_,0)*(yy>420).astype(np.uint8)
    hgt=np.abs((np.stack([RX*B,RY*B,-B],-1)@cam(k-1)[:3,:3].T+cam(k-1)[:3,3])[...,1]); Q2[k]=(im,B,(((big|sh)>0)&(hgt<.9))|(cv2.dilate(w,np.ones((5,5)))>0),cam(k-1),A,m)
for k in (2,3):
    im,B,w,mm,A,m=Q2[k]; o=Q2[5-k]; clean=ground_fill(im,w,B,mm,[(0,1)],0.0,(o[0],o[1],o[2],o[3])); cv2.imwrite(f'{P}clean_{k}.png',clean); np.save(f'{P}cleandepth_{k}.npy',B)
    use={2:{'bus12':'bus','sedan39':'wf','sedan10':'red','sedan9':'w9'},3:{'suv61':'bs','suv60':'ws','suv2':'ws2','sedan8':'wr','sedan16':'wr2','sedan38':'bf','suv15':'wf2','sedan47':'wf3'}}[k]
    V={v[0]:v for v in json.load(open(f'{C0}{k}.json'))}; Pw=np.stack([RX*A,RY*A,-A],-1)@mm[:3,:3].T+mm[:3,3]
    for id,nm in use.items():
        v=V[id]; q=m.astype(bool)&(np.abs(Pw[...,0]-v[2])<v[7]/2+.35)&(np.abs(Pw[...,2]-v[4])<v[6]/2+.5); q=cv2.dilate(q.astype(np.uint8),np.ones((3,3))); nn,l,st,_=cv2.connectedComponentsWithStats(q); q=(l==1+np.argmax(st[1:,4])).astype(np.uint8) if nm!='w9' else q
        if nm=='w9':                                          # 신호등 팔이 가로지르는 차: 빈 띠를 위아래 색으로 메움
            c=cv2.morphologyEx(q,cv2.MORPH_CLOSE,np.ones((31,31))); g=cv2.dilate(c&(1-q),np.ones((5,5)))&c; i2=cv2.inpaint(im,g,5,cv2.INPAINT_TELEA); sprite(nm,k,i2,c,np.where((m>0)&(g==0),A,0),[v[2],0,v[4]]); continue
        sprite(nm,k,im,q,np.where(m>0,A,0),[v[2],0,v[4]])
# 광장: 사람·로봇·드론
im=cv2.imread(f'{K}{N[0]}.png'); D=np.load(P+'depth_1.npy'); B=np.load(P+'depth_1b.npy'); m=np.load(P+'mask_1.npy').copy()
hsv=cv2.cvtColor(im,cv2.COLOR_BGR2HSV); org=((hsv[...,0]<18)&(hsv[...,1]>150)&(hsv[...,2]>120)).astype(np.uint8)
for (a,b,c,d,top),ln in (((1376,764,120,196,846),((1454,784),(1443,852))),((1234,502,98,150,566),((1312,524),(1314,584))),((1330,364,86,126,420),((1401,382),(1403,430)))):   # 로봇: 몸통 + 깃발 + 깃대
    r=m[b:top,a:a+c]; r[:]=cv2.dilate(org[b:top,a:a+c],np.ones((3,3))); cv2.line(m,ln[0],ln[1],1,3)
mk=cv2.dilate(m,np.ones((9,9))); uv=np.zeros_like(mk); uv[230:420,1170:1450]=mk[230:420,1170:1450]; uv[364:,1330:]=0; mk=mk&(1-uv)
for s in range(3,12): mk|=np.roll(mk,1,0)
h=.155; clean=ground_fill(cv2.inpaint(im,uv,7,cv2.INPAINT_TELEA),mk,B,cam(0),[(1,0),(0,1)],h); cv2.imwrite(P+'clean_1.png',clean)
O=[('man',(736,696,104,284)),('wom',(828,704,92,250)),('r5',(1376,764,120,196)),('r3',(1234,502,98,150)),('r4',(1330,364,86,126)),('dog',(1530,580,112,98)),('pa',(8,334,60,122)),('pb',(642,92,37,102)),('pc',(679,152,34,98)),('uav',(1184,242,246,166))]
for n,(a,b,c,d) in O:
    q=np.zeros_like(m); q[b:b+d,a:a+c]=m[b:b+d,a:a+c]
    if n=='uav': nn,l,st,_=cv2.connectedComponentsWithStats(cv2.dilate(q,np.ones((5,5)))); q=q&(l==1+np.argmax(st[1:,4])).astype(np.uint8)
    if n=='man': q[:,834:]=0
    if n=='wom': q[:,:834]=0
    z=float(np.median(D[q>0])); y,x=np.where(q>0); fx,fy=int(np.median(x)),int(y.max()); pw=cam(0)@np.array([RX[fy,fx]*z,RY[fy,fx]*z,-z,1]); sprite(n,1,im,q,np.where(q>0,z,0).astype(np.float32),[float(v) for v in pw[:3]])
# 한 장에 모으기
SP.sort(key=lambda s:-s[2].shape[0]); W=2048; x=y=rh=0; R=[]
for s in SP:
    h,w=s[2].shape[:2]
    if x+w+4>W: x=0; y+=rh+4; rh=0
    R.append((x,y,w,h)); x+=w+4; rh=max(rh,h)
H=y+rh; H=int(np.ceil(H/16)*16); T=np.zeros((H,W,4),np.uint8); Z=np.zeros((H,W),np.float32)+1
for s,(x,y,w,h) in zip(SP,R): T[y:y+h,x:x+w]=s[2]; Z[y:y+h,x:x+w]=s[3]
np.save(P+'sp_z.npy',Z); cv2.imwrite(P+'sp.png',T); json.dump({'size':[W,H],'sp':{s[0]:{'k':s[1],'box':[int(v) for v in s[4]],'at':list(r),'pos':[round(float(v),2) for v in s[5]]} for s,r in zip(SP,R)}},open(P+'sp.json','w')); print('판 크기',W,H)
b=np.full((H,W,3),(90,140,90),np.uint8); a=T[...,3:]/255.; cv2.imwrite(P+'sp_view.jpg',(b*(1-a)+T[...,:3]*a).astype(np.uint8))
cv2.imwrite(P+'clean_view.jpg',np.vstack([np.hstack([cv2.resize(cv2.imread(P+f'clean_{k}.png'),(1100,619),interpolation=3) for k in (1,2)]),np.hstack([cv2.resize(cv2.imread(P+'clean_3.png'),(1100,619),interpolation=3),np.zeros((619,1100,3),np.uint8)])]),[1,92])
