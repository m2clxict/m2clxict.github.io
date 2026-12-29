import cv2,json,numpy as np
D='/home/claude/xict-real/public/world/'; TY=np.tan(np.radians(16)); TX=TY*16/9
L={l['n']:np.array(l['m']).reshape(4,4).T for l in json.load(open(D+'layers.json'))}
S={'p1':'7a0c865f-image.png','p2':'a005a7a1-image.jpg','p3':'b1c9fed7-image.png','p4':'70962de3-image.png','p5':'bd4fca57-image.png'}
IM={}
def img(n):
    if n not in IM: IM[n]=cv2.imread('/mnt/user-data/uploads/'+S[n])
    return IM[n]
def proj(n,P):
    m=L[n]; q=(P-m[:3,3])@m[:3,:3]; z=-q[...,2]; h,w=img(n).shape[:2]; return ((q[...,0]/z/TX+1)/2*w-.5).astype(np.float32),((1-q[...,1]/z/TY)/2*h-.5).astype(np.float32),z
def rect(n,O,U,V,w,h,ppm):
    # O 왼쪽 위 모서리, U 오른쪽 방향, V 아래 방향(단위벡터), w,h 미터
    a=(np.arange(int(w*ppm))+.5)/ppm; b=(np.arange(int(h*ppm))+.5)/ppm; P=np.array(O,float)+a[None,:,None]*np.array(U,float)+b[:,None,None]*np.array(V,float); u,v,_=proj(n,P); return cv2.remap(img(n),u,v,cv2.INTER_CUBIC,borderValue=(255,0,255))
