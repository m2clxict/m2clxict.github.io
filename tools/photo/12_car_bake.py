from bake2 import *
sed=cv2.imread('sedan.png'); suv=cv2.imread('suv.png')
S,pos=BUS,(-10.3,0,-61.08-5.5); G=loft(S,TU,TV); P=G*np.array([1.0,.93,1.08])+np.array(pos)+np.array([0,0,-.45]); u,v,z=proj('p3',P); I=img('p3'); col=cv2.remap(I,u,v,2).astype(np.float32); x0,y0=int(u.min())-9,int(v.min())-9; Zb=zbuf(u-x0,v-y0,z,(int(v.max())+9-y0,int(u.max())+9-x0),4); us=((u-x0)*4).round().astype(int).clip(0,Zb.shape[1]-1); vs=((v-y0)*4).round().astype(int).clip(0,Zb.shape[0]-1); vis=z<Zb[vs,us]+.35
n=np.cross(np.gradient(P,axis=0),np.gradient(P,axis=1)); n/=np.linalg.norm(n,axis=-1,keepdims=True)+1e-9; n*=np.where(((P-P.mean((0,1)))*n).sum(-1)>0,1,-1)[...,None]; V=L_cam-P; V/=np.linalg.norm(V,axis=-1,keepdims=True); W=(np.clip(((n*V).sum(-1)-.1)/.2,0,1)*vis).astype(np.float32); W=cv2.erode(W,np.ones((3,3)))
# 앞(+z)이 u=1 쪽. 보이는 옆면은 +x(=v 앞쪽 절반)
o=col.clip(0,255).astype(np.uint8); y=G[...,1]; green=np.median(o[(W>.5)&(y>2.9)&(np.abs(G[...,2])>3.5)],0); print('초록',green)
h=TV//2; o[:,h:]=np.where((W[:,h:]>.3)[...,None],o[:,h:],o[:,:h][:,::-1]); w=np.maximum(W,np.where(np.arange(TV)[None]>=h,W[:,::-1],0)); 
o=np.where((w>.15)[...,None],o,0); bad=(w<=.15); back=np.arange(TU)[:,None]<TU*.2; o[bad]=green*.92
# 뒷면 창
yy=y; bk=(G[...,2]<-5.44); o[bk&(yy>1.7)&(yy<2.75)&(np.abs(G[...,0])<1.0)]=(48,44,40); o=cv2.GaussianBlur(o,(0,0),.6)
bus=look(o); bus=wheels(bus,BUS,(-3.3,3.0),.5)
at=np.hstack([np.pad(t,((0,0),(8,8),(0,0)),mode='edge') for t in(sed,suv,bus)]); at=np.pad(at,((8,8),(0,0),(0,0)),mode='edge'); print(at.shape)
Image=__import__('PIL.Image',fromlist=['x']); Image.fromarray(at[...,::-1]).save('/home/claude/xict-real/public/world/cars.webp',quality=90)
json.dump({'size':[at.shape[1],at.shape[0]],'tv':TV,'tu':TU,'pad':8,'sedan':SED,'suv':SUV,'bus':[[a*1.0,b*.97,c,d,e,f] for a,b,c,d,e,f in BUS]},open('/home/claude/xict-real/public/world/cars.json','w'),separators=(',',':'))
cv2.imwrite('/tmp/vid/c.jpg',cv2.resize(at.transpose(1,0,2),None,fx=4,fy=4,interpolation=3))
