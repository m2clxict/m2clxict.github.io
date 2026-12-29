# 내려받는 양 줄이기: 사진과 가림(알파)을 한 파일로 합치고, 휴대폰용 작은 파일(world/s)을 만듭니다.
# 원본(합치기 전 p*_a.webp, 큰 바닥 그림)은 작업 컴퓨터의 SRC 폴더에 있습니다.
import os,sys,cv2,numpy as np
from PIL import Image
SRC=sys.argv[1]; OUT=os.path.join(os.path.dirname(__file__),'../../public/world/'); S=OUT+'s/'; os.makedirs(S,exist_ok=True)
def save(im,p,q): im.save(p,quality=q,method=6,exact=True)
for i in range(1,6):
    c=Image.open(f'{SRC}/p{i}.webp').convert('RGB'); a=Image.open(f'{SRC}/p{i}_a.webp').convert('L').resize(c.size); im=c.copy(); im.putalpha(a); save(im,f'{OUT}p{i}.webp',82); save(im.resize((1024,576),Image.LANCZOS),f'{S}p{i}.webp',76)
    d=cv2.imread(f'{SRC}/p{i}_d.png',-1); cv2.imwrite(f'{OUT}p{i}_d.png',d,[cv2.IMWRITE_PNG_COMPRESSION,9]); cv2.imwrite(f'{S}p{i}_d.png',d[::2,::2],[cv2.IMWRITE_PNG_COMPRESSION,9])
for n,q,qs in (('gn',66,62),('gf',62,58),('gs',58,54),('gw',56,52)):
    im=Image.open(f'{SRC}/{n}.webp').convert('RGB'); print(n,im.size); save(im,f'{OUT}{n}.webp',q); save(im.resize((im.width//2,im.height//2),Image.LANCZOS),f'{S}{n}.webp',qs)
for n in ('w0','w1','w2','w3'): im=Image.open(f'{SRC}/{n}.webp').convert('RGB'); save(im,f'{OUT}{n}.webp',80); save(im.resize((512,512),Image.LANCZOS),f'{S}{n}.webp',76)
for n in ('trees','sp','cars','leaf'):
    im=Image.open(f'{SRC}/{n}.webp'); print(n,im.size,im.mode); k={'trees':2,'leaf':2}.get(n,1); save(im,f'{OUT}{n}.webp',84 if n!='leaf' else 80); save(im.resize((im.width//k,im.height//k),Image.LANCZOS) if k>1 else im,f'{S}{n}.webp',80)
import shutil; shutil.copy(f'{SRC}/sp_d.png',S)
for d in (OUT,S): print(d,sum(os.path.getsize(d+f) for f in os.listdir(d) if os.path.isfile(d+f) and not f.endswith('.json'))//1024,'KB')
