from cars import *
import json
FIT={'wr2':((1.03,1,1.06),(0,0,-.12)),'wr':((1.06,1.02,1.1),(-.05,0,-.1)),'wf2':((1.06,1.03,1.24),(-.05,0,-.5)),'bf':((1.03,1.02,1.03),(-.05,0,-.05)),'ws2':((1.07,1.02,1.12),(0,0,-.2)),'bs':((1.07,1.02,1.08),(0,0,-.1)),'ws':((1.05,1.0,1.1),(0,0,-.15))}
SC=json.load(open('/home/claude/xict-real/public/world/scene.json'))['sp']['sp']; SP=cv2.imread('/home/claude/xict-real/public/world/sp.webp',-1)
TU,TV=256,160
def one(k):
    S,pos,f=CARS[k]; sc,of=FIT[k]; G=loft(S,TU,TV); L=G*np.array(sc); P=L.copy()
    if f<0: P[...,2]*=-1
    P=P+np.array(pos)+np.array(of); u,v,z=proj('p3',P); I=img('p3'); h,w=I.shape[:2]
    # 마스크: 오려 둔 조각의 알파(1920 기준)
    o=SC[k]; a=SP[o['at'][1]:o['at'][1]+o['at'][3],o['at'][0]:o['at'][0]+o['at'][2],3]; r=w/1920; M=np.zeros((h,w),np.uint8); bw,bh=int(round(o['box'][2]*r)),int(round(o['box'][3]*r)); bx,by=int(round(o['box'][0]*r)),int(round(o['box'][1]*r)); M[by:by+bh,bx:bx+bw]=cv2.resize(a,(bw,bh))>150
    y0,y1,x0,x1=by-30,by+bh+30,bx-30,bx+bw+30; c=I[y0:y1,x0:x1]; mk=cv2.erode(M[y0:y1,x0:x1],np.ones((3,3),np.uint8)); c=cv2.inpaint(c,(1-mk).astype(np.uint8),5,cv2.INPAINT_TELEA)
    col=cv2.remap(c,(u-x0).astype(np.float32),(v-y0).astype(np.float32),cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE); im=cv2.remap(mk.astype(np.float32),(u-x0).astype(np.float32),(v-y0).astype(np.float32),1)
    s=3; Zb=zbuf(u-x0,v-y0,z,c.shape,s); us=((u-x0)*s).round().astype(int).clip(0,Zb.shape[1]-1); vs=((v-y0)*s).round().astype(int).clip(0,Zb.shape[0]-1); vis=z<Zb[vs,us]+.28
    du=np.gradient(P,axis=0); dv=np.gradient(P,axis=1); n=np.cross(du,dv); n/=np.linalg.norm(n,axis=-1,keepdims=True)+1e-9; ctr=P.mean((0,1)); out=((P-ctr)*n).sum(-1); n*=np.where(out>0,1,-1)[...,None]; V=L_cam-P; V/=np.linalg.norm(V,axis=-1,keepdims=True); cs=(n*V).sum(-1)
    W=np.clip((cs-.12)/.3,0,1)*vis*np.clip(im,.05,1); W=cv2.GaussianBlur(cv2.erode(W.astype(np.float32),np.ones((3,3))),(0,0),1.2)
    return col.astype(np.float32),W
L_cam=L['p3'][:3,3]
def full(rear,front,name):
    c,w=0,0
    for k,pw in rear+front:
        a,b=one(k)
        for cc,ww in((a,b),(a[:,::-1],b[:,::-1]*.35)): ww=ww**2*pw; c=c+cc*ww[...,None]; w=w+ww
    ok=w>.004; o=(c/np.maximum(w,1e-6)[...,None]).clip(0,255).astype(np.uint8); o=cv2.inpaint(o,(~ok).astype(np.uint8),4,cv2.INPAINT_TELEA); print(name,'빈 곳',round(float((~ok).mean()),3)); return look(o)
if __name__=='__main__':
    T={'sedan':full([('wr2',1),('wr',.02)],[('wf2',.6)],'sedan'),'suv':full([('ws',1),('ws2',.3)],[],'suv')}
    cv2.imwrite('/tmp/vid/c.jpg',np.vstack([cv2.resize(cv2.rotate(t,cv2.ROTATE_90_CLOCKWISE) if 0 else t.transpose(1,0,2),(1280,800)) for t in T.values()]))
    for k,t in T.items(): cv2.imwrite(k+'.png',t)
