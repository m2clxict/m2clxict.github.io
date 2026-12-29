# 하나로 이어진 원본: 광장(멈춤 60) → 도로 → 지상국. 총 464프레임, 끝은 6번 원본의 첫 프레임(p=.6, t=60)과 동일.
import asyncio, sys, base64, time
import numpy as np
from scipy.interpolate import PchipInterpolator
from playwright.async_api import async_playwright
N=464; HOLD=60
K=PchipInterpolator([60,125,170,205,235,290,345,405,463],[1,.95,.912,.872,.845,.80,.725,.645,.6])
import json
KF=json.load(open(sys.argv[1])); R0,R1=int(sys.argv[5]),int(sys.argv[6]); OUT=sys.argv[2]; VW,VH=int(sys.argv[3]),int(sys.argv[4])
def P(i): return KF[i][0]
R=.4  # 멈춤 구간의 시간 속도
def TT(i): return KF[i][1]
REP=[('camera.position.copy(ps.pos); camera.up.set(0, 1, 0);','if (window.__fov) { camera.fov = window.__fov; camera.updateProjectionMatrix(); } camera.position.copy(ps.pos); camera.up.set(0, 1, 0);'),
 ('  const pose = (p) => {\n','  const pose = window.__pose = (p) => { if (window.__cam) { const c = window.__cam; return { pos: V3(...c.pos), tgt: V3(...c.tgt), d: c.d }; }\n'),
 ('{ p: 0.67, t: V3(3, 5, -30), d: 150, az: 24, el: 24 }','{ p: 0.67, t: V3(0, 8, -24), d: 165, az: 3, el: 33 }'),
 ('{ p: 0.95, t: V3(32.5, 1.6, 27.0), d: 17.5, az: -68, el: 9 }','{ p: 0.95, t: V3(32.6, 2.4, 25.4), d: 26, az: -45, el: 27 }'),
 ('{ p: 0.975, t: V3(32.5, 1.5, 27.0), d: 14.5, az: -80, el: 6 }','{ p: 0.975, t: V3(34.6, 2.1, 28.2), d: 23.6, az: -44, el: 29 }'),
 ('const HOR = lin(0xd3dfec), ZEN = lin(0x76a4dc);','const HOR = lin(0xe2e5e6), ZEN = lin(0xc3cbd0);'),
 ('new T.DirectionalLight(lin(0xffeed6), 2.35)','new T.DirectionalLight(lin(0xf4f3ee), 1.25)'),
 ('new T.HemisphereLight(lin(0xdde8f4), lin(0x7d7f78), 0.75)','new T.HemisphereLight(lin(0xe9edef), lin(0x8a8b85), 1.35)'),
 ('const GLASS = [0x8fa6b8, 0x7e98ab, 0x9db2bb, 0x73889a, 0xa3b0bc, 0x8c9e9e, 0xa9b6c4, 0x6d8496]','const GLASS = [0xa9b7c0, 0xc3c8c9, 0x9db0bc, 0xcfd2d1, 0xb4bfc5, 0xb9c2c4, 0xd3d5d3, 0xa3b3bd]'),
 ('const BRICK = [0xa8705c, 0x996a58, 0xa98774, 0x8f6656]','const BRICK = [0xcfd1cf, 0xc5c9ca, 0xd6d6d2, 0xbfc5c7]'),
 ('const greens = [0x6f8f4e, 0x7c9a55, 0x5f8445, 0x86a35c, 0x6a8c58]','const greens = [0x587a44, 0x5e8048, 0x527340, 0x628449, 0x577a46]'),
 ('const BUSC = [0x2f6fd8, 0x2f9e57, 0x2f6fd8]','const BUSC = [0x2f9e57, 0x2f9e57, 0x2f9e57]')]
async def main(frames,out):
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        pg=await b.new_page(viewport={'width':VW,'height':VH}); pg.on('pageerror',lambda e:print('ERR',e,flush=True))
        async def sc(route):
            r=await route.fetch(); s=await r.text(); a='m.frustumCulled = false; return m; };'; assert s.count(a)==1
            s=s.replace(a,'m.frustumCulled = false; m.layers.set(1); return m; };'); q='renderer.render(cityW.scene, camera);'; assert s.count(q)==1
            s=s.replace(q,q+''' if (window.__wantD) { const S = cityW.scene, W = window.innerWidth, H = window.innerHeight, dm = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side: T.DoubleSide }); const rt = new T.WebGLRenderTarget(W, H); const bg = S.background, hid = []; S.background = null; S.traverse((o) => { if (o.visible && (o.isSprite || o.isLine || o.isLineSegments || o.isPoints || (o.material && !Array.isArray(o.material) && (o.material.transparent || o.material.depthWrite === false || o.material.isShaderMaterial)))) { hid.push([o, o.material && o.material.type, o.geometry && o.geometry.type]); o.visible = false; } }); S.overrideMaterial = dm; renderer.setRenderTarget(rt); renderer.setClearColor(0xffffff, 1); renderer.clear(); renderer.render(S, camera); const b = new Uint8Array(W * H * 4); renderer.readRenderTargetPixels(rt, 0, 0, W, H, b); renderer.setRenderTarget(null); S.overrideMaterial = null; S.background = bg; hid.forEach((h) => { h[0].visible = true; }); window.__D = { b, near: camera.near, far: camera.far, m: camera.matrixWorld.toArray(), proj: camera.projectionMatrix.toArray(), hid: hid.map((h) => h[1] + '/' + h[2]) }; }''')
            await route.fulfill(response=r,body=s)
        async def ct(route):
            r=await route.fetch(); s=await r.text(); a='focusGlow.scale.setScalar(3.8); scene.add(focusGlow);'; assert s.count(a)==1
            s=s.replace(a,a+' [focusRing, focusDisk, focusGlow].forEach((o) => o.layers.set(1));')
            for x,y in REP: assert s.count(x)==1,x; s=s.replace(x,y)
            await route.fulfill(response=r,body=s)
        await pg.route('**/scripts/scene.js',sc); await pg.route('**/scripts/city.js',ct)
        await pg.goto('http://127.0.0.1:8822/city.html?nl'); await pg.wait_for_function('window.ready===true',timeout=180000); w=time.time()
        if 'info' in sys.argv: print(await pg.evaluate("(()=>{const f=(p)=>{const q=window.__pose(p);return [q.pos.toArray(),q.tgt.toArray(),q.d]};return JSON.stringify([f(.845),f(.7),f(.6),f(.54)])})()")); await b.close(); return
        await pg.evaluate("window.__wantD=1"); import collections
        for T in frames:
            c=KF[T][2] if len(KF[T])>2 else None; await pg.evaluate(f"(()=>{{window.__cam={json.dumps(c)};window.__fov={c.get('fov',32) if c else 32};window.go({P(T)},{TT(T)})}})()")
            r=await pg.evaluate("(()=>{const d=window.__D;let s='';const b=d.b;for(let i=0;i<b.length;i+=32768)s+=String.fromCharCode.apply(null,b.subarray(i,i+32768));return {b:btoa(s),near:d.near,far:d.far,m:d.m,proj:d.proj,hid:d.hid}})()")
            a=np.frombuffer(base64.b64decode(r.pop('b')),np.uint8).reshape(VH,VW,4)[::-1].astype(np.float64)/255
            z=255/256*(a[...,0]/16777216+a[...,1]/65536+a[...,2]/256+a[...,3])
            n,f=r['near'],r['far']; v=(n*f)/((f-n)*z-f); np.save(f'{out}/{T}.npy',(-v).astype(np.float32)); json.dump({k:r[k] for k in ('near','far','m','proj')},open(f'{out}/{T}.json','w')); print(T,n,f,'깊이 5/50/95%',np.percentile(-v,[1,50,95]).round(1),collections.Counter(r['hid']).most_common(4),flush=True)
            d=await pg.evaluate(f"(()=>{{window.go({P(T)},{TT(T)});return document.getElementById('c').toDataURL('image/jpeg',.95)}})()"); open(f'{out}/{T}.jpg','wb').write(base64.b64decode(d.split(',')[1]))
        print('done',len(frames),round((time.time()-w)/len(frames),2),'s/frame',flush=True); await b.close()
asyncio.run(main(range(R0,R1),OUT))
