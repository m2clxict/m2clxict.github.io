# 5번 다음에 실행. (1) 영상 a 앞부분은 사람·로봇을 지우지 않은 원본을 쓰고 깊이만 그 물체 자리로 세움 (2) 광장·도로 배경판의 덜 지워진 자리를 같은 바닥·벽의 다른 곳 무늬로 다시 메움
import sys; sys.path.insert(0,'/tmp/vid'); import json,cv2,numpy as np
from geo import video,kcam
P='/tmp/vid/p3/'; TY=np.tan(np.radians(16)); TX=TY*16/9
if 'a' in sys.argv[1:]:
    T=json.load(open('/tmp/vid/w/trk2.json')); st=lambda f:(lambda L:(L.mean(0),L.std(0)))(cv2.cvtColor(cv2.resize(f,(480,270)),cv2.COLOR_BGR2LAB).reshape(-1,3).astype(np.float32))
    V=video('/mnt/user-data/uploads/233a55be-xict_flow_3_avenue_cf9ebacc_1080p.mp4'); K=cv2.imread('/home/claude/key/K2_avenue.png'); (m0,s0),(m1,s1)=st(V[191]),st(K); g=np.clip(s1/s0,.8,1.3); g[1:]=np.clip(g[1:],.9,1.25); o=m1-m0*g; sh=[]
    for i in (60,66,72,77,82,87,92):
        f=cv2.cvtColor(np.clip(cv2.cvtColor(V[i],cv2.COLOR_BGR2LAB)*g+o,0,255).astype(np.uint8),cv2.COLOR_LAB2BGR); n=f'{P}fr/a{i:03d}'; D=np.load(n+'.npy').astype(np.float32); D=cv2.resize(D,(1920,1080),interpolation=0); s=cv2.resize(V[i],(1280,720),interpolation=3); full=np.zeros((720,1280),bool)
        for k,p in dict(ppl=(6,6,6,12),ra=(6,46,8,6),rb=(6,46,8,6),rc=(8,46,8,6),dog=(8,8,8,14),uav=(6,8,6,20)).items():
            x,y,w,h=T[f'A137/{k}'][str(min(221,i+131))]
            if i>=77 and k=='rc' or i>=87 and k in('uav','dog') or i==92: continue
            a,b,c,d=max(1,int(x-p[0])),max(1,int(y-p[1])),min(1279,int(x+w+p[2])),min(719,int(y+h+p[3]))
            if c-a<12 or d-b<12: continue
            a0,b0,c0,d0=max(0,a-25),max(0,b-25),min(1280,c+25),min(720,d+25); m=np.zeros((d0-b0,c0-a0),np.uint8); cv2.grabCut(s[b0:d0,a0:c0],m,(a-a0,b-b0,c-a,d-b),np.zeros((1,65)),np.zeros((1,65)),4,cv2.GC_INIT_WITH_RECT); m=cv2.dilate((m&1).astype(np.uint8),np.ones((3,3)))
            z=D[min(1079,int((min(719,y+h))*1.5)),min(1919,int((x+w/2)*1.5))]*(.62 if k=='uav' else 1); M=np.zeros((720,1280),np.uint8); M[b0:d0,a0:c0]=m; full|=M>0; M=cv2.resize(M,(1920,1080),interpolation=0)>0; D[M]=np.minimum(D[M],z) if k!='uav' else z
        cv2.imwrite(n+'.png',f); np.save(n+'.npy',D); v=s.copy(); v[full]=v[full]//2+np.array([0,0,127],np.uint8); sh.append(cv2.resize(v[:,600:],(640,678)))
    cv2.imwrite('/tmp/vid/h_a.jpg',np.vstack([np.hstack(sh[:4]),np.hstack(sh[4:]+[np.zeros_like(sh[0])])]),[1,88])

def heal(im,D,C,mask,avoid,plain=0.):
    Ci=np.linalg.inv(C); out=im.astype(np.float32); n,lab=cv2.connectedComponents(mask); LB=cv2.cvtColor(im,cv2.COLOR_BGR2LAB).astype(np.float32); bad=cv2.dilate(((mask>0)|(avoid>0)).astype(np.uint8),np.ones((5,5)))
    def pts(y,x): z=D[y,x]; return np.stack([((x+.5)/960-1)*TX*z,(1-(y+.5)/540)*TY*z,-z],-1)@C[:3,:3].T+C[:3,3]
    def proj(Q): q=(Q-C[:3,3])@C[:3,:3]; z=np.maximum(-q[...,2],.1); return (q[...,0]/z/TX+1)*960-.5,(1-q[...,1]/z/TY)*540-.5,z
    for j in range(1,n):
        c=(lab==j).astype(np.uint8); ring=cv2.dilate(c,np.ones((31,31)))-cv2.dilate(c,np.ones((3,3))); ring[bad>0]=0; ry,rx=np.nonzero(ring); my,mx=np.nonzero(c)
        if len(ry)<50: continue
        r=np.random.default_rng(j); a=r.choice(len(ry),min(700,len(ry)),False); b=r.choice(len(my),min(260,len(my)),False); R,Mq=pts(ry[a],rx[a]),pts(my[b],mx[b]); L0=LB[ry[a],rx[a]]; best=(1e9,None); gr=np.arange(-7,7.01,.12)
        for dx in gr:
            S=np.stack([np.full(len(gr),dx),np.zeros(len(gr)),gr],-1)[:,None]
            u,v,z=proj(Mq[None]+S); ui,vi=np.rint(u).astype(int),np.rint(v).astype(int); ok=(ui>=0)&(ui<1920)&(vi>=0)&(vi<1080); ui,vi=ui.clip(0,1919),vi.clip(0,1079); ok&=(bad[vi,ui]==0)&(np.abs(D[vi,ui]/z-1)<.03); val=ok.mean(1)
            top=val.max(); T0=LB[vi,ui]
            for t in np.nonzero(val>max(.62,min(.93,top-.02)))[0]:
                u,v,z=proj(R+S[t]); ui,vi=np.rint(u).astype(int).clip(0,1919),np.rint(v).astype(int).clip(0,1079); d=np.abs(LB[vi,ui]-L0).sum(1); e=np.minimum(d,60).mean()+(1-val[t])*90+plain*np.abs(T0[t]-np.median(L0,0)).sum(1).mean()
                if e<best[0]: best=(e,S[t,0])
        if best[1] is None: print('  못 메움',j,len(my)); continue
        a=cv2.dilate(c,np.ones((15,15))); y,x=np.nonzero(a); u,v,_=proj(pts(y,x)+best[1]); F=cv2.remap(im,u.astype(np.float32)[None],v.astype(np.float32)[None],1,borderMode=1)[0].astype(np.float32) if len(y)<32000 else np.concatenate([cv2.remap(im,p.astype(np.float32)[None],q.astype(np.float32)[None],1,borderMode=1)[0] for p,q in zip(np.array_split(u,40),np.array_split(v,40))]).astype(np.float32)
        G=im.astype(np.float32).copy(); G[y,x]=F; w=((a-cv2.dilate(c,np.ones((3,3))))>0).astype(np.float32); y0,y1,x0,x1=max(0,y.min()-60),y.max()+60,max(0,x.min()-60),x.max()+60; w=w[y0:y1,x0:x1]; df=(im[y0:y1,x0:x1]-G[y0:y1,x0:x1])*w[...,None]; sg=max(8,.35*np.sqrt(len(my))); o=cv2.GaussianBlur(df,(0,0),sg)/np.maximum(cv2.GaussianBlur(w,(0,0),sg),1e-3)[...,None]; k=cv2.GaussianBlur(c.astype(np.float32),(0,0),2)[y0:y1,x0:x1,None]; k=np.minimum(1,k*1.6); out[y0:y1,x0:x1]=out[y0:y1,x0:x1]*(1-k)+(G[y0:y1,x0:x1]+o.clip(-25,25))*k; print('  ',j,len(my),'오차 %.1f'%best[0],best[1].round(2))
    return out.clip(0,255).astype(np.uint8)
def poly(L,s=1.5): m=np.zeros((1080,1920),np.uint8); [cv2.fillPoly(m,[np.rint(np.array(p)*s).astype(np.int32)],1) for p in L]; return m
R=lambda a,b,c,d:[[a,b],[c,b],[c,d],[a,d]]
star=poly([R(1125,560,1195,640)])
import os
for k in (1,2):
    q=f'{P}raw_{k}.png'; 
    if not os.path.exists(q): cv2.imwrite(q,cv2.imread(f'{P}clean_{k}.png'))
if '1' in sys.argv[1:]:
    M=poly([R(498,565,622,662),R(845,155,968,212),R(838,212,915,268),R(888,248,948,328),R(426,95,456,132),R(454,125,482,176),R(0,228,48,312),R(1052,420,1118,460),R(918,588,1002,648)]); cv2.imwrite(P+'clean_1.png',heal(cv2.imread(P+'raw_1.png'),np.load(P+'depth_1b.npy').astype(np.float32),kcam(0),M,star))
if '2' in sys.argv[1:]:
    # 앞 신호등은 얇아서 깊이가 군데군데 비어 있었음 → 한 덩어리로 같은 거리에 세워 번지지 않게 함
    s2=lambda a,b,c,d:R(a,b+680,c,d+680); D=np.load(P+'cleandepth_2.npy').astype(np.float32); arm=poly([[[694,937],[1080,978],[1080,992],[694,950]],s2(696,258,758,286),s2(874,278,938,302),s2(1064,208,1080,325)],1); D[arm>0]=40.9;
    raw=cv2.imread(P+'raw_2.png'); av=star|cv2.dilate(arm,np.ones((9,9))); im=heal(raw,D,kcam(1),poly([s2(455,44,545,136),s2(402,100,424,140)],1),av)
    # 아스팔트는 무늬가 거의 없으므로: 둘레 색을 부드럽게 잇고, 깨끗한 아스팔트의 잔결만 얹음
    m=poly([[[232,960],[250,930],[330,920],[395,928],[455,985],[452,1010],[410,1052],[250,1030]],[[838,1310-1360+965],[898,915],[896,950],[862,1005],[770,1012],[800,975]]],1)*(1-cv2.dilate(arm,np.ones((5,5)))); q=cv2.resize(raw,(480,270),interpolation=3); w=1-cv2.resize(cv2.dilate(m|av,np.ones((15,15))),(480,270),interpolation=0).astype(np.float32); w0=w.copy(); L=q*w[...,None]
    lo=cv2.GaussianBlur(L,(0,0),9)/np.maximum(cv2.GaussianBlur(w,(0,0),9),1e-3)[...,None]; lo=cv2.resize(lo,(1920,1080),interpolation=cv2.INTER_CUBIC); T=raw[905:985,465:605].astype(np.float32); T=T-cv2.GaussianBlur(T,(0,0),12); T=np.vstack([T,T[::-1]]); T=np.hstack([T,T[:,::-1]]); T=np.tile(T,(7,7,1))[:1080,:1920]; k=cv2.GaussianBlur(m.astype(np.float32),(0,0),5)[...,None]; k=np.clip(k*1.8,0,1)*(1-arm[...,None]); im=(im*(1-k)+(lo+T)*k).clip(0,255).astype(np.uint8)
    cv2.imwrite(P+'clean_2.png',im); np.save(P+'cleandepth_2h.npy',D); cv2.imwrite('/tmp/vid/h_2.jpg',im[680:,:1200],[1,92])
a,b=[cv2.resize(cv2.imread(P+f'clean_{k}.png'),(1280,720),interpolation=3) for k in (1,2)]; cv2.imwrite('/tmp/vid/h_p.jpg',np.vstack([a,b]),[1,90])
