# 사진 사이를 메우는 영상 장면: 카메라는 역산한 값(sol/*.json), 색은 양끝 사진에 맞춤. 결과 /tmp/vid/p3/fr/*.png, frames.json
import sys; sys.path.insert(0,'/tmp/vid'); from geo import *
import os; O='/tmp/vid/p3/fr/'; os.makedirs(O,exist_ok=True); U='/mnt/user-data/uploads/'; KN=['K1_plaza','K2_avenue','K3_above_avenue','K4_station','K5_above_station']; KP=[cv2.imread(f'/home/claude/key/{n}.png') for n in KN]
st=lambda f:(lambda L:(L.mean(0),L.std(0)))(cv2.cvtColor(cv2.resize(f,(480,270)),cv2.COLOR_BGR2LAB).reshape(-1,3).astype(np.float32))
def tone(a,b): (m0,s0),(m1,s1)=st(a),st(b); g=np.clip(s1/s0,.8,1.3); g[1:]=np.clip(g[1:],.9,1.25); return g,m1-m0*g
def app(f,g,o): return cv2.cvtColor(np.clip(cv2.cvtColor(f,cv2.COLOR_BGR2LAB)*g+o,0,255).astype(np.uint8),cv2.COLOR_LAB2BGR)
J=lambda n:{int(k):np.array(v) for k,v in json.load(open(f'/tmp/vid/sol/{n}.json')).items()}
c=City(); out=[]
def orth(R): u,_,v=np.linalg.svd(R); return u@v
def interp(P,i):
    k=sorted(P); a=max([x for x in k if x<=i],default=k[0]); b=min([x for x in k if x>=i],default=k[-1]); t=0 if a==b else (i-a)/(b-a); M=P[a]*(1-t)+P[b]*t; M[:3,:3]=orth(M[:3,:3]); return M
def put(n,V,P,ix,g0,g1,span,clean=None):
    for i in ix:
        C=interp(P,i); t=np.clip((i-span[0])/(span[1]-span[0]),0,1); f=app(V[i],g0[0]*(1-t)+g1[0]*t,g0[1]*(1-t)+g1[1]*t)
        if clean: f=clean(f,i)
        D=c.depth(C,.7,57,nocar=1); np.save(f'{O}{n}{i:03d}.npy',D); cv2.imwrite(f'{O}{n}{i:03d}.png',f); out.append({'n':f'{n}{i:03d}','m':[round(float(v),5) for v in C.T.reshape(-1)]})
    print(n,len(ix),flush=True)
# 3번: 광장 → 도로(사람·로봇은 지움. 사진에서 오린 것을 3D 로 계속 보여 주므로)
T=json.load(open('/tmp/vid/w/trk2.json')); box={k:T[f'A137/{k}'] for k in ('uav','ra','rb','rc','dog','ppl')}
def clean3(f,i):
    if i>96: return f
    m=np.zeros((720,1280),np.uint8); a=str(min(221,i+131))
    for k,o in box.items():
        x,y,w,h=o[a]; p={'ppl':(12,8,12,60),'uav':(8,8,8,22),'dog':(14,6,14,26)}.get(k,(10,46,10,16)); 
        if x+w>0 and x<1280 and y<720: cv2.rectangle(m,(int(x-p[0]),int(y-p[1])),(int(x+w+p[2]),int(y+h+p[3])),1,-1)
    if not m.any(): return f
    s=cv2.resize(f,(1280,720),interpolation=cv2.INTER_AREA); s=cv2.inpaint(s,m,7,cv2.INPAINT_TELEA); s=np.where(m[...,None]>0,(s+cv2.GaussianBlur(np.random.default_rng(i).normal(0,8,(720,1280,1)).astype(np.float32).repeat(3,2),(0,0),1)),s).clip(0,255).astype(np.uint8); k=cv2.resize(cv2.GaussianBlur(m.astype(np.float32),(0,0),2),(1920,1080))[...,None]; return (f*(1-k)+cv2.resize(s,(1920,1080))*k).astype(np.uint8)
V=video(U+'233a55be-xict_flow_3_avenue_cf9ebacc_1080p.mp4'); g=tone(V[191],KP[1]); put('a',V,J('v3'),[60,66,72,77,82,87,92,97,102,107,112,118,124,132],g,g,(0,191),clean3)
# ④: 도로 위 → 지상국. 앞은 역산한 위치, 뒤는 원래 카메라 길(1픽셀 단위로 맞음), 가운데는 둘을 이음
V=video(U+'fbeaea35-G4_above_to_station_ca579a57.mp4'); A,G=J('v4'),J('v4g'); P={}
for i in sorted(G):
    t=np.clip((i-60)/(126-60),0,1); t=t*t*(3-2*t); M=(A.get(i,G[i]) if i<=126 else G[i])*(1-t)+G[i]*t; M[:3,:3]=orth(M[:3,:3]); P[i]=M
put('b',V,P,[8,16,24,32,40,48,55,62,69,76,83,90,97,104,111,118,124,130,136,142,148,154,160,167,175],tone(V[0],KP[2]),tone(V[191],KP[3]),(0,191))
V=video(U+'e5e42e99-xict_flow_6_clouds_6eabe302_1080p.mp4'); put('c',V,J('v6'),[14,28,42,54,66,78,88,96,102,107,111,115,119,123,127,132,138],tone(V[0],KP[3]),tone(V[138],KP[4]),(0,138))
json.dump(out,open('/tmp/vid/p3/frames.json','w')); c.close(); print('DONE',len(out))
R=[cv2.resize(cv2.imread(f"{O}{o['n']}.png"),(400,225),interpolation=3) for o in out]; R+=[np.zeros_like(R[0])]*(-len(R)%7); cv2.imwrite('/tmp/vid/p3/fr_view.jpg',np.vstack([np.hstack(R[i:i+7]) for i in range(0,len(R),7)]),[1,90])
