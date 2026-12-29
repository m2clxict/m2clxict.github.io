# 사진 레이어: 색(webp, 알파=그 픽셀을 벽·바닥에 써도 되는지) + 나무·기둥 뺀 깊이
import cv2,numpy as np,json,os,sys
from PIL import Image
P='/tmp/vid/p3/'; src=open('/home/claude/xict-real/tools/photo/3_assets.py').read(); ns={'np':np,'cv2':cv2,'v0':np.arange(256,dtype=np.float32)}; i=src.index('def look'); j=src.index('# 물체 윤곽'); exec(src[i:j],ns); look=ns['look']
L=['p1','p2','p3','p4','p5']+sys.argv[1:]; W,H=1600,900; out=[]; sh=[]
def leaf(im):
    h=cv2.cvtColor(im,cv2.COLOR_BGR2HSV); m=((h[...,0]>26)&(h[...,0]<56)&(h[...,1]>75)&(h[...,2]>18)).astype(np.uint8); return cv2.morphologyEx(cv2.morphologyEx(m,cv2.MORPH_CLOSE,np.ones((9,9))),cv2.MORPH_OPEN,np.ones((5,5)))
TY=np.tan(np.radians(16)); TX=TY*16/9
def walls(im,D,C,bad,avoid):
    # 나무·기둥에 가린 벽: 같은 벽을 따라 옆으로 옮긴 자리(창문 간격이 맞는 곳)의 그림으로 채움
    D=cv2.resize(D,(1920,1080),interpolation=0); yy,xx=np.mgrid[0:1080,0:1920].astype(np.float32); Q=np.stack([((xx+.5)/960-1)*TX*D,(1-(yy+.5)/540)*TY*D,-D],-1)@C[:3,:3].T+C[:3,3]; Q=Q.astype(np.float32)
    gx=cv2.Sobel(Q,cv2.CV_32F,1,0,ksize=3); wx=np.abs(gx[...,0])>np.abs(gx[...,2]); wall=(Q[...,1]>.45)&(D<700)&~((Q[...,0]>19)&(Q[...,0]<45.2)&(Q[...,2]>9)&(Q[...,2]<51)&(Q[...,1]<2.2)); out=im.copy(); fixed=np.zeros((1080,1920),np.uint8); LB=cv2.cvtColor(im,cv2.COLOR_BGR2LAB).astype(np.float32); B=(bad>0)
    def proj(P): q=(P-C[:3,3])@C[:3,:3]; z=np.maximum(-q[...,2],.1); return (q[...,0]/z/TX+1)*960-.5,(1-q[...,1]/z/TY)*540-.5,z
    sh=np.concatenate([np.arange(.8,46,.1),-np.arange(.8,46,.1)]); N=0
    for ty in range(0,1080,40):
        for tx in range(0,1920,40):
            for d in (0,1):
                c=np.zeros((1080,1920),bool)[ty:ty+40,tx:tx+40]; sl=np.s_[ty:ty+40,tx:tx+40]; c=B[sl]&wall[sl]&(wx[sl]==bool(1-d))
                if c.sum()<12: continue
                y,x=np.nonzero(c); y+=ty; x+=tx; P=Q[y,x]; a,b=max(0,ty-45),max(0,tx-45); R=(~B[a:ty+85,b:tx+85])&wall[a:ty+85,b:tx+85]&(wx[a:ty+85,b:tx+85]==bool(1-d)); ry,rx=np.nonzero(R); ax=2 if d else 0; base=np.median(P[:,2-ax])
                if len(ry): ry+=a; rx+=b; k=np.abs(Q[ry,rx][:,2-ax]-base)<1.2; ry,rx=ry[k],rx[k]
                if len(ry)>400: j=np.random.default_rng(1).choice(len(ry),400,False); ry,rx=ry[j],rx[j]
                S=np.zeros((len(sh),1,3)); S[:,0,ax]=sh; u,v,z=proj(P[None]+S); ui,vi=np.rint(u).astype(int),np.rint(v).astype(int); g=(ui>=0)&(ui<1920)&(vi>=0)&(vi<1080); ui,vi=ui.clip(0,1919),vi.clip(0,1079); g&=~B[vi,ui]&~(avoid[vi,ui]>0)&(np.abs(D[vi,ui]/z-1)<.02); val=g.mean(1)
                if len(ry)>20: u2,v2,_=proj(Q[ry,rx][None]+S); e=np.abs(LB[np.rint(v2).astype(int).clip(0,1079),np.rint(u2).astype(int).clip(0,1919)]-LB[ry,rx]).sum(-1).clip(0,80).mean(1)
                else: e=np.abs(sh)*.5
                e=e+(1-val)*150+np.abs(sh)*.12; t=e.argmin()
                if val[t]<.35: continue
                kk=g[t]; col=cv2.remap(im,u[t].astype(np.float32)[None],v[t].astype(np.float32)[None],1)[0]; out[y[kk],x[kk]]=col[kk]; fixed[y[kk],x[kk]]=1; N+=1
    left=B&wall&(fixed==0); o2=cv2.inpaint(out,cv2.dilate(left.astype(np.uint8),np.ones((3,3))),4,cv2.INPAINT_TELEA) if left.any() else out; near=cv2.dilate(fixed,np.ones((13,13)))&left.astype(np.uint8); out[near>0]=o2[near>0]; print('  벽 채움',N,int(fixed.sum())); return out,fixed|near
for k,n in enumerate(L):
    z=np.load(f'd_{n}.npz'); a,b,m=z['a'],z['b'],z['m']; im=cv2.imread({'p4':'/home/claude/key/K4_station.png','p5':'/home/claude/key/K5_above_station.png'}.get(n,P+(f'clean_{n[1]}.png' if n[0]=='p' else f'fr/{n}.png'))); im=cv2.resize(im,(1920,1080),interpolation=cv2.INTER_CUBIC) if im.shape[1]!=1920 else im
    if n=='p1': mk=cv2.dilate(cv2.resize(np.load(P+'mask_1.npy').astype(np.uint8),(960,540),interpolation=0),np.ones((15,15)))>0; one=cv2.resize(np.load(P+'depth_1b.npy').astype(np.float32),(960,540),interpolation=0); a=np.where(mk,np.maximum(a,one),a); b=np.where(mk,np.maximum(b,one),b)
    lf=leaf(im)
    if 'c' in z: up=lambda q:cv2.resize(q.astype(np.uint8),(1920,1080),interpolation=0); tr=up(z['c']<b*.992); lf=cv2.dilate(tr,np.ones((9,9)))|(lf&cv2.dilate(tr,np.ones((31,31))))
    bad=cv2.dilate(lf,np.ones((13,13) if n in('p1','p2','p3') or n[0]=='a' else (7,7)))
    pole=cv2.resize((b<a*.985).astype(np.uint8),(1920,1080),interpolation=0); bad|=cv2.dilate(pole,np.ones((15,15)))
    if n[0]=='a':
        d=cv2.resize(np.load(P+f'fr/{n}.npy').astype(np.float32),(960,540),interpolation=0); hy=m[1,3]+(m[1,1]*((1-(np.arange(540)[:,None]+.5)/270)*TY)+m[1,0]*(((np.arange(960)[None]+.5)/480-1)*TX)-m[1,2])*a; bad|=cv2.dilate(cv2.resize(((d<a*.96)&(hy<1.2)).astype(np.uint8),(1920,1080),interpolation=0),np.ones((9,9)))*(1 if n<'a096' else 0)
    if n=='p2': bad[95:135,850:955]=1            # 드론
    if n=='p3': bad[835:935,858:920]=1; bad[925:1000,945:1015]=1
    fx=np.zeros((1080,1920),np.uint8)
    if n in('p1','p2','p3','p4','p5','a107','a087'): im,fx=walls(im,a,m,cv2.dilate(bad,np.ones((3,3))),np.zeros_like(bad))
    bad=bad&(1-fx)
    e=np.abs(cv2.dilate(a,np.ones((3,3)))/cv2.erode(a,np.ones((3,3)))-1)>.12; edge=cv2.dilate(cv2.resize(e.astype(np.uint8),(1920,1080),interpolation=0),np.ones((3,3)))
    ok=1-np.maximum(bad,edge).astype(np.float32); ok=cv2.erode(ok,np.ones((3,3))); ok=cv2.GaussianBlur(ok,(0,0),2); g=look(im); q=cv2.resize(g,(W,H),interpolation=cv2.INTER_AREA); al=(cv2.resize(ok,(W,H),interpolation=cv2.INTER_AREA)*255).astype(np.uint8)
    Image.fromarray(cv2.cvtColor(q,cv2.COLOR_BGR2RGB)).save(f'pub/{n}.webp',quality=86); Image.fromarray(al).save(f'pub/{n}_a.webp',quality=70)
    v=(np.log2(a.clip(.5,4000)/.5)/13*65535).round().astype(np.uint16); Image.fromarray(np.dstack([(v>>8).astype(np.uint8),(v&255).astype(np.uint8),np.zeros_like(v,np.uint8)])).save(f'pub/{n}_d.png')
    out.append({'n':n,'m':[round(float(x),5) for x in m.T.reshape(-1)],'w':1 if n[0]=='p' else .06,'road':1 if n[0]=='p' else 0 if n[0]=='a' else .6}); s=q.copy(); s[al<128]=s[al<128]//3+np.array([120,0,120],np.uint8); sh.append(cv2.resize(s,(640,360)))
json.dump(out,open('pub/layers.json','w')); sh+= [np.zeros_like(sh[0])]*(-len(sh)%4); cv2.imwrite('layers.jpg',np.vstack([np.hstack(sh[i:i+4]) for i in range(0,len(sh),4)]),[1,85])
# 나무 오리기: 외따로 선 나무만
T=[('p3',1163,843,1338,1030),('p3',1400,866,1590,1050),('p3',1573,893,1758,1062),('p3',1005,868,1144,1003),('p3',1212,716,1358,846),('p3',1026,753,1147,872),('p3',1432,762,1553,874),('p3',1642,757,1788,894),('p3',1405,582,1532,714),('p3',1228,582,1340,700),('p2',1418,707,1665,893),('p2',50,652,238,826)]
S=[]
for n,x0,y0,x1,y1 in T:
    im=cv2.imread(P+f'clean_{n[1]}.png'); c=im[y0:y1,x0:x1]; h=cv2.cvtColor(c,cv2.COLOR_BGR2HSV); H0,W0=c.shape[:2]
    m=np.full((H0,W0),cv2.GC_PR_BGD,np.uint8); lf=((h[...,0]>26)&(h[...,0]<56)&(h[...,1]>95)).astype(np.uint8); m[lf>0]=cv2.GC_PR_FGD; m[cv2.erode(cv2.morphologyEx(lf,cv2.MORPH_OPEN,np.ones((3,3))),np.ones((9,9)))>0]=cv2.GC_FGD; m[:3]=m[:,:3]=m[:,-3:]=cv2.GC_BGD
    cv2.grabCut(c,m,None,np.zeros((1,65)),np.zeros((1,65)),4,cv2.GC_INIT_WITH_MASK); a=((m&1)>0)&(h[...,0]>22)&(h[...,0]<60)&(h[...,1]>78); a=cv2.morphologyEx(a.astype(np.uint8),cv2.MORPH_CLOSE,np.ones((2,2))); k=cv2.morphologyEx(a,cv2.MORPH_OPEN,np.ones((7,7))); nn,l,st,_=cv2.connectedComponentsWithStats(cv2.dilate(k,np.ones((5,5)))); a=a*(l==1+np.argmax(st[1:,4])).astype(np.uint8); yy=int(H0*(.80 if n=='p3' and y0>830 else .97)); a[yy:]=0
    rgb=cv2.inpaint(c,1-cv2.erode(a,np.ones((3,3))),4,cv2.INPAINT_TELEA); al=cv2.GaussianBlur(a.astype(np.float32),(0,0),.8); y,x=np.where(a>0); y0_,y1_,x0_,x1_=y.min(),y.max()+1,x.min(),x.max()+1
    r=np.dstack([look(rgb),(al*255).astype(np.uint8)])[max(0,y0_-2):y1_+2,max(0,x0_-2):x1_+2]; f=max(r.shape[:2]); q=np.zeros((256,256,4),np.uint8); s=250/f; r=cv2.resize(r,None,fx=s,fy=s,interpolation=cv2.INTER_CUBIC); q[...,:3]=r[r[...,3]>200][:,:3].mean(0); X=(256-r.shape[1])//2; q[256-r.shape[0]:,X:X+r.shape[1]]=r; S.append(q)
A=np.vstack([np.hstack(S[i:i+4]) for i in range(0,12,4)]); Image.fromarray(cv2.cvtColor(A,cv2.COLOR_BGRA2RGBA)).save('pub/trees.webp',quality=90,exact=True); a=A[...,3:]/255.; cv2.imwrite('trees.jpg',(A[...,:3]*a+np.array([150,150,150])*(1-a)).astype(np.uint8))
print('MB',sum(os.path.getsize('pub/'+f) for f in os.listdir('pub'))/1e6)
