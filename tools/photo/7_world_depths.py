import sys; sys.path.insert(0,'/tmp/vid'); import geo; from geo import *
geo.REP += [("const tm = inst(canopyGeo","const tm = (window.__T = []) && inst(canopyGeo"),("tm.castShadow = true; tm.receiveShadow = true;","tm.castShadow = true; tm.receiveShadow = true; window.__T.push(tm);"),
 ("inst(cyl(0.12, 0.22, 1, 7, 0, 0.5, 0), barkM, trees, (o, t) => { o.position.set(t[0], 0.15, t[1]); o.scale.set(t[2], 3.4 * t[2], t[2]); }).castShadow = true;","window.__T.push(inst(cyl(0.12, 0.22, 1, 7, 0, 0.5, 0), barkM, trees, (o, t) => { o.position.set(t[0], 0.15, t[1]); o.scale.set(t[2], 3.4 * t[2], t[2]); })); window.__trees = trees;"),
 ("const m = inst(canopyGeo, leafM, sh,","const m = window.__sh = inst(canopyGeo, leafM, sh,"),
 ("inst(lampGeo, metal, lamps,","window.__lampI = scene.children.length; inst(lampGeo, metal, lamps,"),
 ("  // ---------------------------------------------------------------- vehicles\n","  window.__poles = scene.children.slice(window.__lampI);\n  // ---------------------------------------------------------------- vehicles\n")]
c=City(960,540); print('ready',flush=True)
F={o['n']:np.array(o['m']).reshape(4,4).T for o in json.load(open('/tmp/vid/p3/frames.json'))}
C={}; C.update({n:(kcam(int(n[1])-1) if n[0]=='p' else F[n]) for n in sys.argv[1:]}); 
json.dump(c.p.evaluate("window.__trees.map(t=>[t[0],t[1],t[2]])"),open('trees.json','w'))
for n,m in C.items():
    c.p.evaluate("()=>{window.__T.concat([window.__sh],window.__poles).forEach(o=>o.visible=false)}"); a=c.depth(m,.8,50,32,1); c.p.evaluate("()=>{window.__poles.forEach(o=>o.visible=true)}"); b=c.depth(m,.8,50,32,1); c.p.evaluate("()=>{window.__T.concat([window.__sh]).forEach(o=>o.visible=true)}"); e=c.depth(m,.8,50,32,1); np.savez_compressed(f'd_{n}.npz',a=a,b=b,c=e,m=m); print(n,flush=True)
c.close(); print('FIN')
