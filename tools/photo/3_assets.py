# 사이트용 파일 묶기: public/photo/ 에 사진(webp)·깊이(png)·오린 물체(sp)·scene.json
import cv2,numpy as np,json,os,glob
from PIL import Image
I='/tmp/vid/p3/'; K='/home/claude/key/'; O='/home/claude/xict-real/public/photo/'; os.makedirs(O,exist_ok=True); [os.remove(f) for f in glob.glob(O+'*')]
v0=np.arange(256,dtype=np.float32)
def look(f,k=.55,mid=.50,con=.62,black=.055,white=.95,sat=1.27):
    x=np.linspace(0,1,256); y=np.clip((x-black)/(white-black),0,1); c=1/(1+np.exp(-(y-mid)*(4+4*con))); c=(c-c[0])/(c[-1]-c[0]); M=np.zeros((1,256,3),np.uint8)
    M[0,:,0]=np.clip(v0+(255*(.45*y+.55*c)-v0)*k,0,255); M[0,:,1]=np.clip(128+(v0-128)*(1+(sat-1)*k)+.6*k,0,255); M[0,:,2]=np.clip(128+(v0-128)*(1+(sat-1)*k)+1.2*k,0,255); return cv2.cvtColor(cv2.LUT(cv2.cvtColor(f,cv2.COLOR_BGR2LAB),M),cv2.COLOR_LAB2BGR)
# 물체 윤곽을 2~3픽셀 바깥까지 그 물체 거리로 잡음(윤곽선 톱니 방지). 완만한 바닥은 그대로
def depth(d,f,w): h=w*9//16; d=d.astype(np.float32); r=max(3,round(d.shape[1]/1920*7)|1); e=cv2.erode(d,cv2.getStructuringElement(2,(r,r))); d=np.where(d>e*1.05,e,d); H,W=d.shape; g=d[((np.arange(h)+.5)/h*H).astype(int)][:,((np.arange(w)+.5)/w*W).astype(int)].clip(.5,4000); v=(np.log2(g/.5)/13*65535).round().astype(np.uint16); v=(v//8)*8; Image.fromarray(np.dstack([(v>>8).astype(np.uint8),(v&255).astype(np.uint8),np.zeros_like(v,np.uint8)])).save(f,optimize=True)
def pic(g,n,q): Image.fromarray(cv2.cvtColor(g,cv2.COLOR_BGR2RGB)).save(O+n+'.webp','WEBP',quality=q,method=6)
cm=lambda k:json.load(open(f'/tmp/vid/dep/{k}.json'))['m']; V=[]; tot=0
S=[('p1',I+'clean_1.png','depth_1b',0,86),('p2',I+'clean_2.png','cleandepth_2h',1,84),('p3',I+'clean_3.png','cleandepth_3',2,84),('p4',K+'K4_station.png','depth_4',3,84),('p5',K+'K5_above_station.png','depth_5',4,82)]
for n,f,d,c,q in S: pic(look(cv2.imread(f)),n,q); depth(np.load(I+d+'.npy'),O+n+'_d.png',960); V.append({'n':n,'m':[round(x,5) for x in cm(c)],'w':1})
for o in json.load(open(I+'frames.json')): n=o['n']; g=cv2.resize(look(cv2.imread(I+f'fr/{n}.png')),(1280,720),interpolation=cv2.INTER_AREA); pic(g,n,68); d=np.load(I+f'fr/{n}.npy').astype(np.float32); d=np.exp(cv2.GaussianBlur(np.log(d.clip(.5)),(0,0),7*d.shape[1]/1920)) if n[0]=='a' and n<'a100' else d; depth(d,O+n+'_d.png',480); V.append({'n':n,'m':o['m'],'w':.6})
im=cv2.imread(K+'K1_plaza.png'); Image.fromarray(cv2.cvtColor(cv2.resize(look(im),(1600,900),interpolation=cv2.INTER_AREA),cv2.COLOR_BGR2RGB)).save(O+'poster.webp','WEBP',quality=62)
# 오린 물체
T=cv2.imread(I+'sp.png',-1); Z=np.load(I+'sp_z.npy'); Q=json.load(open(I+'sp.json')); a=T[...,3]; g=look(T[...,:3]); Image.fromarray(np.dstack([cv2.cvtColor(g,cv2.COLOR_BGR2RGB),a])).save(O+'sp.webp','WEBP',quality=88,method=6,exact=True)
z=np.clip(Z,.5,4000); v=(np.log2(z/.5)/13*65535).round().astype(np.uint16); Image.fromarray(np.dstack([(v>>8).astype(np.uint8),(v&255).astype(np.uint8),np.zeros_like(v,np.uint8)])).save(O+'sp_d.png',optimize=True)
D={1:np.load(I+'depth_1b.npy'),2:np.load(I+'cleandepth_2h.npy'),3:np.load(I+'cleandepth_3.npy'),4:np.load(I+'depth_4.npy')}
def W(k,x,y): m=np.array(cm(k-1)).reshape(4,4).T; z=float(np.median(D[k][y-2:y+3,x-2:x+3])); t=np.tan(np.radians(16)); p=m@np.array([((x+.5)/960-1)*t*16/9*z,(1-(y+.5)/540)*t*z,-z,1]); return [round(float(v),2) for v in p[:3]]
R,B,Y='ff4a5a','6db8ff','7fe3ff'; ap=W(1,955,40); up=lambda p,x,z:[p[0]+x*600,p[1]+600,p[2]+z*600]
# 끝점: [x,y,z] 고정 좌표 | {'s': 물체, 'p': 오린 그림 안의 위치 px} | {'lane': 차선, 'z': 기준 위치} (지나가는 차를 따라감)
s=lambda n,x,y:{'s':n,'p':[x,y]}
bot,b2,b3,dog,uav,man,wom=s('r5',1443,862),s('r3',1284,582),s('r4',1373,434),s('dog',1588,606),s('uav',1300,296),s('man',818,806),s('wom',862,798)
pL,pR,dr=W(2,503,598),W(2,1200,664),W(2,903,106); A=[W(3,382,618),W(3,1284,492),W(3,672,306),W(3,707,522),W(3,1072,734)]
d1,d2,d3=W(4,440,462),W(4,928,470),W(4,1690,470); L=lambda i,z:{'lane':i,'z':z}
G=[{'q':[-1,-.5,.256,.267],'links':[[ap,p,R,w] for p,w in ((bot,2.4),(b2,2),(b3,2),(dog,2.2))]+[[ap,p,B,2.1] for p in (uav,man,wom)],'lq':[.075,.1,.25,.26],'labels':[['PHYSICAL AI · 배송 로봇',R,bot,46,14],['PHYSICAL AI · 점검 로봇',R,dog,44,20],['UAV · 공중 지원 노드',B,uav,74,-22],['SMALL CELL · 지상 기지국',B,ap,18,10]]},
 {'q':[.345,.365,.475,.5],'links':[[pR,L(3,-45),Y,2.4],[pR,L(4,-24),Y,2.2],[pL,L(1,-34),Y,2.2],[L(4,-24),L(3,-45),R,2.4],[pL,dr,B,2]],'labels':[['C-V2X · 차량 간 통신',R,L(4,-24),34,-22],['UAV · U2X',B,dr,34,0]]},
 {'q':[.515,.54,.598,.615],'links':[[a,L(3,-8),Y,2.6] for a in A],'labels':[['BEAM FOCUS · ZERO-INTERFERENCE',Y,L(3,-8),26,30],['CELL-FREE AP',Y,A[1],16,-8]]},
 {'q':[.66,.678,.79,.8],'links':[[d1,up(d1,-.12,.1),B,3],[d2,up(d2,-.45,.1),B,2.6],[d3,up(d3,.3,0),B,2.6]],'lq':[.665,.68,.728,.742],'labels':[['NTN GATEWAY · 위성 지상국',B,d2,40,-26]]}]
json.dump({'views':V,'groups':G,'sp':Q},open(O+'scene.json','w'),ensure_ascii=False,separators=(',',':'))
F=glob.glob(O+'*'); print('파일',len(F),'합계 MB',round(sum(map(os.path.getsize,F))/1e6,2),'깊이 MB',round(sum(os.path.getsize(f) for f in F if f.endswith('_d.png'))/1e6,2))
