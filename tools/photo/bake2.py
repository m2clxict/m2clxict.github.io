from bake import *
import bake
def solve(px,py,x,y=.35):
    zz=np.linspace(-120,40,16001); u,v,_=proj('p3',np.stack([np.full_like(zz,x),np.full_like(zz,y),zz],-1)); i=np.abs(v-py).argmin(); return zz[i],u[i]
def ui(S): S=np.array(S,float); a=np.r_[0,np.cumsum(np.hypot(np.diff(S[:,0]),np.diff(S[:,1])))]; return a/a[-1]
def wheels(t,S,zs,r):
    G=loft(S,TU,TV); y,z=G[...,1],G[...,2]; side=np.abs(G[...,0])>.55
    for c in zs: d=np.hypot(z-c,y-r*.98); k=np.clip((r+.03-d)/.05,0,1)*side; t[:]=(t*(1-k[...,None])+np.array([38,36,35])*k[...,None]).astype(np.uint8); k=np.clip((r*.55-d)/.05,0,1)*side; t[:]=(t*(1-k[...,None])+np.array([120,118,116])*k[...,None]).astype(np.uint8)
    k=np.clip((.42-y)/.1,0,1)*.6*(np.abs(z)<np.abs(z).max()-.1); t[:]=(t*(1-k[...,None])+np.array([40,38,37])*k[...,None]).astype(np.uint8); return t
def sym(t): h=TV//2; o=t.copy(); o[:,h:]=t[:,:h][:,::-1]; return o
def best(t,W): return t
if __name__=='__main__':
    sed=full([('wr2',1),('wr',.02)],[('wf2',.6)],'sedan'); sed=sym(sed)
    suv=sym(full([('ws',1),('ws2',.3)],[],'suv')); a,b=ui(SED),ui(SUV); uu=np.linspace(0,1,TU); k0=b[5]+.35*(b[6]-b[5]); src=np.interp(uu,b[5:],a[5:])*(TU-1); mx,my=np.meshgrid(np.arange(TV,dtype=np.float32),src.astype(np.float32)); s2=cv2.remap(sed,mx,my,1); w=np.clip((uu-k0)/.02,0,1)[:,None,None]; suv=(suv*(1-w)+s2*w).astype(np.uint8)
    # 버스
    for x,yy in((1245,587),): zb,uu0=solve(x,yy,-10.3); print('버스 앞 z',zb,'u',uu0,'목표',x)
    CARS['bus3']=(BUS,(-10.3,0,zb-5.5),1); I=img('p3'); G,P,u,v,z=draw('p3',*CARS['bus3']); x0,x1,y0,y1=int(u.min())-14,int(u.max())+14,int(v.min())-14,int(v.max())+14; d=cv2.resize(I[y0:y1,x0:x1],None,fx=5,fy=5,interpolation=3); e=d.copy(); q=(np.stack([u-x0+.5,v-y0+.5],-1)*5).astype(int)
    for i in range(0,240,24): cv2.polylines(e,[q[i]],0,(0,0,255),1)
    for j in range(0,161,20): cv2.polylines(e,[q[:,j]],0,(0,255,255),1)
    cv2.imwrite('/tmp/vid/bus.jpg',np.hstack([d,e]))
    sed=wheels(sed,SED,(-1.42,1.42),.34); suv=wheels(suv,SUV,(-1.45,1.45),.37)
    cv2.imwrite('sedan.png',sed); cv2.imwrite('suv.png',suv)
    cv2.imwrite('/tmp/vid/c.jpg',np.hstack([cv2.resize(t.transpose(1,0,2),(900,560)) for t in(sed,suv)]))
