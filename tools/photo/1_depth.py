# 사진 5장(K1~K5)의 깊이 정리: 광장 사진의 사람·로봇·드론을 따로 세우고, 3D 에만 있는 물체는 지움. 결과: depth_*.npy, K1b.png(물체를 지운 광장)
import cv2,numpy as np,json
K='/home/claude/key/'; O='/tmp/vid/p3/'; D='/tmp/vid/dep/'; N=['K1_plaza','K2_avenue','K3_above_avenue','K4_station','K5_above_station']
ty=np.tan(np.radians(16)); tx=ty*16/9; y,x=np.mgrid[0:1080,0:1920].astype(np.float32); RX=((x+.5)/960-1)*tx; RY=(1-(y+.5)/540)*ty
def cam(k): return np.array(json.load(open(f'{D}{k}.json'))['m']).reshape(4,4).T
for k in range(5):
    d=np.load(f'{D}{k}.npy').clip(.5,4000)
    if k==0:
        im=cv2.imread(K+N[0]+'.png'); m=cam(0); dy=RX*m[1,0]+RY*m[1,1]-m[1,2]; gd=lambda h:(h-m[1,3])/dy
        s=(slice(700,1000),slice(200,600)); h=(dy*d+m[1,3])[s]; h0=float(np.median(h)); G=gd(h0); print('바닥 높이',h0)
        big=(np.abs(d-G)/G<.02)|(y>560)|((y>240)&(x>1150)&(y>.42*(x-1150)+130))                          # 바닥인 곳
        d=np.where(big&(d<G*1.02),G,d); base=d.copy(); mask=np.zeros((1080,1920),np.uint8)
        obj=[((740,700,96,276),966),((832,710,82,242),946),((1380,768,112,188),948),((1238,506,92,142),640),((1334,368,78,120),482),((1534,584,104,90),664),((12,338,52,114),446),((646,96,30,94),186),((680,156,30,90),242),((1186,244,240,162),None)]
        dr=float(np.median(np.load(f'{D}0.npy')[295:320,1280:1330]))
        for (a,b,w,h),f in obj:
            q=np.zeros((1080,1920),np.uint8); cv2.grabCut(im,q,(a,b,w,h),np.zeros((1,65)),np.zeros((1,65)),7,cv2.GC_INIT_WITH_RECT); q=cv2.morphologyEx(((q==1)|(q==3)).astype(np.uint8),cv2.MORPH_CLOSE,np.ones((5,5)))
            if f is None: q=np.zeros((1080,1920),np.uint8); q[b:b+h,a:a+w]=cv2.dilate((np.load(f'{D}0.npy')<21).astype(np.uint8),np.ones((3,3)))[b:b+h,a:a+w]
            n,l,st,_=cv2.connectedComponentsWithStats(q); q=np.isin(l,[i for i in range(1,n) if st[i,4]>60]).astype(np.uint8); z=dr if f is None else float(G[min(1079,f),a+w//2]); q2=cv2.dilate(q,np.ones((3,3))); d[q2>0]=z; mask|=q2; print((a,b),int(q.sum()),round(z,1))
        np.save(O+'mask_1.npy',mask); dl=cv2.dilate(mask,np.ones((13,13))); clean=cv2.inpaint(im,dl,9,cv2.INPAINT_TELEA); nz=cv2.GaussianBlur(np.random.default_rng(2).normal(0,9,(1080,1920,1)).astype(np.float32).repeat(3,2),(0,0),1); clean=np.where(dl[...,None]>0,(clean+nz).clip(0,255),clean).astype(np.uint8)
        cv2.imwrite(O+'K1b.png',clean); np.save(O+'depth_1b.npy',base); cv2.imwrite(O+'k1mask.jpg',np.hstack([cv2.resize(np.where(mask[...,None]>0,im,im//4),(960,540)),cv2.resize(clean,(960,540))]))
    if k==2: s=(slice(150,235),slice(790,915)); d[s]=cv2.morphologyEx(d[100:290,740:970],cv2.MORPH_CLOSE,np.ones((41,61)))[50:135,50:175]     # 3D 에만 있던 드론
    np.save(f'{O}depth_{k+1}.npy',d)
