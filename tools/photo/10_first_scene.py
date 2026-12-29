# 첫 장면 사진(p1) 손질: 드론 뒤 유리·바닥은 원본 화소를 되살리고, 드론에 가렸던 곳만 벽/바닥 평면을 따라 옆에서 가져와 메웁니다.
import cv2,numpy as np,sys
from PIL import Image
D='/home/claude/xict-real/public/world/'; W,H=1600,900
ns={'np':np,'cv2':cv2,'v0':np.arange(256,dtype=np.float32)}; src=open('/home/claude/world/look_src.py').read(); exec(src,ns); look=ns['look']
m=np.array([0.71934,0,0.69466,0,0.34733,0.86603,-0.35967,0,-0.60159,0.5,0.62297,0,21.66339,13.5,43.82823,1]).reshape(4,4).T; TY=np.tan(np.radians(16)); TX=TY*16/9
K=cv2.resize(cv2.imread('/mnt/user-data/uploads/7a0c865f-image.png'),(W,H),interpolation=cv2.INTER_AREA); cl=cv2.resize(cv2.imread('/home/claude/world/p1_healed.webp'),(W,H),interpolation=cv2.INTER_AREA)
def rays(w,h):
    y,x=np.mgrid[:h,:w]; return np.stack([((x+.5)/w*2-1)*TX,(1-(y+.5)/h*2)*TY,-np.ones((h,w))],-1)@m[:3,:3].T
def plane(w,h):
    r=rays(w,h); a=(49-m[0,3])/r[...,0]; b=(.1-m[1,3])/r[...,1]; a[a<0]=1e9; b[b<0]=1e9; return np.minimum(a,b),r
z,r=plane(W,H); P=r*z[...,None]+m[:3,3]
def uv(Q):
    q=(Q-m[:3,3])@m[:3,:3]; zz=-q[...,2]; return (q[...,0]/zz/TX*.5+.5)*W-.5,(-q[...,1]/zz/TY*.5+.5)*H-.5
# 드론 윤곽
x0,y0,x1,y1=960,190,1250,360; g=np.full((H,W),2,np.uint8); g[y0:y1,x0:x1]=2; gm=g[y0-10:y1+10,x0-10:x1+10]; c=K[y0-10:y1+10,x0-10:x1+10]
hs=cv2.cvtColor(c,cv2.COLOR_BGR2HSV); lum=c.max(-1); fg=((lum>205)|((hs[...,1]>70)&(hs[...,0]<30)&(lum>110))|((hs[...,1]>120)&(lum>120))).astype(np.uint8)
yy,xx=np.mgrid[:H,:W]; dr=np.zeros((H,W),np.uint8); f=np.zeros((H,W),np.uint8); f[y0-10:y1+10,x0-10:x1+10]=fg
# 860px 기준 좌표로 잰 몸통·모터·다리·상자
def el(cx,cy,a,b): dr[((xx-cx)/a)**2+((yy-cy)/b)**2<1]=1
S=lambda x,y:(880+x/3,130+y/3)
for x,y,a,b in((615,370,108,72),(525,248,30,34),(355,372,32,36),(873,328,32,38),(715,462,34,40)): u,v=S(x,y); el(u,v,a/3,b/3)
for x,y,a,b in((925,318,80,26),(570,212,72,16),(480,246,40,16)): u,v=S(x,y); el(u,v,a/3,b/3)
for (a,b,c1,d1,t) in((525,262,590,325,12),(370,380,530,378,9),(700,356,870,345,9),(640,395,715,455,12),(560,420,495,490,7),(635,425,655,500,7),(700,470,630,525,7),(585,430,545,520,5),(618,430,620,545,5),(640,425,700,470,8)): cv2.line(dr,tuple(int(q) for q in S(a,b)),tuple(int(q) for q in S(c1,d1)),1,t)
q=[S(*p) for p in((520,510),(585,478),(675,500),(675,590),(600,625),(520,600))]; cv2.fillPoly(dr,[np.int32(q)],1)
f2=cv2.morphologyEx(f,cv2.MORPH_OPEN,np.ones((2,2),np.uint8)); flag=np.zeros_like(f); flag[300:360,1140:1190]=1; dr=cv2.dilate(dr,np.ones((5,5)))
box=np.zeros((H,W),np.float32); box[176:352,935:1262]=1; rb=(np.linalg.norm(P-P[372,1168],axis=-1)<2.2); 
im=cl.copy().astype(np.float32); zone=cv2.GaussianBlur(cv2.erode(((box>0)&(yy<305+(xx-960)*.0)|((box>0)&(xx<1135))|((box>0)&(xx>1195)&(yy<345))).astype(np.float32),np.ones((5,5))),(0,0),2)[...,None]
src=K.astype(np.float32)
# 가려진 곳: 같은 평면에서 z 로 민 자리의 화소
ys,xs=np.nonzero(dr); best=None; edge=cv2.dilate(dr,np.ones((9,9)))-dr; ey,ex=np.nonzero(edge)
B=cv2.dilate(dr,np.ones((3,3))); B[295:470,1110:1230]=1; B[:470,690:830]=1
for dz in np.concatenate([np.arange(3,9,.05),-np.arange(3,9,.05)]):
    def at(y,x): Q=P[y,x].copy(); Q[:,2]+=dz; u,v=uv(Q); return u.astype(np.float32),v.astype(np.float32)
    u,v=at(ey,ex); e=np.abs(cv2.remap(K,u[None],v[None],1)[0].astype(float)-K[ey,ex]).sum(-1).clip(0,90).mean(); u2,v2=at(ys,xs); hit=cv2.remap(B,u2[None],v2[None],0,borderValue=1)[0].mean(); s=e+hit*60
    if best is None or s<best[0]: best=(s,dz,hit)
print('민 거리',best); Q=P[ys,xs].copy(); Q[:,2]+=best[1]; u,v=uv(Q); u=u.astype(np.float32); v=v.astype(np.float32); col=cv2.remap(K,u[None],v[None],1)[0].astype(np.float32); hb=cv2.remap(B,u[None],v[None],0,borderValue=1)[0]; col[hb>0]=cl[ys,xs][hb>0]
fill=src.copy(); fill[ys,xs]=col; sm=cv2.GaussianBlur(dr.astype(np.float32),(0,0),1.2)[...,None]; src=np.where(dr[...,None]>0,fill,src*(1-sm)+cv2.GaussianBlur(fill,(0,0),1)*sm)
im=im*(1-zone)+src*zone; out=look(im.clip(0,255).astype(np.uint8)); Image.fromarray(cv2.cvtColor(out,cv2.COLOR_BGR2RGB)).save(D+'p1.webp',quality=88)
# 깊이·가림
d=cv2.imread('/home/claude/world/pub/p1_d.png',-1)[...,:3]; h,w=d.shape[:2]; zd=.5*2**((d[...,2].astype(np.float32)*256+d[...,1])/65535*13); zp,_=plane(w,h); a=cv2.imread('/home/claude/world/pub/p1_a.webp',0).copy()
R=np.zeros((h,w),bool); s=w/W; R[int(150*s):int(420*s),int(845*s):int(1260*s)]=1; R|=(np.mgrid[:h,:w][0]>470*s); zd[R]=zp[R]; k=np.log2(zd/.5)/13*65535; k=k.clip(0,65535).astype(np.uint16); o=np.zeros((h,w,3),np.uint8); o[...,2]=k>>8; o[...,1]=k&255; cv2.imwrite(D+'p1_d.png',o)
a[215:420,850:1262]=255; a[470:]=255; a[195:300,120:300]=255; a[125:200,410:550]=255; tk=np.zeros_like(a); cv2.fillPoly(tk,[np.array([[172,112],[200,112],[212,248],[186,248]]),np.array([[468,74],[486,74],[491,160],[474,160]])],255); tk=cv2.dilate(tk,np.ones((5,5))); o1=cv2.inpaint(out,tk,5,cv2.INPAINT_TELEA); Image.fromarray(cv2.cvtColor(o1,cv2.COLOR_BGR2RGB)).save(D+'p1.webp',quality=88); a[180:260,168:220]=255; a[98:165,464:496]=255; Image.fromarray(a).save(D+'p1_a.webp',quality=70)
cv2.imwrite('/tmp/vid/c.jpg',np.hstack([cv2.resize(out[130:420,850:1300],(1250,806)),cv2.resize((K*(1-dr[...,None]))[130:420,850:1300],(1250,806))]))
