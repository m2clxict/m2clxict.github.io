import json,sys
from rect import *
ns={'np':np,'cv2':cv2,'v0':np.arange(256,dtype=np.float32)}; exec(open('/home/claude/world/look_src.py').read(),ns); look=ns['look']
# 윤곽: [z(앞이 +), 지붕선 높이, 허리 높이, 아래 반폭, 허리 반폭, 지붕 반폭]
SED=[[-2.40,.34,.30,.70,.72,.60],[-2.46,.62,.55,.80,.84,.70],[-2.42,.98,.86,.82,.88,.70],[-1.95,1.08,.96,.86,.91,.66],[-1.05,1.41,.98,.90,.92,.60],[-.2,1.47,.97,.90,.92,.62],[.45,1.42,.95,.90,.92,.60],[1.25,1.02,.92,.90,.91,.68],[2.0,.86,.80,.86,.88,.66],[2.36,.66,.58,.76,.80,.62],[2.40,.32,.30,.68,.70,.58]]
SUV=[[-2.36,.38,.34,.74,.76,.64],[-2.44,.80,.70,.84,.88,.76],[-2.36,1.10,1.00,.88,.92,.76],[-2.10,1.62,1.06,.90,.94,.68],[-1.2,1.70,1.06,.92,.95,.68],[0,1.69,1.05,.92,.95,.67],[.55,1.60,1.04,.92,.95,.65],[1.3,1.14,1.00,.92,.94,.72],[2.05,.98,.88,.88,.92,.70],[2.36,.74,.64,.80,.84,.66],[2.40,.36,.34,.72,.74,.62]]
BUS=[[-5.48,.36,.34,1.15,1.16,1.1],[-5.5,2.0,1.2,1.2,1.24,1.2],[-5.45,3.05,1.2,1.23,1.25,1.12],[-5.1,3.18,1.2,1.23,1.25,1.12],[0,3.2,1.2,1.23,1.25,1.12],[5.1,3.18,1.2,1.23,1.25,1.12],[5.45,3.0,1.2,1.23,1.25,1.12],[5.52,1.6,1.1,1.2,1.24,1.2],[5.48,.36,.34,1.15,1.16,1.1]]
def loft(S,nu,nv):
    S=np.array(S,float); al=np.r_[0,np.cumsum(np.hypot(np.diff(S[:,0]),np.diff(S[:,1])))]; al/=al[-1]; u=np.linspace(0,1,nu); Z,T,B,wb,wm,wt=[np.interp(u,al,S[:,i]) for i in range(6)]
    G=np.zeros((nu,nv,3)); lo=np.minimum(.28,T-.02)
    for i in range(nu):
        X=[wb[i],wm[i],wm[i]*.985,wt[i],wt[i]*.55,0]; Y=[lo[i],min(.55*B[i]+.15,B[i]),B[i],T[i]-.05*(T[i]>.6),T[i]-.01,T[i]]
        px=np.array(X+[-a for a in X[-2::-1]]); py=np.array(Y+Y[-2::-1]); w=np.array([.35,.45,.75,.45,.45,.45,.45,.75,.45,.35]); c=np.r_[0,np.cumsum(w)]; c/=c[-1]; v=np.linspace(0,1,nv); G[i,:,0]=np.interp(v,c,px); G[i,:,1]=np.interp(v,c,py); G[i,:,2]=Z[i]
    return G   # x: 차 진행 방향 기준이 아니라 세계 x(뒤에서 볼 때 오른쪽이 +), z: 앞이 +
def draw(n,S,pos,front):
    # front=+1 이면 앞이 카메라(+z)를 봄, -1 이면 뒤가 보임
    G=loft(S,240,161); P=G.copy(); 
    if front<0: P[...,2]*=-1
    else: P[...,0]*=1
    P=P+np.array(pos); u,v,z=proj(n,P); return G,P,u,v,z
def zbuf(u,v,z,shape,s=2):
    H,W=shape[0]*s,shape[1]*s; Zb=np.full((H,W),1e9,np.float32); q=np.stack([u*s,v*s],-1)
    for i in range(u.shape[0]-1):
        for j in range(u.shape[1]-1):
            p=np.array([q[i,j],q[i+1,j],q[i+1,j+1],q[i,j+1]]); x0,y0=np.floor(p.min(0)).astype(int); x1,y1=np.ceil(p.max(0)).astype(int); d=z[i:i+2,j:j+2].mean(); x0,y0=max(x0,0),max(y0,0); Zb[y0:y1+1,x0:x1+1]=np.minimum(Zb[y0:y1+1,x0:x1+1],d)
    return Zb
CARS={'wr2':(SED,(10.3,0,13.81),-1),'wr':(SED,(3.5,0,3.05),-1),'wf2':(SED,(-3.5,0,-5.06),1),'bf':(SED,(-6.9,0,.36),1),'ws2':(SUV,(3.5,0,-31.09),-1),'bs':(SUV,(6.9,0,-28.0),-1),'ws':(SUV,(6.9,0,-37.5),-1)}
if __name__=='__main__':
    I=img('p3'); out=[]
    for k,(S,pos,f) in CARS.items():
        G,P,u,v,z=draw('p3',S,pos,f); x0,x1,y0,y1=int(u.min())-14,int(u.max())+14,int(v.min())-14,int(v.max())+14; c=I[y0:y1,x0:x1].copy(); s=5; d=cv2.resize(c,None,fx=s,fy=s,interpolation=3); e=d.copy()
        q=(np.stack([u-x0+.5,v-y0+.5],-1)*s).astype(int)
        for i in range(0,240,24): cv2.polylines(e,[q[i]],0,(0,0,255),1)
        for j in range(0,161,20): cv2.polylines(e,[q[:,j]],0,(0,255,255),1)
        h=560; t=np.hstack([d,e]); out.append(cv2.resize(t,(int(t.shape[1]*h/t.shape[0]),h)))
    r1=np.hstack(out[:4]); r2=np.hstack(out[4:]); W=max(r1.shape[1],r2.shape[1]); cv2.imwrite('/tmp/vid/c.jpg',np.vstack([np.pad(r,((0,0),(0,W-r.shape[1]),(0,0))) for r in(r1,r2)]))
