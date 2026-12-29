// 지상 장면: 실제 축척(m)의 도시 블록, 위성 지상국, Cell-Free AP, 차량, 드론, XR 사용자·로봇.
// scene.js 가 buildCity(THREE, helpers) 로 만들고, 스크롤 진행도 p 로 카메라와 효과를 갱신합니다.
export function buildCity(T, H) {
  const { renderer, pm, mkLabel, beamMat, mkBeam, placeBeam, glowTex, onChange, peopleUrl } = H;
  const PH = !!H.photo, X = {}; // 사진을 입히는 도시(world.js)용: 사진과 같은 색·배치를 쓰고, 필요한 부품을 X 로 내보냅니다.
  const V3 = (x, y, z) => new T.Vector3(x, y, z);
  const d2r = Math.PI / 180;
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  let seed = 20251; const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const rr = (a, b) => a + (b - a) * rnd();
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const lin = (hex) => new T.Color(hex).convertSRGBToLinear();
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const scene = new T.Scene();

  // ---------------------------------------------------------------- sky, light, env
  const HOR = lin(0xd3dfec), ZEN = lin(0x76a4dc);
  scene.fog = new T.FogExp2(HOR.clone(), 0.00062);
  const SUN = V3(-0.46, 0.7, 0.55).normalize();
  const skyVS = 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
  const skyFS = (env) => `uniform vec3 hor; uniform vec3 zen; uniform vec3 sun; uniform vec3 gnd; varying vec3 vD;
    void main(){ vec3 d = normalize(vD); float h = d.y;
      vec3 c = mix(hor, zen, pow(smoothstep(-0.01, 0.75, h), 0.75));
      c = mix(c, gnd, smoothstep(0.0, -0.12, h));
      float s = max(dot(d, sun), 0.0);
      c += vec3(1.0, 0.9, 0.74) * (pow(s, ${env ? '220.0' : '1400.0'}) * ${env ? '30.0' : '5.0'} + pow(s, 9.0) * 0.14);
      gl_FragColor = vec4(c, 1.0);
      ${env ? '' : '#include <tonemapping_fragment>\n#include <encodings_fragment>'}
    }`;
  const skyU = () => ({ hor: { value: HOR }, zen: { value: ZEN }, sun: { value: SUN }, gnd: { value: lin(0x9a9d9c) } });
  const sky = new T.Mesh(new T.SphereGeometry(4000, 48, 24), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: skyU(), vertexShader: skyVS, fragmentShader: skyFS(false) }));
  sky.renderOrder = -10; sky.frustumCulled = false; scene.add(sky);

  const cenv = (() => {
    const es = new T.Scene();
    es.add(new T.Mesh(new T.SphereGeometry(200, 48, 24), new T.ShaderMaterial({ side: T.BackSide, uniforms: skyU(), vertexShader: skyVS, fragmentShader: skyFS(true) })));
    const eb = new T.BoxGeometry(1, 1, 1);
    for (let i = 0; i < 90; i++) {
      const a = (i / 90) * Math.PI * 2 + rnd() * 0.04, r = 60 + rnd() * 40, h = 3 + Math.pow(rnd(), 2.2) * 30, w = 3 + rnd() * 8, v = 0.12 + rnd() * 0.32;
      const m = new T.Mesh(eb, new T.MeshBasicMaterial({ color: new T.Color(v * 0.92, v * 0.97, v * 1.08) }));
      m.position.set(Math.cos(a) * r, h / 2 - 2, Math.sin(a) * r); m.scale.set(w, h, w); m.lookAt(0, h / 2 - 2, 0); es.add(m);
    }
    return pm.fromScene(es, 0.0, 0.1, 1000).texture;
  })();

  scene.add(new T.HemisphereLight(lin(0xdde8f4), lin(0x7d7f78), 0.75));
  const sunL = new T.DirectionalLight(lin(0xffeed6), 2.35);
  sunL.castShadow = true; sunL.shadow.mapSize.set(H.lowShadow ? 1024 : 2048, H.lowShadow ? 1024 : 2048); sunL.shadow.bias = -0.0004; sunL.shadow.normalBias = 0.08;
  scene.add(sunL); scene.add(sunL.target);
  let shTg = new T.Vector3(1e9, 0, 0), shExt = 0, shDirty = true;
  const setShadow = (tg, ext) => {
    if (!shDirty && tg.distanceToSquared(shTg) < 1e-4 && Math.abs(ext - shExt) < 1e-3) return;
    shTg.copy(tg); shExt = ext; shDirty = false; renderer.shadowMap.needsUpdate = true;
    sunL.target.position.copy(tg); sunL.position.copy(tg).addScaledVector(SUN, 700);
    const c = sunL.shadow.camera; c.left = -ext; c.right = ext; c.top = ext; c.bottom = -ext; c.near = 150; c.far = 1500; c.updateProjectionMatrix();
  };

  // ---------------------------------------------------------------- material helpers
  const NOISE = `
    float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
    float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * vn(p); p *= 2.03; a *= 0.5; } return s; }
    float aaP(float a, float b, float x, float w){ w = max(w, 1e-4); float v = clamp((min(b, x + w) - max(a, x - w)) / (2.0 * w), 0.0, 1.0); return mix(v, b - a, smoothstep(0.25, 0.55, w)); }`;
  let mk = 0;
  // MeshStandardMaterial + world-position code injected after color_fragment
  const wmat = (params, code) => {
    const m = new T.MeshStandardMaterial(Object.assign({ envMap: cenv, envMapIntensity: 0.7 }, params)); const key = 'w' + (mk++);
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvec4 wq = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\nwq = instanceMatrix * wq;\n#endif\nvWP = (modelMatrix * wq).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;\n' + NOISE)
        .replace('#include <color_fragment>', '#include <color_fragment>\n' + code);
    };
    m.customProgramCacheKey = () => key; return m;
  };
  const canvasTex = (w, h, fn, srgb) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.anisotropy = aniso; if (srgb) t.encoding = T.sRGBEncoding; return t; };
  const softTex = canvasTex(128, 128, (g, w, h) => {
    const im = g.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const dx = Math.abs(x + 0.5 - w / 2) / (w / 2), dy = Math.abs(y + 0.5 - h / 2) / (h / 2);
      const q = Math.max(dx, dy), e = Math.hypot(Math.max(dx - 0.62, 0), Math.max(dy - 0.62, 0)) / 0.38;
      const a = Math.pow(clamp(1 - e, 0, 1), 1.8) * (q < 0.62 ? 1 : 1);
      const i = (y * w + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = 255; im.data[i + 3] = Math.round(a * 255);
    }
    g.putImageData(im, 0, 0);
  });
  // geometry merge (non-indexed, position/normal/uv/color)
  const merge = (list) => {
    const gs = list.map((g) => (g.index ? g.toNonIndexed() : g));
    let n = 0; gs.forEach((g) => { n += g.attributes.position.count; });
    const P = new Float32Array(n * 3), N = new Float32Array(n * 3), UV = new Float32Array(n * 2), C = new Float32Array(n * 3);
    let o = 0;
    gs.forEach((g) => {
      const c = g.attributes.position.count; P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3);
      if (g.attributes.uv) UV.set(g.attributes.uv.array, o * 2);
      const col = g.userData.color || [1, 1, 1];
      if (g.attributes.color) C.set(g.attributes.color.array, o * 3); else for (let i = 0; i < c; i++) C.set(col, (o + i) * 3);
      o += c;
    });
    const r = new T.BufferGeometry(); r.setAttribute('position', new T.BufferAttribute(P, 3)); r.setAttribute('normal', new T.BufferAttribute(N, 3));
    r.setAttribute('uv', new T.BufferAttribute(UV, 2)); r.setAttribute('color', new T.BufferAttribute(C, 3)); return r;
  };
  const tint = (g, hex) => { const c = lin(hex); g.userData.color = [c.r, c.g, c.b]; return g; };
  const box = (w, h, d, x, y, z) => new T.BoxGeometry(w, h, d).translate(x || 0, y || 0, z || 0);
  const cyl = (r1, r2, h, s, x, y, z) => new T.CylinderGeometry(r1, r2, h, s || 12).translate(x || 0, y || 0, z || 0);
  const inst = (geo, mat, list, setup) => {
    const m = new T.InstancedMesh(geo, mat, Math.max(1, list.length)); m.count = list.length; const o = new T.Object3D();
    list.forEach((it, i) => { o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); setup(o, it, i); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
    m.frustumCulled = false; scene.add(m); return m;
  };

  // ---------------------------------------------------------------- layout (metres; north = -z)
  const ZC = []; for (let z = -410; z <= 330; z += 80) ZC.push(z);
  const rows = []; for (let i = 0; i < ZC.length - 1; i++) rows.push([ZC[i] + 11, ZC[i + 1] - 11]);
  const COLS = [[19, 94], [106, 194], [206, 294]];
  const XS = [100, 200];
  const GS = { x0: -294, x1: -106, z0: 161, z1: 299, c: V3(-200, 0, 230) };
  const PARK = { x0: 106, x1: 194, z0: -159, z1: -101 };
  const PLAZA = { x0: 19, x1: 45, z0: 9, z1: 51 };
  const inGS = (x, z) => x > GS.x0 - 12 && x < GS.x1 + 12 && z > GS.z0 - 12 && z < GS.z1 + 12;

  // ground
  const ground = new T.Mesh(new T.PlaneGeometry(12000, 12000), wmat({ color: lin(0x9fa398), roughness: 1, envMapIntensity: 0.3 },
    'diffuseColor.rgb *= 0.85 + 0.25 * fbm(vWP.xz * 0.004) + 0.08 * vn(vWP.xz * 0.08);'));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.06; ground.receiveShadow = true; scene.add(ground);

  { // distant mountains (haze hides detail)
    const RS = 36, AS = 200, pos = [], col = [], idx = [];
    const ph = [rnd() * 6, rnd() * 6, rnd() * 6, rnd() * 6, rnd() * 6];
    for (let i = 0; i <= RS; i++) {
      const r = 1800 + Math.pow(i / RS, 1.25) * 4200, m = ss(1800, 2900, r) * (1 - 0.35 * ss(4200, 6000, r));
      for (let j = 0; j <= AS; j++) {
        const a = (j / AS) * Math.PI * 2, north = 0.65 + 0.55 * Math.max(0, -Math.sin(a));
        const n = 0.5 + 0.22 * Math.sin(a * 3 + ph[0] + r * 0.0007) + 0.16 * Math.sin(a * 7 + ph[1] - r * 0.0011) + 0.1 * Math.sin(a * 17 + ph[2] + r * 0.002) + 0.06 * Math.sin(a * 41 + ph[3] + r * 0.004);
        const h = m * north * Math.pow(Math.max(n, 0), 1.6) * 520;
        pos.push(Math.cos(a) * r, h, Math.sin(a) * r); const g = 0.75 + 0.25 * (h / 520); col.push(0.27 * g, 0.33 * g, 0.24 * g);
      }
    }
    for (let i = 0; i < RS; i++) for (let j = 0; j < AS; j++) { const a = i * (AS + 1) + j, b = a + AS + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    const mt = new T.Mesh(g, new T.MeshStandardMaterial({ vertexColors: true, roughness: 1 })); mt.position.y = -0.5; if (!PH) scene.add(mt);
  }
  const asphalt = wmat({ color: lin(0x5c6067), roughness: 0.93, envMapIntensity: 0.4 },
    'float an = fbm(vWP.xz * 0.25); float ag = mix(h21(floor(vWP.xz * 22.0)), 0.5, smoothstep(0.02, 0.06, fwidth(vWP.x))); diffuseColor.rgb *= 0.84 + 0.2 * an + 0.1 * (ag - 0.5); diffuseColor.rgb *= mix(1.0, 0.86, smoothstep(0.55, 0.8, fbm(vWP.xz * 0.03 + 7.0)));');
  const paver = wmat({ color: lin(0xbab5ab), roughness: 0.9, envMapIntensity: 0.4 },
    'vec2 pq = vWP.xz / vec2(0.6, 0.3); pq.x += step(1.0, mod(floor(pq.y), 2.0)) * 0.5; vec2 pf = fract(pq); vec2 pw = fwidth(pq) * 0.75; float pj = (1.0 - aaP(0.05, 1.0, pf.x, pw.x) * aaP(0.08, 1.0, pf.y, pw.y)) * (1.0 - smoothstep(0.3, 0.6, max(pw.x, pw.y))); float pr = mix(h21(floor(pq)), 0.5, smoothstep(0.2, 0.5, max(pw.x, pw.y)));'
    + 'diffuseColor.rgb *= (0.9 + 0.13 * pr) * (1.0 - 0.28 * pj) * (0.9 + 0.14 * fbm(vWP.xz * 0.15));');
  const granite = wmat({ color: lin(0xc3beb5), roughness: 0.55, envMapIntensity: 0.8 },
    'vec2 gq = vWP.xz / 1.2; vec2 gf = fract(gq); vec2 gw = fwidth(gq) * 0.75; float gj = (1.0 - aaP(0.012, 1.0, gf.x, gw.x) * aaP(0.012, 1.0, gf.y, gw.y)) * (1.0 - smoothstep(0.2, 0.5, max(gw.x, gw.y))); float gr = h21(floor(gq));'
    + 'diffuseColor.rgb *= (0.9 + 0.12 * gr) * (1.0 - 0.3 * gj) * (0.94 + 0.1 * vn(vWP.xz * 3.0));');
  const lotM = wmat({ color: lin(0xa9a8a2), roughness: 0.92, envMapIntensity: 0.4 },
    'vec2 lq = vWP.xz / 3.0; vec2 lf = fract(lq); vec2 lw = fwidth(lq) * 0.75; float lj = (1.0 - aaP(0.01, 1.0, lf.x, lw.x) * aaP(0.01, 1.0, lf.y, lw.y)) * (1.0 - smoothstep(0.15, 0.4, max(lw.x, lw.y))); diffuseColor.rgb *= (0.9 + 0.12 * fbm(vWP.xz * 0.12)) * (1.0 - 0.18 * lj);');
  const grass = wmat({ color: lin(0x88a36d), roughness: 1, envMapIntensity: 0.3 },
    'diffuseColor.rgb *= 0.78 + 0.32 * fbm(vWP.xz * 0.18) + 0.1 * vn(vWP.xz * 2.0);');
  const curbM = new T.MeshStandardMaterial({ color: lin(0xd8d6d0), roughness: 0.8 });

  const planes = { asphalt: [], paver: [], lot: [], grass: [], granite: [] };
  const rect = (k, x0, z0, x1, z1, y) => planes[k].push([x0, z0, x1, z1, y || 0]);
  const curbs = []; // raised sidewalk slabs [x0,z0,x1,z1]
  const XMAX = 300, ZMIN = -420, ZMAX = 340;
  // boulevard + median
  rect('asphalt', -12, ZMIN - 40, 12, ZMAX + 40, 0.02);
  curbs.push([-1.8, ZMIN - 40, 1.8, ZMAX + 40, 'median']);
  // cross streets (roadway |z-zc|<=7, sidewalks to 11)
  ZC.forEach((zc) => {
    [[-XMAX - 10, -12], [12, XMAX + 10]].forEach(([a, b]) => {
      const gsCut = zc === 230 && a < 0;
      if (gsCut) { rect('asphalt', -106, zc - 7, -12, zc + 7, 0.021); curbs.push([-106, zc - 11, -19, zc - 7]); curbs.push([-106, zc + 7, -19, zc + 11]); return; }
      rect('asphalt', a, zc - 7, b, zc + 7, 0.021);
      for (let i = 0; i < 3; i++) {
        const xa = Math.sign(a + b) * COLS[i][0], xb = Math.sign(a + b) * COLS[i][1];
        curbs.push([Math.min(xa, xb), zc - 11, Math.max(xa, xb), zc - 7]); curbs.push([Math.min(xa, xb), zc + 7, Math.max(xa, xb), zc + 11]);
      }
    });
  });
  // parallel streets x = ±100, ±200
  XS.forEach((xc) => [1, -1].forEach((s) => {
    const x = xc * s;
    if (s < 0) { rect('asphalt', x - 6, ZMIN - 40, x + 6, GS.z0 - 11, 0.022); if (xc === 100) rect('asphalt', x - 6, GS.z0 - 11, x + 6, ZMAX + 40, 0.022); }
    else rect('asphalt', x - 6, ZMIN - 40, x + 6, ZMAX + 40, 0.022);
    rows.forEach(([z0, z1]) => { if (s < 0 && inGS(x, (z0 + z1) / 2) && xc === 200) return; curbs.push([x - 10, z0, x - 6, z1]); curbs.push([x + 6, z0, x + 10, z1]); });
  }));
  // boulevard sidewalks
  rows.forEach(([z0, z1]) => { curbs.push([-19, z0 - 4, -12, z1 + 4]); curbs.push([12, z0 - 4, 19, z1 + 4]); });

  // ---------------------------------------------------------------- buildings
  const parts = { box: [], cyl: [], oct: [] };
  const foot = [];
  const add = (type, x, y0, z, sx, h, sz, kind, col, ry) => { parts[type].push({ x, y: y0 + h / 2, z, sx, sy: h, sz, ry: ry || 0, kind, col, seed: Math.floor(rnd() * 997) }); if (y0 < 0.5) foot.push([x, z, sx, sz, ry || 0]); };
  const GLASS = (PH ? [0xa9b7c0, 0xc3c8c9, 0x9db0bc, 0xcfd2d1, 0xb4bfc5, 0xb9c2c4, 0xd3d5d3, 0xa3b3bd] : [0x8fa6b8, 0x7e98ab, 0x9db2bb, 0x73889a, 0xa3b0bc, 0x8c9e9e, 0xa9b6c4, 0x6d8496]).map(lin);
  const STONE = [0xe4dfd6, 0xd8d3ca, 0xcfd2d4, 0xece8e1, 0xcdc6ba, 0xc2c7cb, 0xb9b3a8].map(lin);
  const BRICK = (PH ? [0xcfd1cf, 0xc5c9ca, 0xd6d6d2, 0xbfc5c7] : [0xa8705c, 0x996a58, 0xa98774, 0x8f6656]).map(lin);
  const APT = [0xf1efea, 0xeae8e2, 0xf3f0e9, 0xe6e6e2].map(lin);
  const MECH = [0xb9bdc1, 0xc6c9cb, 0xa9aeb3].map(lin);
  const roofBits = (x, z, w, d, top, n) => {
    for (let i = 0; i < n; i++) {
      const bw = rr(2.4, Math.max(2.6, Math.min(10, w * 0.38))), bd = rr(2.4, Math.max(2.6, Math.min(10, d * 0.38)));
      add('box', x + rr(-1, 1) * Math.max(0, w / 2 - bw / 2 - 1.4), top, z + rr(-1, 1) * Math.max(0, d / 2 - bd / 2 - 1.4), bw, rr(1.8, 4.6), bd, 5, pick(MECH));
    }
  };
  const tower = (x, z, w, d, H) => {
    const pod = rr(9, 15); add('box', x, 0, z, w, pod, d, 4, pick(STONE));
    const tw = w * rr(0.64, 0.82), td = d * rr(0.64, 0.82), ox = rr(-1, 1) * (w - tw) * 0.35, oz = rr(-1, 1) * (d - td) * 0.35, gc = pick(GLASS);
    const r = rnd();
    if (r < 0.2) { const s = Math.min(tw, td); add(rnd() < 0.5 ? 'cyl' : 'oct', x + ox, pod, z + oz, s, H - pod, s, 0, gc); add('cyl', x + ox, H, z + oz, s * 0.55, 4, s * 0.55, 5, pick(MECH)); }
    else if (r < 0.62) {
      const h1 = (H - pod) * rr(0.55, 0.72), t2 = rr(0.72, 0.86); add('box', x + ox, pod, z + oz, tw, h1, td, 0, gc);
      add('box', x + ox, pod + h1, z + oz, tw * t2, H - pod - h1, td * t2, 0, gc); roofBits(x + ox, z + oz, tw * t2, td * t2, H, 2);
    } else { add('box', x + ox, pod, z + oz, tw, H - pod, td, rnd() < 0.75 ? 0 : 1, rnd() < 0.75 ? gc : pick(STONE)); roofBits(x + ox, z + oz, tw, td, H, 3); }
    if (H > 125) add('cyl', x + ox, H + 3, z + oz, 0.9, 18, 0.9, 5, lin(0xd4d7da));
  };
  const office = (x, z, w, d, H) => { add('box', x, 0, z, w, H, d, 1, pick(STONE)); roofBits(x, z, w, d, H, 2 + Math.floor(rnd() * 2)); };
  const midrise = (x, z, w, d, H) => { add('box', x, 0, z, w, H, d, 2, rnd() < 0.3 ? pick(BRICK) : pick(STONE)); roofBits(x, z, w, d, H, 1 + Math.floor(rnd() * 3)); };
  const retail = (x, z, w, d) => { const h = rr(5, 11); add('box', x, 0, z, w, h, d, 4, pick(STONE)); roofBits(x, z, w, d, h, 1); };
  const aptSlabs = (x0, z0, x1, z1) => {
    const L = Math.min(x1 - x0 - 8, rr(44, 58)), D = 13; let z = z0 + rr(4, 8);
    while (z + D < z1 - 3) { const h = 2.9 * Math.round(rr(14, 26)); const cx = (x0 + x1) / 2 + rr(-3, 3); add('box', cx, 0, z + D / 2, L, h, D, 3, pick(APT)); add('box', cx + rr(-1, 1) * L * 0.3, h, z + D / 2, rr(5, 8), 3, rr(4, 6), 5, pick(MECH)); z += D + rr(22, 28); }
  };
  const blockGround = [];
  for (const side of [1, -1]) for (let ci = 0; ci < 3; ci++) for (const [z0, z1] of rows) {
    const xa = COLS[ci][0] * side, xb = COLS[ci][1] * side, x0 = Math.min(xa, xb), x1 = Math.max(xa, xb);
    if (side < 0 && ci > 0 && z0 >= GS.z0 - 1) continue;
    if (side > 0 && ci === 1 && z0 === PARK.z0) continue;
    rect('lot', x0, z0, x1, z1, 0.012); blockGround.push([x0, z0, x1, z1]);
    const near = (x) => Math.abs(x);
    const fall = clamp(1 - (Math.abs(z0 + z1) / 2 + 60) / 520, 0.35, 1);
    if (ci === 0) {
      const fw = 40, gap = 4, zm = (z0 + z1) / 2;
      const fx0 = side > 0 ? x0 + 3 : x1 - 3 - fw;
      const rx0 = side > 0 ? x0 + fw + gap + 3 : x0 + 3, rx1 = side > 0 ? x1 - 3 : x1 - fw - gap - 3;
      if (side > 0 && z0 === PLAZA.z0 - 8) { // XR plaza block: one tower set behind the plaza
        tower(68, 30, 38, 40, 128);
        continue;
      }
      const H1 = rr(55, 150) * fall + (rnd() < 0.12 ? 60 : 0), H2 = rr(45, 130) * fall;
      if (rnd() < 0.5) { tower(fx0 + fw / 2, (z0 + zm) / 2 - 1, fw - 2, zm - z0 - 6, H1); (rnd() < 0.6 ? tower : office)(fx0 + fw / 2, (zm + z1) / 2 + 1, fw - 2, z1 - zm - 6, H2); }
      else { tower(fx0 + fw / 2, zm, fw - 2, z1 - z0 - 8, Math.max(H1, H2) + 15); }
      const rw = rx1 - rx0; midrise((rx0 + rx1) / 2, (z0 + zm) / 2, rw - 2, zm - z0 - 6, rr(14, 42)); (rnd() < 0.5 ? office : midrise)((rx0 + rx1) / 2, (zm + z1) / 2, rw - 2, z1 - zm - 6, rr(16, 50));
      void near;
    } else if (ci === 1) {
      const xm = (x0 + x1) / 2, zm = (z0 + z1) / 2;
      for (const [a, b] of [[x0, xm], [xm, x1]]) for (const [c, d] of [[z0, zm], [zm, z1]]) {
        const w = b - a - 7, dd = d - c - 7, cx = (a + b) / 2, cz = (c + d) / 2, r = rnd();
        if (r < 0.15) retail(cx, cz, w, dd); else if (r < 0.55) midrise(cx, cz, w, dd, rr(12, 45) * fall + 6); else office(cx, cz, w, dd, rr(20, 70) * fall + 8);
      }
    } else {
      if (rnd() < 0.72) aptSlabs(x0, z0, x1, z1);
      else { const zm = (z0 + z1) / 2; midrise((x0 + x1) / 2, (z0 + zm) / 2, x1 - x0 - 8, zm - z0 - 6, rr(10, 35)); midrise((x0 + x1) / 2, (zm + z1) / 2, x1 - x0 - 8, z1 - zm - 6, rr(10, 35)); }
    }
  }
  rect('grass', PARK.x0, PARK.z0, PARK.x1, PARK.z1, 0.013);
  const G0 = GS.c;
  add('box', G0.x + 6, 0, G0.z - 52, 46, 9, 14, 2, lin(0xe8e6e1));
  roofBits(G0.x + 6, G0.z - 52, 46, 14, 9, 3);
  rect('lot', G0.x - 4, G0.z - 62, G0.x + 4, G0.z + 40, 0.014); rect('lot', G0.x - 58, G0.z + 8, G0.x + 58, G0.z + 14, 0.014); rect('lot', G0.x - 20, G0.z - 62, G0.x + 32, G0.z - 42, 0.0145);
  rect('grass', GS.x0, GS.z0, GS.x1, GS.z1, 0.012);
  rect('granite', PLAZA.x0, PLAZA.z0, PLAZA.x1, PLAZA.z1, 0.155);
  // suburbs beyond the core (low detail, hidden by haze)
  for (let x = -1500; x <= 1500; x += 62) for (let z = -1700; z <= 1500; z += 62) {
    if (Math.abs(x) < 330 && z > ZMIN - 30 && z < ZMAX + 30) continue;
    if (rnd() < 0.33) continue;
    const w = rr(16, 40), d = rr(14, 34), apt = rnd() < 0.55;
    if (apt) add('box', x + rr(-8, 8), 0, z + rr(-8, 8), rr(40, 55), 2.9 * Math.round(rr(12, 25)), 13, 3, pick(APT), rnd() < 0.5 ? 0 : Math.PI / 2);
    else add('box', x + rr(-8, 8), 0, z + rr(-8, 8), w, rr(8, 45), d, rnd() < 0.5 ? 2 : 1, pick(STONE));
  }

  const facadeMat = (type) => {
    const m = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0, envMap: cenv, envMapIntensity: 1.0 });
    const cylr = type !== 'box';
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aKind; attribute vec3 aCol; attribute float aSeed;\nvarying float vKind; varying vec3 vCol; varying float vSeed; varying vec4 vF; varying vec3 vLp; varying vec3 vSc;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vec3 isc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
          vec3 lp = position * isc;
          float fu = abs(normal.x) > 0.5 ? lp.z * sign(normal.x) : -lp.x * sign(normal.z);
          float fw = abs(normal.x) > 0.5 ? isc.z : isc.x;
          vec4 wq = modelMatrix * instanceMatrix * vec4(position, 1.0);
          vF = vec4(fu + fw * 0.5, wq.y, normal.y, fw); vKind = aKind; vCol = aCol; vSeed = aSeed; vLp = lp; vSc = isc;`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vKind; varying vec3 vCol; varying float vSeed; varying vec4 vF; varying vec3 vLp; varying vec3 vSc;\n' + NOISE)
        .replace('#include <color_fragment>', `#include <color_fragment>
          ${cylr ? 'float u = (atan(vLp.z, vLp.x) + 3.14159) * vSc.x * 0.5; float fwid = 3.14159 * vSc.x;' : 'float u = vF.x; float fwid = vF.w;'}
          float y = vF.y; float isTop = step(0.5, vF.z); float isSide = 1.0 - step(0.5, abs(vF.z));
          float kind = floor(vKind + 0.5); float sd = floor(vSeed + 0.5) / 997.0;
          vec3 col = vCol; float rough = 0.85; float metal = 0.0; vec3 emi = vec3(0.0); vec2 jit = vec2(0.0);
          float wn = vn(vec2(u * 0.09, y * 0.05) + sd * 17.0);
          float du = max(fwidth(u), 1e-4), dy = max(fwidth(y), 1e-4);
          if (isSide > 0.5) {
            float fh = kind == 3.0 ? 2.9 : 4.0;
            float fl = floor(y / fh), fy = fract(y / fh), wy = dy / fh * 0.75;
            if (kind == 0.0) {
              float cw = 1.5; float ci = floor(u / cw), fx = fract(u / cw), wx = du / cw * 0.75;
              float far = smoothstep(0.12, 0.4, max(wx, wy));
              float r = mix(h21(vec2(fl * 1.7 + sd * 91.0, ci * 0.37 + sd * 13.0)), 0.5, far);
              float g = aaP(0.035, 0.965, fx, wx) * aaP(0.045, 1.0, fy, wy);
              float spand = 1.0 - aaP(0.24, 1.0, fy, wy);
              col = mix(vec3(0.36, 0.38, 0.41), vCol * (0.86 + 0.28 * r), g);
              col = mix(col, vCol * 0.5, spand * g * 0.75);
              rough = mix(0.45, 0.05 + 0.12 * r, g); metal = mix(0.7, 0.9, g);
              emi = vec3(1.0, 0.86, 0.64) * step(0.97, r) * 0.05 * g * (1.0 - spand) * (1.0 - far);
              jit = (vec2(h21(vec2(fl, ci + 7.0)), h21(vec2(ci, fl + 3.0))) - 0.5) * 0.06 * g * (1.0 - far);
            } else if (kind == 1.0) {
              float cw = 1.6; float fx = fract(u / cw), ci = floor(u / cw), wx = du / cw * 0.75;
              float far = smoothstep(0.12, 0.4, max(wx, wy));
              float r = mix(h21(vec2(fl + sd * 50.0, ci)), 0.5, far);
              float win = aaP(0.42, 1.0, fy, wy); float mull = 1.0 - aaP(0.05, 1.0, fx, wx);
              float g = win * (1.0 - mull);
              vec3 wall = vCol * (0.9 + 0.14 * wn);
              col = mix(wall, vec3(0.13, 0.16, 0.19) * (0.8 + 0.5 * r), win);
              col = mix(col, vec3(0.32, 0.34, 0.36), win * mull);
              col = mix(col, wall * 0.72, (1.0 - win) * aaP(0.36, 0.42, fy, wy));
              rough = mix(0.82, 0.07, g); metal = mix(0.0, 0.75, g);
              emi = vec3(1.0, 0.9, 0.75) * step(0.92, r) * 0.05 * g * (1.0 - far);
              jit = (vec2(h21(vec2(fl, ci)), h21(vec2(ci, fl))) - 0.5) * 0.04 * g * (1.0 - far);
            } else if (kind == 2.0) {
              float cw = 3.0; float fx = fract(u / cw), ci = floor(u / cw), wx = du / cw * 0.75;
              float far = smoothstep(0.12, 0.4, max(wx, wy));
              float win = aaP(0.2, 0.8, fx, wx) * aaP(0.28, 0.86, fy, wy);
              float inner = aaP(0.24, 0.76, fx, wx) * aaP(0.32, 0.83, fy, wy);
              float r = mix(h21(vec2(fl * 3.1 + sd * 40.0, ci)), 0.5, far);
              vec3 wall = vCol * (0.88 + 0.18 * wn);
              col = mix(wall, wall * 0.5, win); col = mix(col, vec3(0.12, 0.14, 0.17) * (0.7 + 0.6 * r), inner);
              rough = mix(0.9, 0.1, inner); metal = mix(0.0, 0.55, inner);
              emi = vec3(1.0, 0.86, 0.66) * step(0.88, r) * 0.06 * inner * (1.0 - far);
            } else if (kind == 3.0) {
              if (fwid > 24.0) {
                float cw = 3.4; float fx = fract(u / cw), ci = floor(u / cw), wx = du / cw * 0.75;
                float far = smoothstep(0.12, 0.4, max(wx, wy));
                float r = mix(h21(vec2(fl * 2.3 + sd * 20.0, ci)), 0.35, far);
                float open = aaP(0.1, 1.0, fy, wy) * aaP(0.06, 1.0, fx, wx);
                float rail = open * (1.0 - aaP(0.42, 1.0, fy, wy));
                float g = open - rail;
                vec3 glass = mix(vec3(0.17, 0.21, 0.25), vec3(0.78, 0.74, 0.64), step(0.7, r) * 0.55 * (1.0 - far));
                col = vCol * (0.95 + 0.06 * wn);
                col = mix(col, vec3(0.6, 0.66, 0.7), rail * 0.5);
                col = mix(col, glass, g);
                rough = mix(0.85, 0.1, g); metal = mix(0.0, 0.5, g);
              } else {
                col = vCol * (0.93 + 0.09 * wn);
                float st = 1.0 - smoothstep(1.6 - du, 1.6 + du, abs(u - fwid * 0.5));
                col = mix(col, vec3(0.5, 0.62, 0.76), st * step(8.0, y) * 0.55);
              }
              col *= mix(0.62, 1.0, smoothstep(3.2, 3.6, y));
            } else if (kind == 4.0) {
              float cw = 2.4; float fx = fract(u / cw), ci = floor(u / cw), wx = du / cw * 0.75;
              float far = smoothstep(0.12, 0.4, max(wx, wy));
              float r = mix(h21(vec2(fl + sd * 9.0, ci)), 0.5, far);
              float win = aaP(0.12, 0.88, fx, wx) * aaP(0.3, 0.82, fy, wy);
              vec3 wall = vCol * (0.88 + 0.16 * wn);
              col = mix(wall, vec3(0.14, 0.16, 0.19) * (0.8 + 0.5 * r), win);
              rough = mix(0.85, 0.08, win); metal = mix(0.0, 0.6, win);
            } else {
              float wx = du / 0.32 * 0.75;
              col = vCol * (0.82 + 0.18 * aaP(0.5, 1.0, fract(u / 0.32), wx)) * (0.92 + 0.1 * wn); rough = 0.55; metal = 0.35;
            }
            if (kind != 3.0 && kind != 5.0 && y < 5.2) {
              float cw = 3.2; float fx = fract(u / cw), ci = floor(u / cw), wx = du / cw * 0.75;
              float far = smoothstep(0.12, 0.4, wx);
              float r = mix(h21(vec2(ci, sd * 77.0)), 0.5, far);
              float pane = aaP(0.04, 0.96, fx, wx) * aaP(0.25, 4.1, y, dy);
              vec3 inside = mix(vec3(0.16, 0.15, 0.14), vec3(0.62, 0.52, 0.38), step(0.45, r));
              col = mix(vec3(0.22, 0.23, 0.25), inside, pane);
              col = mix(col, vCol * 0.8, aaP(4.1, 5.2, y, dy));
              rough = mix(0.5, 0.06, pane); metal = mix(0.4, 0.5, pane);
              emi = vec3(1.0, 0.82, 0.58) * step(0.45, r) * 0.1 * pane;
            }
            col *= mix(0.66, 1.0, smoothstep(0.0, 9.0, y));
          } else if (isTop > 0.5) {
            ${cylr ? 'float e = vSc.x * 0.5 - length(vLp.xz);' : 'float e = min(vSc.x * 0.5 - abs(vLp.x), vSc.z * 0.5 - abs(vLp.z));'}
            col = vec3(0.58, 0.58, 0.56) * (0.8 + 0.32 * fbm(vLp.xz * 0.35 + sd * 9.0));
            if (kind == 5.0) col = vCol * 0.92;
            col = mix(col, vec3(0.78, 0.78, 0.76), 1.0 - smoothstep(0.3, 0.45, e));
            col *= mix(0.72, 1.0, smoothstep(0.4, 2.6, e));
            rough = 0.92;
          } else { col *= 0.5; }
          diffuseColor.rgb = col;`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = rough;')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = metal;')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + vec3(jit, 0.0));')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += emi;');
    };
    m.customProgramCacheKey = () => 'facade-' + type; return m;
  };
  const geoOf = { box: () => new T.BoxGeometry(1, 1, 1), cyl: () => new T.CylinderGeometry(0.5, 0.5, 1, 40, 1), oct: () => new T.CylinderGeometry(0.5, 0.5, 1, 8, 1).rotateY(Math.PI / 8) };
  Object.keys(parts).forEach((type) => {
    const list = parts[type]; if (!list.length) return;
    const geo = geoOf[type](); const n = list.length;
    const aK = new Float32Array(n), aC = new Float32Array(n * 3), aS = new Float32Array(n);
    list.forEach((b, i) => { aK[i] = b.kind; aC[i * 3] = b.col.r; aC[i * 3 + 1] = b.col.g; aC[i * 3 + 2] = b.col.b; aS[i] = b.seed; });
    geo.setAttribute('aKind', new T.InstancedBufferAttribute(aK, 1)); geo.setAttribute('aCol', new T.InstancedBufferAttribute(aC, 3)); geo.setAttribute('aSeed', new T.InstancedBufferAttribute(aS, 1));
    const m = inst(geo, facadeMat(type), list, (o, b) => { o.position.set(b.x, b.y, b.z); o.rotation.y = b.ry; o.scale.set(b.sx, b.sy, b.sz); });
    m.castShadow = true; m.receiveShadow = true;
  });

  // ground planes (instanced per material)
  const planeGeo = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const pmat = { asphalt, paver, lot: lotM, grass, granite };
  // 겹쳐 놓인 바닥 층(땅 < 대지·잔디 < 도로 < 차선)이 멀리서 깜빡이지 않도록 깊이 오프셋을 줍니다.
  const layer = (m, k) => { m.polygonOffset = true; m.polygonOffsetFactor = -k; m.polygonOffsetUnits = -k * 2; };
  layer(lotM, 1); layer(grass, 1); layer(asphalt, 2); layer(granite, 2);
  Object.keys(planes).forEach((k) => { const m = inst(planeGeo, pmat[k], planes[k], (o, r) => { o.position.set((r[0] + r[2]) / 2, r[4], (r[1] + r[3]) / 2); o.scale.set(r[2] - r[0], 1, r[3] - r[1]); }); m.receiveShadow = true; });
  // raised sidewalks + median
  const sidewalks = curbs.filter((c) => c[4] !== 'median');
  { const m = inst(new T.BoxGeometry(1, 1, 1), paver, sidewalks, (o, r) => { o.position.set((r[0] + r[2]) / 2, 0.075, (r[1] + r[3]) / 2); o.scale.set(r[2] - r[0], 0.15, r[3] - r[1]); }); m.receiveShadow = true; }
  { const md = curbs.filter((c) => c[4] === 'median');
    inst(new T.BoxGeometry(1, 1, 1), curbM, md, (o, r) => { o.position.set(0, 0.1, (r[1] + r[3]) / 2); o.scale.set(3.6, 0.2, r[3] - r[1]); }).receiveShadow = true;
    inst(planeGeo, grass, md, (o, r) => { o.position.set(0, 0.205, (r[1] + r[3]) / 2); o.scale.set(3.0, 1, r[3] - r[1]); }).receiveShadow = true; }
  // ambient-occlusion blobs under buildings
  const blobM = new T.MeshBasicMaterial({ color: 0x000000, map: softTex, transparent: true, opacity: 0.34, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, fog: true });
  inst(planeGeo, blobM, foot.filter((f) => Math.abs(f[0]) < 700 && Math.abs(f[1]) < 700), (o, f) => { o.position.set(f[0], 0.17, f[1]); o.rotation.y = f[4]; o.scale.set(f[2] + 9, 1, f[3] + 9); }).renderOrder = 1;

  X.i0 = scene.children.length;
  // road markings
  const marks = [];
  const mark = (x, z, w, l, c) => marks.push([x, z, w, l, c || 0]);
  for (let z = ZMIN - 40; z < ZMAX + 40; z += 10) {
    if (ZC.some((zc) => Math.abs(z - zc) < 12)) continue;
    [-5.25, -8.65, 5.25, 8.65].forEach((x) => mark(x, z, 0.15, 4.5));
  }
  [-2.0, -2.3, 2.0, 2.3].forEach((x) => mark(x, (ZMIN + ZMAX) / 2, 0.14, ZMAX - ZMIN + 80, 1));
  [-11.7, 11.7].forEach((x) => mark(x, (ZMIN + ZMAX) / 2, 0.15, ZMAX - ZMIN + 80));
  ZC.forEach((zc) => {
    [-1, 1].forEach((s) => {
      const zc2 = zc + s * 9.2; for (let x = -11.2; x <= 11.2; x += 1.0) if (Math.abs(x) > 2.2) mark(x, zc2, 0.5, 3.6);
      mark(s > 0 ? 6.9 : -6.9, zc + s * 12, 10.0, 0.4);
    });
    for (let x = 22; x < XMAX; x += 9) { mark(x, zc, 4.5, 0.14, 1); mark(-x, zc, 4.5, 0.14, 1); }
  });
  { const wm = new T.MeshStandardMaterial({ color: lin(0xf2f2ee), roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }), ym = new T.MeshStandardMaterial({ color: lin(0xf0c030), roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
    inst(planeGeo, wm, marks.filter((m) => !m[4]), (o, m) => { o.position.set(m[0], 0.03, m[1]); o.scale.set(m[2], 1, m[3]); }).receiveShadow = true;
    inst(planeGeo, ym, marks.filter((m) => m[4]), (o, m) => { o.position.set(m[0], 0.03, m[1]); o.scale.set(m[2], 1, m[3]); }).receiveShadow = true; }

  X.i1 = scene.children.length;
  // ---------------------------------------------------------------- vegetation
  const canopyGeo = (() => {
    const list = [];
    for (let i = 0; i < 7; i++) {
      const g = new T.IcosahedronGeometry(1, 3); const r = i === 0 ? 0.95 : rr(0.5, 0.72); const a = rnd() * 6.28, h = i === 0 ? 0 : rr(-0.25, 0.55);
      const cx = i === 0 ? 0 : Math.cos(a) * 0.62, cz = i === 0 ? 0 : Math.sin(a) * 0.62, cy = 0.1 + h * 0.6;
      const p = g.attributes.position, nrm = g.attributes.normal, col = new Float32Array(p.count * 3);
      for (let k = 0; k < p.count; k++) {
        const x = p.getX(k), y = p.getY(k), z = p.getZ(k);
        const bump = 1 + 0.16 * Math.sin(x * 7.1 + y * 3.3) * Math.sin(z * 6.3 - y * 5.2) + 0.08 * Math.sin(x * 17 + z * 13);
        p.setXYZ(k, cx + x * r * bump, cy + y * r * 0.85 * bump, cz + z * r * bump); nrm.setXYZ(k, x, y, z);
        const sh = 0.55 + 0.5 * clamp((cy + y * r + 0.9) / 1.8, 0, 1); col.set([sh, sh, sh], k * 3);
      }
      g.setAttribute('color', new T.BufferAttribute(col, 3)); list.push(g);
    }
    return merge(list);
  })();
  const leafM = wmat({ vertexColors: true, roughness: 0.88, envMapIntensity: 0.35 }, 'diffuseColor.rgb *= 0.72 + 0.5 * vn(vWP.xz * 2.2 + vWP.y * 2.7);');
  const barkM = new T.MeshStandardMaterial({ color: lin(0x6f6152), roughness: 0.95 });
  const trees = [];
  // XR 광장 앞 보도(마지막 장면 카메라가 내려오는 길목)는 비워 둡니다.
  const tree = (x, z, s, kind) => { if (inGS(x, z) && kind !== 'gs') return; if (x > 8 && x < 20 && z > 20 && z < 48) return; trees.push([x, z, s || rr(0.85, 1.2), kind]); };
  for (let z = ZMIN; z < ZMAX; z += 9) { if (ZC.some((zc) => Math.abs(z - zc) < 13)) continue; [-14.2, 14.2].forEach((x) => tree(x + rr(-0.2, 0.2), z + rr(-0.5, 0.5))); tree(0, z + 4.5, rr(0.7, 0.85)); }
  ZC.forEach((zc) => { for (let x = 24; x < XMAX; x += 11) [-1, 1].forEach((s) => { tree(s * x, zc - 9.2); tree(s * x, zc + 9.2); }); });
  for (let i = 0; i < 70; i++) tree(rr(PARK.x0 + 4, PARK.x1 - 4), rr(PARK.z0 + 4, PARK.z1 - 4), rr(1.0, 1.6));
  for (let i = 0; i < 60; i++) { const x = rr(GS.x0 + 3, GS.x1 - 3), z = rr(GS.z0 + 3, GS.z1 - 3); if (Math.abs(x - GS.c.x) < 62 && Math.abs(z - GS.c.z) < 48) continue; tree(x, z, rr(1.0, 1.5), 'gs'); }
  [[23, 13], [23, 47], [41, 13], [41, 47], [34, 13]].forEach(([x, z]) => tree(x, z, 1.15));
  const greens = [0x6f8f4e, 0x7c9a55, 0x5f8445, 0x86a35c, 0x6a8c58].map(lin);
  { const tm = inst(canopyGeo, leafM, trees, (o, t) => { const s = t[2]; o.position.set(t[0], 4.2 * s, t[1]); o.scale.set(2.9 * s, 2.7 * s, 2.9 * s); o.rotation.y = t[0] * 1.7 + t[1]; });
    tm.instanceColor = new T.InstancedBufferAttribute(new Float32Array(trees.length * 3), 3);
    trees.forEach((t, i) => { const c = pick(greens); tm.instanceColor.setXYZ(i, c.r, c.g, c.b); });
    tm.castShadow = true; tm.receiveShadow = true;
    inst(cyl(0.12, 0.22, 1, 7, 0, 0.5, 0), barkM, trees, (o, t) => { o.position.set(t[0], 0.15, t[1]); o.scale.set(t[2], 3.4 * t[2], t[2]); }).castShadow = true; X.crown = tm; X.trees = trees; }
  // median shrubs
  { const sh = []; for (let z = ZMIN; z < ZMAX; z += 2.6) if (!ZC.some((zc) => Math.abs(z - zc) < 12)) sh.push([0, z + rr(-0.4, 0.4)]);
    X.shrubs = sh; const m = X.shrubM = inst(canopyGeo, leafM, sh, (o, s) => { o.position.set(s[0], 0.55, s[1]); o.scale.set(1.3, 0.62, 1.3); o.rotation.y = s[1]; });
    m.instanceColor = new T.InstancedBufferAttribute(new Float32Array(sh.length * 3).fill(0.55), 3); m.receiveShadow = true; }

  // ---------------------------------------------------------------- street furniture, APs
  const metal = new T.MeshStandardMaterial({ color: lin(0x50565e), roughness: 0.45, metalness: 0.6, envMap: cenv });
  const whiteP = new T.MeshStandardMaterial({ color: lin(0xf3f4f6), roughness: 0.4, metalness: 0.05, envMap: cenv });
  const lampGeo = merge([cyl(0.09, 0.14, 9, 10, 0, 4.5, 0), box(0.08, 0.08, 2.6, 0, 8.95, 1.25), box(0.32, 0.12, 0.75, 0, 8.86, 2.45)]);
  const lamps = [], aps = [];
  for (let z = ZMIN + 6; z < ZMAX; z += 30) [-1, 1].forEach((s) => {
    const zz = z + (s > 0 ? 15 : 0); if (ZC.some((zc) => Math.abs(zz - zc) < 12)) return;
    lamps.push([s * 12.7, zz, s]); if (zz > -170 && zz < 140) aps.push(V3(s * 12.55, 7.3, zz));
  });
  X.i2 = scene.children.length;
  inst(lampGeo, metal, lamps, (o, l) => { o.position.set(l[0], 0.15, l[1]); o.rotation.y = l[2] > 0 ? -Math.PI / 2 : Math.PI / 2; }).castShadow = true;
  // small-cell radios (Cell-Free APs) on poles
  const apGeo = merge([box(0.34, 0.62, 0.26, 0, 0, 0.18), box(0.08, 0.1, 0.12, 0, 0, 0.02)]);
  const apLed = new T.MeshBasicMaterial({ color: lin(0x64A4DE), toneMapped: false });
  inst(apGeo, whiteP, aps, (o, a) => { o.position.copy(a); o.rotation.y = a.x > 0 ? -Math.PI / 2 : Math.PI / 2; }).castShadow = true;
  inst(box(0.36, 0.05, 0.02), apLed, aps, (o, a) => { o.position.set(a.x - Math.sign(a.x) * 0.32, a.y + 0.2, a.z); o.rotation.y = Math.PI / 2; });
  // traffic signals
  const sigGeo = merge([cyl(0.12, 0.15, 6.2, 10, 0, 3.1, 0), box(0.12, 0.12, 9, 0, 6.0, 4.5), tint(box(0.3, 0.32, 1.25, 0, 5.75, 7.6), 0x2a2d31), tint(box(0.3, 0.32, 1.25, 0, 5.75, 3.6), 0x2a2d31)]);
  const sigs = []; ZC.forEach((zc) => { sigs.push([13.2, zc + 11.5, -Math.PI / 2]); sigs.push([-13.2, zc - 11.5, Math.PI / 2]); });
  inst(sigGeo, new T.MeshStandardMaterial({ vertexColors: true, color: lin(0x5a6068), roughness: 0.5, metalness: 0.5, envMap: cenv }), sigs, (o, s) => { o.position.set(s[0], 0.15, s[1]); o.rotation.y = s[2]; }).castShadow = true;

  X.i3 = scene.children.length;
  // ---------------------------------------------------------------- vehicles
  const carShape = (pts) => { const s = new T.Shape(); s.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]); s.closePath(); return s; };
  const ext = (pts, w, bv) => { const g = new T.ExtrudeGeometry(carShape(pts), { depth: w - 2 * bv, bevelEnabled: true, bevelThickness: bv, bevelSize: bv, bevelSegments: 3, curveSegments: 4 }); g.translate(0, 0, -(w - 2 * bv) / 2); g.deleteAttribute('uv'); g.setAttribute('uv', new T.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); return g; };
  const wheels = (xs, r, w, z) => xs.flatMap((x) => [-1, 1].map((s) => new T.CylinderGeometry(r, r, w, 16).rotateX(Math.PI / 2).translate(x, r, s * z)));
  const VT = {
    sedan: { len: 4.7, w: 1.84,
      paint: [ext([[-2.35, 0.34], [2.28, 0.34], [2.38, 0.55], [2.3, 0.74], [1.15, 0.92], [-1.95, 0.97], [-2.33, 0.9], [-2.38, 0.6]], 1.84, 0.1), ext([[-1.02, 1.35], [0.3, 1.35], [0.27, 1.43], [-0.98, 1.44]], 1.5, 0.05)],
      glass: [ext([[-1.8, 0.9], [1.1, 0.9], [0.32, 1.37], [-1.05, 1.39], [-1.8, 0.98]], 1.62, 0.07)],
      dark: [...wheels([-1.42, 1.42], 0.34, 0.24, 0.79), box(4.62, 0.14, 1.86, 0, 0.34, 0)],
      front: [box(0.06, 0.1, 0.34, 2.33, 0.66, 0.6), box(0.06, 0.1, 0.34, 2.33, 0.66, -0.6)], rear: [box(0.06, 0.1, 0.4, -2.37, 0.8, 0.58), box(0.06, 0.1, 0.4, -2.37, 0.8, -0.58)] },
    suv: { len: 4.8, w: 1.92,
      paint: [ext([[-2.4, 0.42], [2.32, 0.42], [2.42, 0.7], [2.34, 0.95], [1.3, 1.08], [-2.35, 1.12], [-2.42, 0.75]], 1.92, 0.11), ext([[-2.22, 1.62], [0.62, 1.62], [0.58, 1.72], [-2.2, 1.72]], 1.66, 0.05)],
      glass: [ext([[-2.3, 1.06], [1.3, 1.06], [0.65, 1.64], [-2.24, 1.66]], 1.74, 0.07)],
      dark: [...wheels([-1.5, 1.5], 0.38, 0.27, 0.82), box(4.7, 0.2, 1.94, 0, 0.42, 0)],
      front: [box(0.06, 0.12, 0.36, 2.38, 0.84, 0.62), box(0.06, 0.12, 0.36, 2.38, 0.84, -0.62)], rear: [box(0.06, 0.12, 0.3, -2.41, 0.98, 0.66), box(0.06, 0.12, 0.3, -2.41, 0.98, -0.66)] },
    bus: { len: 11, w: 2.5,
      paint: [ext([[-5.5, 0.38], [5.5, 0.38], [5.5, 1.15], [-5.5, 1.15]], 2.5, 0.12), ext([[-5.5, 2.62], [5.45, 2.62], [5.3, 3.15], [-5.45, 3.15]], 2.5, 0.12)],
      glass: [ext([[-5.45, 1.12], [5.48, 1.12], [5.48, 2.66], [-5.45, 2.66]], 2.42, 0.08)],
      dark: [...wheels([-3.4, 3.1], 0.5, 0.32, 1.02), box(10.9, 0.12, 2.48, 0, 0.36, 0)],
      front: [box(0.06, 0.14, 0.4, 5.52, 0.8, 0.85), box(0.06, 0.14, 0.4, 5.52, 0.8, -0.85)], rear: [box(0.06, 0.2, 0.3, -5.52, 1.0, 0.95), box(0.06, 0.2, 0.3, -5.52, 1.0, -0.95)] },
  };
  const paintM = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.22, metalness: 0.45, envMap: cenv, envMapIntensity: 1.2 });
  const vglassM = new T.MeshStandardMaterial({ color: lin(0x1a2029), roughness: 0.04, metalness: 0.85, envMap: cenv, envMapIntensity: 1.3 });
  const vdarkM = new T.MeshStandardMaterial({ color: lin(0x1b1d21), roughness: 0.75, metalness: 0.1 });
  const lampM = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  const PAINT = [0xf4f4f2, 0xe9eaec, 0x2b2f36, 0x9ea5ae, 0x16181c, 0xf4f4f2, 0xc9ccd0, 0x6c2a2a, 0x1f3550, 0xdedfe2].map(lin);
  const BUSC = (PH ? [0x2f9e57] : [0x2f6fd8, 0x2f9e57, 0x2f6fd8]).map(lin);
  const vehicles = [];
  const lanes = [[3.5, -1, 11.5], [6.9, -1, 12.5], [10.3, -1, 10.5], [-3.5, 1, 12], [-6.9, 1, 13], [-10.3, 1, 10]];
  const LZ = 820;
  lanes.forEach(([x, dir, v], li) => { let off = rr(0, 40); while (off < LZ - 20) { const ty = li % 3 === 2 && rnd() < 0.3 ? 'bus' : rnd() < 0.42 ? 'suv' : 'sedan'; if (li !== 1) vehicles.push({ ty, axis: 0, lane: x, dir, off, v, col: ty === 'bus' ? pick(BUSC) : pick(PAINT) }); off += rr(26, 70); } });
  ZC.filter((zc) => zc !== 230).forEach((zc) => [[zc + 3.5, 1], [zc - 3.5, -1]].forEach(([z, dir]) => { for (let k = 0; k < 4; k++) vehicles.push({ ty: rnd() < 0.4 ? 'suv' : 'sedan', axis: 1, lane: z, dir, off: k * 160 + rr(0, 70), v: 9, col: pick(PAINT), L: 640 }); }));
  const platoon = [0, 1, 2].map((k) => ({ ty: 'suv', col: lin(0xf6f7f9), platoon: k }));
  const allV = vehicles.concat(platoon);
  const vmesh = {};
  Object.keys(VT).forEach((k) => {
    const d = VT[k], list = allV.filter((v) => v.ty === k);
    const fr = merge(d.front.map((g) => tint(g, 0xfffbe8))), re = merge(d.rear.map((g) => tint(g, 0xff2a2a)));
    const mk2 = (geo, mat, sh) => { const m = new T.InstancedMesh(geo, mat, list.length); m.frustumCulled = false; if (sh) m.castShadow = true; scene.add(m); return m; };
    const paint = mk2(merge(d.paint), paintM, false);
    paint.instanceColor = new T.InstancedBufferAttribute(new Float32Array(list.length * 3), 3);
    list.forEach((v, i) => paint.instanceColor.setXYZ(i, v.col.r, v.col.g, v.col.b));
    vmesh[k] = { list, ms: [paint, mk2(merge(d.glass), vglassM, false), mk2(merge(d.dark), vdarkM, false), mk2(merge([fr, re]), lampM)] };
  });
  const lidar = new T.InstancedMesh(merge([cyl(0.16, 0.18, 0.14, 16, 0, 1.79, -0.2), tint(cyl(0.165, 0.165, 0.05, 16, 0, 1.8, -0.2), 0x64A4DE)]), new T.MeshStandardMaterial({ vertexColors: true, color: lin(0x22252a), roughness: 0.3, metalness: 0.5 }), 3);
  lidar.frustumCulled = false; scene.add(lidar);
  const vblob = new T.InstancedMesh(planeGeo, new T.MeshBasicMaterial({ color: 0x000000, map: softTex, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }), allV.length);
  vblob.frustumCulled = false; vblob.renderOrder = 1; scene.add(vblob);

  // ---------------------------------------------------------------- satellite ground station
  const concrete = wmat({ color: lin(0xc9c7c1), roughness: 0.9 }, 'diffuseColor.rgb *= 0.88 + 0.18 * fbm(vWP.xz * 0.6 + vWP.y * 0.4);');
  X.i4 = scene.children.length;
  const dishTex = canvasTex(1024, 512, (g, w, h) => {
    g.fillStyle = '#f2f3f4'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(120,128,138,0.55)'; g.lineWidth = 2;
    for (let i = 0; i < 48; i++) { const x = (i / 48) * w; g.beginPath(); g.moveTo(x, h * 0.18); g.lineTo(x, h); g.stroke(); }
    [0.18, 0.42, 0.66, 0.86].forEach((v) => { g.beginPath(); g.moveTo(0, v * h); g.lineTo(w, v * h); g.stroke(); });
  }, true);
  const dishM = new T.MeshStandardMaterial({ map: dishTex, roughness: 0.42, metalness: 0.08, side: T.DoubleSide, envMap: cenv, envMapIntensity: 0.9 });
  const steelW = new T.MeshStandardMaterial({ color: lin(0xe9eaec), roughness: 0.45, metalness: 0.2, envMap: cenv });
  const steelG = new T.MeshStandardMaterial({ color: lin(0x8d939b), roughness: 0.5, metalness: 0.6, envMap: cenv });
  const gsGroup = new T.Group(); scene.add(gsGroup);
  const dishes = [];
  const strut = (a, b, r, mat) => { const m = new T.Mesh(new T.CylinderGeometry(r, r, 1, 8), mat); const d = new T.Vector3().subVectors(b, a); m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(V3(0, 1, 0), d.clone().normalize()); m.scale.y = d.length(); return m; };
  const mkDish = (D, x, z, az, el) => {
    const R = D / 2, f = 0.38 * D, g = new T.Group(); g.position.set(x, 0, z); gsGroup.add(g);
    const ped = new T.Mesh(new T.CylinderGeometry(R * 0.2, R * 0.27, R * 0.62, 32), concrete); ped.position.y = R * 0.31; g.add(ped);
    const head = new T.Group(); head.position.y = R * 0.62; head.rotation.y = az; g.add(head);
    const tur = new T.Mesh(new T.CylinderGeometry(R * 0.24, R * 0.24, R * 0.2, 32), steelW); tur.position.y = R * 0.1; head.add(tur);
    [-1, 1].forEach((s) => { const arm = new T.Mesh(new T.BoxGeometry(R * 0.07, R * 0.5, R * 0.26), steelW); arm.position.set(s * R * 0.26, R * 0.42, 0); head.add(arm); });
    const elv = new T.Group(); elv.position.y = R * 0.62; elv.rotation.x = -(Math.PI / 2 - el); head.add(elv);
    const pts = []; for (let i = 0; i <= 40; i++) { const r = (R * i) / 40; pts.push(new T.Vector2(r, (r * r) / (4 * f))); }
    const refl = new T.Mesh(new T.LatheGeometry(pts, 96), dishM); refl.position.y = R * 0.18; elv.add(refl);
    const back = new T.Mesh(new T.CylinderGeometry(R * 0.62, R * 0.16, R * 0.34, 32, 1, true), steelG); back.material = steelG; back.position.y = R * 0.04; elv.add(back);
    const hub = new T.Mesh(new T.CylinderGeometry(R * 0.17, R * 0.17, R * 0.22, 24), steelW); hub.position.y = R * 0.12; elv.add(hub);
    const feed = new T.Mesh(new T.CylinderGeometry(R * 0.05, R * 0.1, R * 0.36, 20), steelW); feed.position.y = R * 0.4; elv.add(feed);
    const fp = V3(0, R * 0.18 + f * 0.86, 0);
    for (let k = 0; k < 4; k++) { const a = Math.PI / 4 + (k * Math.PI) / 2, rr2 = R * 0.84; elv.add(strut(V3(Math.cos(a) * rr2, R * 0.18 + (rr2 * rr2) / (4 * f), Math.sin(a) * rr2), fp, R * 0.018, steelW)); }
    const sub = new T.Mesh(new T.SphereGeometry(R * 0.09, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), steelW); sub.rotation.x = Math.PI; sub.position.copy(fp); elv.add(sub);
    const cw = new T.Mesh(new T.BoxGeometry(R * 0.38, R * 0.3, R * 0.22), steelG); cw.position.set(0, -R * 0.28, 0); elv.add(cw);
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    dishes.push({ elv, D }); return g;
  };
  mkDish(16, G0.x - 26, G0.z - 4, 2.75, 50 * d2r);
  mkDish(11, G0.x + 8, G0.z - 22, 0.9, 40 * d2r);
  mkDish(11, G0.x + 30, G0.z + 6, -1.9, 63 * d2r);
  mkDish(7, G0.x - 36, G0.z - 34, 2.4, 35 * d2r);
  dishes.forEach((ds) => { const g = ds.elv.parent.parent; const pad = new T.Mesh(new T.CircleGeometry(ds.D * 0.72, 48).rotateX(-Math.PI / 2), concrete); pad.position.set(g.position.x, 0.03, g.position.z); pad.receiveShadow = true; gsGroup.add(pad); });
  { const pad = new T.Mesh(new T.CircleGeometry(10, 48).rotateX(-Math.PI / 2), concrete); pad.position.set(G0.x + 34, 0.03, G0.z - 30); pad.receiveShadow = true; gsGroup.add(pad); }
  { const ra = new T.Mesh(new T.IcosahedronGeometry(7.5, 3), new T.MeshStandardMaterial({ color: lin(0xf6f6f4), roughness: 0.5, flatShading: true, envMap: cenv, envMapIntensity: 0.7 }));
    ra.position.set(G0.x + 34, 9.4, G0.z - 30); ra.castShadow = true; gsGroup.add(ra);
    const rb = new T.Mesh(new T.CylinderGeometry(6.4, 6.6, 4.2, 32), concrete); rb.position.set(G0.x + 34, 2.1, G0.z - 30); rb.castShadow = true; gsGroup.add(rb); }
  if (!PH) { // perimeter fence posts + mesh
    const posts = [], fx0 = G0.x - 58, fx1 = G0.x + 58, fz0 = G0.z - 62, fz1 = G0.z + 40;
    for (let x = fx0; x <= fx1; x += 3) { posts.push([x, fz0]); posts.push([x, fz1]); }
    for (let z = fz0; z <= fz1; z += 3) { posts.push([fx0, z]); posts.push([fx1, z]); }
    inst(cyl(0.05, 0.05, 2.4, 6, 0, 1.2, 0), steelG, posts, (o, p) => o.position.set(p[0], 0, p[1]));
    const fenceTex = canvasTex(64, 64, (g) => { g.strokeStyle = 'rgba(90,96,104,0.9)'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 0); g.lineTo(64, 64); g.moveTo(64, 0); g.lineTo(0, 64); g.stroke(); });
    fenceTex.wrapS = fenceTex.wrapT = T.RepeatWrapping;
    const fm = new T.MeshStandardMaterial({ map: fenceTex, transparent: true, alphaTest: 0.3, side: T.DoubleSide, roughness: 0.6, metalness: 0.5 });
    [[fx0, fz0, fx1, fz0], [fx0, fz1, fx1, fz1], [fx0, fz0, fx0, fz1], [fx1, fz0, fx1, fz1]].forEach(([a, b, c, d]) => {
      const L = Math.hypot(c - a, d - b), t = fenceTex.clone(); t.needsUpdate = true; t.repeat.set(L / 0.12, 2.3 / 0.12);
      const m = new T.Mesh(new T.PlaneGeometry(L, 2.3), fm.clone()); m.material.map = t; m.position.set((a + c) / 2, 1.2, (b + d) / 2); m.rotation.y = Math.atan2(-(d - b), c - a); gsGroup.add(m);
    });
  }
  const feedMat = beamMat(0x64A4DE, false, 0.26);
  const feeds = dishes.map((ds) => { const b = mkBeam(feedMat, ds.D * 0.06); scene.add(b); return b; });
  const feedLines = () => dishes.map((ds, i) => { ds.elv.updateWorldMatrix(true, false); const a = ds.elv.localToWorld(V3(0, ds.D * 0.5, 0)); const dir = ds.elv.localToWorld(V3(0, 1000, 0)).sub(ds.elv.localToWorld(V3(0, 0, 0))).normalize(); placeBeam(feeds[i], a, a.clone().addScaledVector(dir, 1400)); return a; });

  // ---------------------------------------------------------------- drone
  // 쿼드콥터: 몸체·암·모터·2엽 프로펠러(회전)·착륙 다리·짐벌 카메라, 배송용은 소포 상자를 매답니다.
  const mkDrone = (parcel) => {
    const g = new T.Group(), props = [];
    const shellM = new T.MeshStandardMaterial({ color: lin(0xeef0f2), roughness: 0.32, metalness: 0.1, envMap: cenv });
    const darkM = new T.MeshStandardMaterial({ color: lin(0x2b2f36), roughness: 0.45, metalness: 0.4, envMap: cenv });
    const bladeM = new T.MeshStandardMaterial({ color: lin(0x1c1f24), roughness: 0.5 });
    const discM = new T.MeshBasicMaterial({ color: 0x8c95a3, transparent: true, opacity: 0.16, side: T.DoubleSide, depthWrite: false });
    const body = new T.Mesh(new T.SphereGeometry(0.3, 28, 16).scale(1.25, 0.42, 0.95), shellM); g.add(body);
    const top = new T.Mesh(new T.SphereGeometry(0.2, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.3, 0.55, 0.9), darkM); top.position.y = 0.08; g.add(top);
    const gps = new T.Mesh(new T.CylinderGeometry(0.06, 0.06, 0.03, 16), shellM); gps.position.set(-0.12, 0.2, 0); g.add(gps);
    [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([sx, sz], k) => {
      const tip = V3(sx * 0.62, 0.04, sz * 0.62);
      g.add(strut(V3(sx * 0.16, 0.02, sz * 0.12), tip, 0.028, shellM));
      const motor = new T.Mesh(new T.CylinderGeometry(0.055, 0.06, 0.09, 16), darkM); motor.position.copy(tip).add(V3(0, 0.05, 0)); g.add(motor);
      const led = new T.Mesh(new T.SphereGeometry(0.022, 8, 6), new T.MeshBasicMaterial({ color: sx > 0 ? 0xff3344 : 0x33ff88, toneMapped: false })); led.position.copy(tip).add(V3(0, -0.02, 0)); g.add(led);
      const pr = new T.Group(); pr.position.copy(tip).add(V3(0, 0.11, 0));
      const blade = new T.Mesh(new T.BoxGeometry(0.5, 0.008, 0.045), bladeM); blade.rotation.x = 0.12; pr.add(blade);
      const hub = new T.Mesh(new T.CylinderGeometry(0.025, 0.025, 0.03, 10), darkM); pr.add(hub);
      const disc = new T.Mesh(new T.CircleGeometry(0.26, 32).rotateX(-Math.PI / 2), discM); pr.add(disc);
      pr.userData.dir = (sx * sz > 0) ? 1 : -1; g.add(pr); props.push(pr);
    });
    [-1, 1].forEach((sz) => {
      g.add(strut(V3(0.1, -0.05, sz * 0.12), V3(0.16, -0.34, sz * 0.24), 0.013, darkM));
      g.add(strut(V3(-0.1, -0.05, sz * 0.12), V3(-0.16, -0.34, sz * 0.24), 0.013, darkM));
      const skid = new T.Mesh(new T.CylinderGeometry(0.016, 0.016, 0.62, 8).rotateZ(Math.PI / 2), darkM); skid.position.set(0, -0.34, sz * 0.24); g.add(skid);
    });
    const gim = new T.Mesh(new T.SphereGeometry(0.06, 14, 10), darkM); gim.position.set(0.3, -0.1, 0); g.add(gim);
    const lens = new T.Mesh(new T.CircleGeometry(0.03, 14).rotateY(Math.PI / 2), new T.MeshStandardMaterial({ color: 0x0a1a2c, roughness: 0.05, metalness: 0.8 })); lens.position.set(0.362, -0.1, 0); g.add(lens);
    if (parcel) {
      const box = new T.Mesh(new T.BoxGeometry(0.34, 0.26, 0.3), new T.MeshStandardMaterial({ color: lin(0xb88a5a), roughness: 0.85 })); box.position.y = -0.62; g.add(box);
      const tape = new T.Mesh(new T.BoxGeometry(0.345, 0.04, 0.305), new T.MeshStandardMaterial({ color: lin(0x64A4DE), roughness: 0.6 })); tape.position.y = -0.56; g.add(tape);
      [-1, 1].forEach((sx) => [-1, 1].forEach((sz) => g.add(strut(V3(sx * 0.05, -0.08, sz * 0.05), V3(sx * 0.15, -0.49, sz * 0.13), 0.004, darkM))));
    }
    g.traverse((o) => { if (o.isMesh && o.material !== discM) o.castShadow = true; });
    return { g, props };
  };
  const spinProps = (props, t) => props.forEach((pr) => { pr.rotation.y = pr.userData.dir * t * 31; });
  const { g: drone, props: rotors } = mkDrone(false); drone.scale.setScalar(1.9); scene.add(drone);
  X.i5 = scene.children.length;
  const droneBase = V3(-4, 26, -38);
  const upMat = beamMat(0x64A4DE, false, 0.2); const upBeam = mkBeam(upMat, 0.16); scene.add(upBeam);
  const daMat = beamMat(0x4A93D6, false, 0.32); const daBeam = mkBeam(daMat, 0.07); scene.add(daBeam);

  // ---------------------------------------------------------------- XR plaza: smart pole, MEC, robot, bus stop, benches
  const XR = V3(31.2, 0.155, 32.0), HOLO = V3(31.0, 0.155, 28.3);
  X.i6 = scene.children.length;
  const pole = new T.Group(); pole.position.set(39.4, 0.155, 25.4); scene.add(pole);
  { pole.add(new T.Mesh(new T.CylinderGeometry(0.11, 0.16, 8.5, 14).translate(0, 4.25, 0), metal));
    const rad = new T.Mesh(new T.CylinderGeometry(0.2, 0.2, 1.1, 20), whiteP); rad.position.y = 6.6; pole.add(rad);
    const ring = new T.Mesh(new T.CylinderGeometry(0.205, 0.205, 0.05, 20), apLed); ring.position.y = 7.0; pole.add(ring);
    const camd = new T.Mesh(new T.SphereGeometry(0.13, 16, 10), new T.MeshStandardMaterial({ color: lin(0x1d2026), roughness: 0.1, metalness: 0.6, envMap: cenv })); camd.position.set(-0.25, 4.6, 0); pole.add(camd);
    const arm = new T.Mesh(new T.BoxGeometry(2.2, 0.08, 0.08), metal); arm.position.set(-1.1, 8.4, 0); pole.add(arm);
    const lh = new T.Mesh(new T.BoxGeometry(0.75, 0.1, 0.3), metal); lh.position.set(-2.1, 8.33, 0); pole.add(lh);
    pole.traverse((o) => { if (o.isMesh) o.castShadow = true; }); }
  const smallCell = V3(39.4, 6.9, 25.4);
  const mec = new T.Group(); mec.position.set(37.2, 0.155, 26.6); scene.add(mec);
  const mecLed = new T.MeshBasicMaterial({ color: lin(0x64A4DE), toneMapped: false });
  { const vent = canvasTex(128, 256, (g, w, h) => { g.fillStyle = '#8f969e'; g.fillRect(0, 0, w, h); g.fillStyle = '#6d737a'; for (let y = 20; y < 120; y += 9) g.fillRect(16, y, w - 32, 4); g.fillStyle = '#c4c9cf'; g.fillRect(8, 150, w - 16, 3); }, true);
    const cm = new T.MeshStandardMaterial({ color: lin(0x9aa1a9), roughness: 0.5, metalness: 0.4, envMap: cenv }), vm = new T.MeshStandardMaterial({ map: vent, roughness: 0.5, metalness: 0.4, envMap: cenv });
    const cab = new T.Mesh(new T.BoxGeometry(1.0, 1.75, 0.7), [cm, cm, cm, cm, vm, cm]); cab.position.y = 0.875; cab.rotation.y = -Math.PI / 2; mec.add(cab);
    const led = new T.Mesh(new T.BoxGeometry(0.02, 0.04, 0.5), mecLed); led.position.set(-0.36, 1.5, 0); mec.add(led);
    mec.traverse((o) => { if (o.isMesh) o.castShadow = true; }); }
  // 배송 로봇(실제 보도용 6륜 로봇 형태): 둥근 몸체, 앞 센서 띠·카메라·전조등, 뒤 미등, 로커-보기 바퀴, 깃발 안테나.
  const rbox = (w, h, d, r, mat) => {
    const sh = new T.Shape(), a = w / 2 - r, b = d / 2 - r, c = 0.02;
    sh.moveTo(-a, -b - c); sh.lineTo(a, -b - c); sh.quadraticCurveTo(a + c, -b - c, a + c, -b); sh.lineTo(a + c, b); sh.quadraticCurveTo(a + c, b + c, a, b + c); sh.lineTo(-a, b + c); sh.quadraticCurveTo(-a - c, b + c, -a - c, b); sh.lineTo(-a - c, -b); sh.quadraticCurveTo(-a - c, -b - c, -a, -b - c);
    const geo = new T.ExtrudeGeometry(sh, { depth: h - 2 * r, bevelEnabled: true, bevelThickness: r, bevelSize: r - c, bevelSegments: 4, curveSegments: 6 });
    geo.rotateX(-Math.PI / 2); geo.translate(0, r, 0); geo.computeVertexNormals();
    return new T.Mesh(geo, mat);
  };
  const roboShell = new T.MeshStandardMaterial({ color: lin(0xf3f4f5), roughness: 0.28, metalness: 0.04, envMap: cenv, envMapIntensity: 1.0 });
  const roboLid = new T.MeshStandardMaterial({ color: lin(0xe4e7ea), roughness: 0.35, envMap: cenv });
  const roboDark = new T.MeshStandardMaterial({ color: lin(0x22252a), roughness: 0.55, metalness: 0.2, envMap: cenv });
  const roboGlass = new T.MeshStandardMaterial({ color: lin(0x0e1116), roughness: 0.06, metalness: 0.6, envMap: cenv, envMapIntensity: 1.4 });
  const tireM = new T.MeshStandardMaterial({ color: lin(0x17191c), roughness: 0.85 });
  const hubM = new T.MeshStandardMaterial({ color: lin(0x9aa1a9), roughness: 0.4, metalness: 0.6, envMap: cenv });
  const headM = new T.MeshBasicMaterial({ color: 0xf4f8ff, toneMapped: false }), tailM = new T.MeshBasicMaterial({ color: 0xff2a3a, toneMapped: false });
  const flagM = new T.MeshStandardMaterial({ color: lin(0xff5a1f), side: T.DoubleSide, roughness: 0.7 });
  const mkRobot = () => {
    const g = new T.Group(), wheels = [], R = 0.105;
    const base = rbox(0.74, 0.3, 0.52, 0.07, roboDark); base.position.y = 0.17; g.add(base);
    const body = rbox(0.72, 0.36, 0.54, 0.1, roboShell); body.position.y = 0.3; g.add(body);
    const lid = rbox(0.6, 0.06, 0.46, 0.025, roboLid); lid.position.y = 0.655; g.add(lid);
    const band = new T.Mesh(new T.BoxGeometry(0.03, 0.09, 0.42), roboGlass); band.position.set(0.365, 0.5, 0); g.add(band);
    [-0.12, 0.12].forEach((z) => { const cam = new T.Mesh(new T.CircleGeometry(0.018, 12).rotateY(Math.PI / 2), new T.MeshBasicMaterial({ color: 0x3a6ea8, toneMapped: false })); cam.position.set(0.382, 0.5, z); g.add(cam); });
    const head = new T.Mesh(new T.BoxGeometry(0.012, 0.022, 0.3), headM); head.position.set(0.37, 0.39, 0); g.add(head);
    const tail = new T.Mesh(new T.BoxGeometry(0.012, 0.022, 0.26), tailM); tail.position.set(-0.37, 0.42, 0); g.add(tail);
    [-1, 1].forEach((s) => {
      const logo = new T.Mesh(new T.PlaneGeometry(0.3, 0.035), new T.MeshBasicMaterial({ color: lin(0x64A4DE), side: T.DoubleSide })); logo.position.set(0, 0.47, s * 0.284); g.add(logo);
      const rocker = new T.Mesh(new T.BoxGeometry(0.62, 0.035, 0.03), roboDark); rocker.position.set(0, R + 0.03, s * 0.31); rocker.rotation.z = 0.02; g.add(rocker);
      [-0.25, 0, 0.25].forEach((x) => {
        const w = new T.Group(); w.position.set(x, R, s * 0.335);
        w.add(new T.Mesh(new T.CylinderGeometry(R, R, 0.075, 22).rotateX(Math.PI / 2), tireM));
        const hb = new T.Mesh(new T.CylinderGeometry(R * 0.55, R * 0.55, 0.078, 6).rotateX(Math.PI / 2), hubM); w.add(hb);
        g.add(w); wheels.push(w);
      });
    });
    const mast = new T.Mesh(new T.CylinderGeometry(0.007, 0.01, 1.05, 6), roboDark); mast.position.set(-0.27, 1.18, 0.17); g.add(mast);
    const flag = new T.Mesh(new T.PlaneGeometry(0.2, 0.13, 6, 1), flagM); flag.geometry.translate(0.1, 0, 0); flag.position.set(-0.27, 1.62, 0.17); g.add(flag);
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    let last = null;
    const step = (t) => { const p = g.position; if (last) { const d = Math.hypot(p.x - last.x, p.z - last.z); wheels.forEach((w) => { w.rotation.z -= d / R; }); } last = p.clone(); flag.rotation.y = 0.35 * Math.sin(t * 3.1 + g.id); };
    return { g, step };
  };
  const R0 = mkRobot(), robot = R0.g; scene.add(robot);

  // 4족 보행 점검 로봇: 몸통·센서 머리·다리 4개, 대각 걸음(trot)으로 움직입니다.
  const mkDog = () => {
    const g = new T.Group(), legs = [];
    const yel = new T.MeshStandardMaterial({ color: lin(0xeeb417), roughness: 0.4, metalness: 0.05, envMap: cenv });
    const blk = new T.MeshStandardMaterial({ color: lin(0x1d2025), roughness: 0.5, metalness: 0.3, envMap: cenv });
    const H0 = 0.52;
    const torso = rbox(0.86, 0.2, 0.3, 0.05, yel); torso.position.y = H0 - 0.09; g.add(torso);
    const belly = rbox(0.7, 0.07, 0.24, 0.02, blk); belly.position.y = H0 - 0.14; g.add(belly);
    const hd = rbox(0.14, 0.12, 0.24, 0.03, blk); hd.position.set(0.47, H0 - 0.05, 0); g.add(hd);
    [-0.06, 0.06].forEach((z) => { const c = new T.Mesh(new T.CircleGeometry(0.018, 12).rotateY(Math.PI / 2), new T.MeshBasicMaterial({ color: 0x64A4DE, toneMapped: false })); c.position.set(0.542, H0 + 0.005, z); g.add(c); });
    const pay = rbox(0.3, 0.07, 0.2, 0.02, blk); pay.position.set(-0.08, H0 + 0.11, 0); g.add(pay);
    const lidar = new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 0.07, 18), blk); lidar.position.set(-0.08, H0 + 0.21, 0); g.add(lidar);
    [[0.32, 1], [0.32, -1], [-0.32, 1], [-0.32, -1]].forEach(([x, s], k) => {
      const hip = new T.Group(); hip.position.set(x, H0 - 0.1, s * 0.17); g.add(hip);
      const hj = new T.Mesh(new T.SphereGeometry(0.05, 12, 8), blk); hip.add(hj);
      const thigh = new T.Group(); hip.add(thigh);
      const tm = new T.Mesh(new T.BoxGeometry(0.07, 0.24, 0.06).translate(0, -0.12, 0), yel); thigh.add(tm);
      const knee = new T.Group(); knee.position.y = -0.24; thigh.add(knee);
      const sm = new T.Mesh(new T.CylinderGeometry(0.02, 0.026, 0.24, 8).translate(0, -0.12, 0), blk); knee.add(sm);
      const foot = new T.Mesh(new T.SphereGeometry(0.032, 10, 8), blk); foot.position.y = -0.24; knee.add(foot);
      legs.push({ thigh, knee, ph: (k === 0 || k === 3) ? 0 : Math.PI });
    });
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    const step = (t, moving) => {
      const w = t * 6.2;
      legs.forEach((L) => { const a = w + L.ph, sw = moving ? Math.sin(a) : 0, lift = moving ? Math.max(0, Math.cos(a)) : 0;
        L.thigh.rotation.z = -0.55 + 0.3 * sw; L.knee.rotation.z = 1.1 + 0.45 * lift; });
      g.children[0].position.y = H0 - 0.09 + (moving ? 0.008 * Math.sin(w * 2) : 0);
    };
    return { g, step };
  };
  const dog = mkDog(); scene.add(dog.g);
  { const shel = new T.Group(); shel.position.set(16.8, 0.15, 48); scene.add(shel);
    const gl = new T.MeshStandardMaterial({ color: lin(0xcfe0ea), roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.35, envMap: cenv });
    const roof = new T.Mesh(new T.BoxGeometry(2.0, 0.12, 6.5), metal); roof.position.y = 2.7; shel.add(roof);
    const backG = new T.Mesh(new T.BoxGeometry(0.04, 2.2, 6.3), gl); backG.position.set(0.9, 1.35, 0); shel.add(backG);
    [-3.1, 3.1].forEach((z) => { const p = new T.Mesh(new T.BoxGeometry(0.1, 2.7, 0.1), metal); p.position.set(0.9, 1.35, z); shel.add(p); });
    const bench = new T.Mesh(new T.BoxGeometry(0.45, 0.08, 3.2), new T.MeshStandardMaterial({ color: lin(0x9b7a57), roughness: 0.7 })); bench.position.set(0.6, 0.5, 0); shel.add(bench);
    shel.traverse((o) => { if (o.isMesh) o.castShadow = true; }); }
  { const wood = new T.MeshStandardMaterial({ color: lin(0xa07c58), roughness: 0.7 });
    [[35, 20], [35, 41]].forEach(([x, z]) => { const b = new T.Mesh(new T.BoxGeometry(0.55, 0.45, 2.4), wood); b.position.set(x, 0.38, z); b.castShadow = true; scene.add(b); });
    [[23, 13], [23, 47], [41, 13], [41, 47], [34, 13]].forEach(([x, z]) => { const p = new T.Mesh(new T.BoxGeometry(2.6, 0.55, 2.6), curbM); p.position.set(x, 0.43, z); p.castShadow = true; p.receiveShadow = true; scene.add(p); }); }

  // ---------------------------------------------------------------- people (asset: people.json, built by tools/build_people.py)
  X.i7 = scene.children.length;
  const holoMat = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.NormalBlending, uniforms: { t: { value: 0 }, op: { value: 1 } },
    vertexShader: 'uniform float t; varying float vY; void main(){ vY = position.y; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = clamp(2.1 * (9.0 / -mv.z), 1.0, 4.0); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform float t; uniform float op; varying float vY; void main(){ vec2 c = gl_PointCoord - 0.5; if (dot(c, c) > 0.25) discard; float scan = 0.55 + 0.45 * smoothstep(0.0, 0.08, abs(fract(vY * 1.4 - t * 0.6) - 0.5)); gl_FragColor = vec4(vec3(0.2, 0.5, 0.86) * (0.85 + 0.4 * scan), op * (0.38 + 0.4 * scan)); }' });
  // 첫 장이 XR 미디어 대신 Physical AI(P-AIoT) 내용으로 바뀌어 홀로그램은 숨깁니다. 다시 보이려면 true.
  const SHOW_HOLO = false;
  const holoBase = new T.Mesh(new T.RingGeometry(0.62, 0.72, 64).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: lin(0x64A4DE), transparent: true, opacity: 0.9, toneMapped: false })); holoBase.position.copy(HOLO).add(V3(0, 0.02, 0)); scene.add(holoBase);
  const holoDisc = new T.Mesh(new T.CircleGeometry(0.62, 64).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: lin(0x64A4DE), transparent: true, opacity: 0.12, depthWrite: false })); holoDisc.position.copy(HOLO).add(V3(0, 0.018, 0)); scene.add(holoDisc);
  let holo = null, user = null;
  const headset = new T.Group();
  { const shell = new T.MeshStandardMaterial({ color: lin(0xf2f3f4), roughness: 0.32, metalness: 0.05, envMap: cenv });
    const visor = new T.MeshStandardMaterial({ color: lin(0x0e1014), roughness: 0.06, metalness: 0.7, envMap: cenv, envMapIntensity: 1.4 });
    const strap = new T.MeshStandardMaterial({ color: lin(0x2a2d33), roughness: 0.8 });
    const front = new T.Mesh(new T.CapsuleGeometry(0.045, 0.1, 6, 16).rotateZ(Math.PI / 2).scale(1, 1, 0.9), shell); front.position.set(0, 0, 0.055); headset.add(front);
    const face = new T.Mesh(new T.BoxGeometry(0.17, 0.068, 0.01), visor); face.position.set(0, 0, 0.098); headset.add(face);
    const band = new T.Mesh(new T.TorusGeometry(0.098, 0.012, 8, 40, Math.PI * 1.25).rotateX(Math.PI / 2).rotateY(-Math.PI * 0.125 + Math.PI), strap); band.scale.set(1, 1, 1.12); band.position.set(0, 0.005, -0.01); headset.add(band);
    const top = new T.Mesh(new T.TorusGeometry(0.1, 0.01, 8, 30, Math.PI).rotateY(Math.PI / 2), strap); top.position.set(0, 0.012, -0.02); headset.add(top); }
  const ctrlGeo = merge([new T.TorusGeometry(0.045, 0.008, 8, 24).rotateX(Math.PI / 2.6).translate(0, 0.05, 0.02), new T.CylinderGeometry(0.018, 0.022, 0.11, 12).rotateX(0.5)]);
  const ctrls = [new T.Mesh(ctrlGeo, new T.MeshStandardMaterial({ color: lin(0xf2f3f4), roughness: 0.35, envMap: cenv })), null]; ctrls[1] = ctrls[0].clone();
  const pedMats = [];
  const loadPeople = () => fetch(peopleUrl).then((r) => (r.ok ? r.json() : null)).then((j) => {
    if (!j || !j.b64) return;
    const bin = atob(j.b64), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); const buf = u8.buffer;
    const hl = new DataView(buf).getUint32(0, true); const hdr = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl)));
    const geos = {};
    hdr.items.forEach((it) => {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(new Float32Array(buf, it.pos, it.n * 3), 3));
      if (it.nrm) g.setAttribute('normal', new T.BufferAttribute(new Int8Array(buf, it.nrm, it.n * 3), 3, true));
      if (it.col) g.setAttribute('color', new T.BufferAttribute(new Uint8Array(buf, it.col, it.n * 4), 4, true));
      if (it.idx) g.setIndex(new T.BufferAttribute(new Uint16Array(buf, it.idx, it.tris * 3), 1));
      geos[it.name] = { g, it };
    });
    const skinMat = (extra) => { const m = new T.MeshStandardMaterial(Object.assign({ vertexColors: true, roughness: 0.72, envMap: cenv, envMapIntensity: 0.5 }, extra)); m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\n#if defined( USE_COLOR_ALPHA )\nvColor = vec4(color.rgb * mix(vec3(1.0), instanceColor, color.a), 1.0);\n#endif'); }; m.customProgramCacheKey = () => 'ped'; return m; };
    if (geos.user) {
      const m = new T.Mesh(geos.user.g, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, envMap: cenv, envMapIntensity: 0.5 }));
      m.castShadow = true; m.receiveShadow = true;
      user = new T.Group(); user.add(m); user.position.copy(XR); user.rotation.y = -2.62; scene.add(user);
      const a = geos.user.it.anchors || {};
      if (a.head) { headset.position.fromArray(a.head); headset.rotation.x = a.headPitch || 0; user.add(headset); }
      if (a.lhand) { ctrls[0].position.fromArray(a.lhand); user.add(ctrls[0]); }
      if (a.rhand) { ctrls[1].position.fromArray(a.rhand); user.add(ctrls[1]); }
      headset.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    }
    if (geos.holo) { holo = new T.Points(geos.holo.g, holoMat); holo.position.copy(HOLO); holo.rotation.y = -0.5; holo.visible = SHOW_HOLO; scene.add(holo); }
    const pk = Object.keys(geos).filter((k) => k.startsWith('ped'));
    if (pk.length) {
      const spots = [];
      for (let z = ZMIN + 40; z < ZMAX - 40; z += rr(5, 14)) { if (ZC.some((zc) => Math.abs(z - zc) < 12)) continue; [-1, 1].forEach((s) => { if (rnd() < 0.16) spots.push([s * rr(15.2, 18.4), z, rnd() < 0.5 ? 0 : Math.PI]); }); }
      ZC.forEach((zc) => [-1, 1].forEach((s) => { for (let k = 0; k < 1; k++) spots.push([s * rr(13.5, 18), zc + s * rr(11.5, 13), s > 0 ? Math.PI / 2 : -Math.PI / 2]); }));
      // 화단·벤치·정류장·MEC·폴·로봇 동선 안에는 사람을 세우지 않습니다.
      const blocked = [[23, 13, 2.1], [23, 47, 2.1], [41, 13, 2.1], [41, 47, 2.1], [34, 13, 2.1], [35, 20, 1.6, 0.9], [35, 41, 1.6, 0.9], [16.8, 48, 3.6, 1.4], [37.2, 26.6, 1.2], [39.4, 25.4, 0.9],
        [39.2, 30.8, 3.4, 0.8], [43.6, 28.6, 4.2, 0.8], [37, 36.4, 0.8, 4], [41.6, 33.2, 2.8, 0.9],
        [20, 32, 7, 8]] /* 01장 카메라 바로 앞: 머리만 화면 아래에 걸려 보이던 자리 */;
      const free = (x, z) => blocked.every(([bx, bz, hz, hx]) => !(Math.abs(z - bz) < hz && Math.abs(x - bx) < (hx ?? hz)));
      for (let i = 0, n = 0; i < 60 && n < 10; i++) { const x = rr(20, 44), z = rr(10, 50); if ((x < 26 || z > 40 || z < 16) && free(x, z)) { spots.push([x, z, rr(0, 6.28)]); n++; } }
      const cloth = [0x2d3440, 0x46505f, 0x7a8491, 0xc9ccd1, 0x1f2329, 0x5a4636, 0x8a6f58, 0x2f4a6b, 0xe6e2da, 0x6b2f35].map(lin);
      pk.forEach((k, ki) => {
        const sp = spots.filter((_, i) => i % pk.length === ki).filter((s) => Math.hypot(s[0] - XR.x, s[1] - XR.z) > 7 && free(s[0], s[1]));
        const m = inst(geos[k].g, skinMat(), sp, (o, s) => { o.position.set(s[0], 0.15, s[1]); o.rotation.y = s[2] + rr(-0.6, 0.6); const sc = rr(0.92, 1.06); o.scale.set(sc, sc, sc); });
        m.instanceColor = new T.InstancedBufferAttribute(new Float32Array(sp.length * 3), 3); sp.forEach((_, i) => { const c = pick(cloth); m.instanceColor.setXYZ(i, c.r, c.g, c.b); });
        m.castShadow = true; pedMats.push(m);
      });
      // XR 사용자 옆에서 휴대폰을 보는 동행인 (Physical AI·P-AIoT 단말 사용자)
      if (geos.ped3) {
        const m = inst(geos.ped3.g, skinMat(), [[XR.x + 1.15, XR.z - 0.55, -2.25]], (o, s) => { o.position.set(s[0], 0.155, s[1]); o.rotation.y = s[2]; });
        const c = lin(0x8a6f58); m.instanceColor = new T.InstancedBufferAttribute(new Float32Array([c.r, c.g, c.b]), 3);
        m.castShadow = true; pedMats.push(m);
      }
    }
    shDirty = true; onChange();
  }).catch((e) => console.warn('people asset', e));
  if (peopleUrl) loadPeople();

  // ---------------------------------------------------------------- beams, labels
  const focusMat = beamMat(0x4A93D6, false, 0.45), dimMat = beamMat(0x64A4DE, false, 0.16), v2xMat = beamMat(0xff2d3f, false, 0.6);
  const fBeams = []; for (let i = 0; i < 6; i++) { const b = mkBeam(focusMat, 0.15); scene.add(b); fBeams.push(b); }
  const dBeams = []; for (let i = 0; i < 12; i++) { const b = mkBeam(dimMat, 0.06); scene.add(b); dBeams.push(b); }
  const vBeams = [mkBeam(v2xMat, 0.16), mkBeam(v2xMat, 0.16)]; vBeams.forEach((b) => scene.add(b));
  const focusRing = new T.Mesh(new T.RingGeometry(2.2, 2.7, 64), new T.MeshBasicMaterial({ color: 0xff2d3f, transparent: true, depthWrite: false, side: T.DoubleSide, toneMapped: false })); focusRing.rotation.x = -Math.PI / 2; scene.add(focusRing);
  const focusDisk = new T.Mesh(new T.CircleGeometry(2.1, 48), new T.MeshBasicMaterial({ color: 0xff2d3f, transparent: true, opacity: 0.16, depthWrite: false, toneMapped: false })); focusDisk.rotation.x = -Math.PI / 2; scene.add(focusDisk);
  const focusGlow = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: 0xff3a4c, transparent: true, depthWrite: false, toneMapped: false })); focusGlow.scale.setScalar(3.8); scene.add(focusGlow);
  const xrMat = beamMat(0x4A93D6, false, 0.32); const xrBeam = mkBeam(xrMat, 0.03); scene.add(xrBeam);
  // 동행인의 휴대폰과 스몰셀을 잇는 링크 (휴대폰 위치: 동행인 기준 (0, 1.27, 0.305), 방향 -2.25)
  const phoneBeam = mkBeam(xrMat, 0.022); scene.add(phoneBeam);
  const phonePos = V3(0, 1.27, 0.305).applyAxisAngle(V3(0, 1, 0), -2.25).add(V3(XR.x + 1.15, 0.155, XR.z - 0.55));
  const robMat = beamMat(0xff2d3f, false, 0.45); const robBeam = mkBeam(robMat, 0.03); scene.add(robBeam);
  // 첫 장면(Physical AI)용: 광장에 배송 로봇 2대와 저공 드론 1대를 더 둡니다. 모두 스몰셀과 빔으로 연결됩니다.
  const R2 = [mkRobot(), mkRobot()], robots2 = R2.map((r) => r.g); robots2.forEach((r) => scene.add(r));
  const { g: drone2, props: rotors2 } = mkDrone(true); drone2.scale.setScalar(1.25); scene.add(drone2);
  const rob2Beams = robots2.map(() => { const b = mkBeam(robMat, 0.03); scene.add(b); return b; });
  const dr2Mat = beamMat(0x4A93D6, false, 0.32); const dr2Beam = mkBeam(dr2Mat, 0.03); scene.add(dr2Beam);
  const dogBeam = mkBeam(robMat, 0.03); scene.add(dogBeam); // 4족 보행 점검 로봇 링크
  const mecMat = beamMat(0x0b0d12, false, 0.35); const mecBeam = mkBeam(mecMat, 0.025); scene.add(mecBeam);
  const L = {
    gs: mkLabel('NTN GATEWAY · 위성 지상국', '#ff2d3f'), feed: mkLabel('FEEDER LINK → LEO', '#64A4DE'),
    ap: mkLabel('CELL-FREE AP', '#64A4DE'), focus: mkLabel('BEAM FOCUS · ZERO-INTERFERENCE', '#ff2d3f'),
    v2x: mkLabel('C-V2X PLATOON', '#ff2d3f'), uav: mkLabel('UAV · U2X', '#64A4DE'), up: mkLabel('NTN UPLINK → LEO', '#64A4DE'),
    xr: mkLabel('XR USER · HMD', '#64A4DE'), holo: mkLabel('VOLUMETRIC VIDEO · POINT CLOUD', '#64A4DE'), rob: mkLabel('PHYSICAL AI · 배송 로봇', '#ff2d3f'),
    uav2: mkLabel('UAV · 공중 지원 노드', '#64A4DE'),
    mec: mkLabel('MEC · 엣지 연산', '#0B0D12'), sc: mkLabel('SMALL CELL · 지상 기지국', '#64A4DE'),
  };
  Object.values(L).forEach((s) => scene.add(s));

  // ---------------------------------------------------------------- camera keyframes
  // t: target, d: distance, az/el: degrees (az 0 = from +z / south)
  const INTRO = { x: 35.5, y: 2, z: 29.5, d: 23, az: -44, el: 30 }, INTRON = { x: 37, y: 8, z: 30, d: 38, az: -66, el: 22 };
  const CW = [
    { p: 0.515, t: V3(-70, 0, 70), d: 1250, az: 8, el: 84 },
    { p: 0.56, t: V3(-200, 6, 228), d: 150, az: -40, el: 26 },
    { p: 0.605, t: V3(-204, 9, 226), d: 82, az: -30, el: 13 },
    { p: 0.635, t: V3(-100, 20, 110), d: 330, az: -6, el: 46 },
    { p: 0.67, t: V3(3, 5, -30), d: 150, az: 24, el: 24 },
    { p: 0.74, t: V3(4, 5, -26), d: 96, az: 14, el: 17 },
    { p: 0.8, t: V3(3, 11, -30), d: 72, az: 6, el: 11 },
    { p: 0.87, t: V3(6, 9, -22), d: 64, az: 16, el: 10 },
    { p: 0.95, t: V3(32.5, 1.6, 27.0), d: 17.5, az: -68, el: 9 },
    { p: 0.975, t: V3(32.5, 1.5, 27.0), d: 14.5, az: -80, el: 6 },
    // 첫 화면(Physical AI): 광장과 대로를 함께 내려다보는 넓은 장면
    { p: 1.0, t: V3(INTRO.x, INTRO.y, INTRO.z), d: INTRO.d, az: INTRO.az, el: INTRO.el },
  ];
  const CN = CW.map((k) => Object.assign({}, k));
  Object.assign(CN[10], { t: V3(INTRON.x, INTRON.y, INTRON.z), d: INTRON.d, az: INTRON.az, el: INTRON.el });
  CN[1].d = 190; CN[2].d = 150;
  Object.assign(CN[4], { d: 230, az: 8, el: 40 }); Object.assign(CN[5], { d: 165, az: 6, el: 32 }); Object.assign(CN[6], { d: 115, el: 17 }); Object.assign(CN[7], { d: 100, el: 15 });
  Object.assign(CN[8], { t: V3(31.4, 2.5, 29.9), d: 14, az: -76, el: 11 }); Object.assign(CN[9], { t: V3(31.4, 2.5, 29.9), d: 12.2, az: -86, el: 10 });
  // 광장으로 내려가기 전 경유점: 가로수 위로 지나가게 높이를 유지합니다.
  CW.splice(8, 0, { p: 0.915, t: V3(26, 3, 18), d: 36, az: -48, el: 21 });
  CN.splice(8, 0, { p: 0.915, t: V3(27, 3, 20), d: 34, az: -52, el: 22 });
  // 카메라 경로: 키프레임마다 멈추지 않도록 단조 3차 보간(Fritsch–Butland)으로 잇습니다. 처음과 끝만 멈춥니다.
  const spline = (K) => {
    const ch = K.map((k) => [k.t.x, k.t.y, k.t.z, Math.log(k.d), k.az, k.el]);
    const ps = K.map((k) => k.p), n = K.length;
    const m = ch.map(() => [0, 0, 0, 0, 0, 0]);
    for (let c = 0; c < 6; c++) for (let i = 1; i < n - 1; i++) {
      const h0 = ps[i] - ps[i - 1], h1 = ps[i + 1] - ps[i];
      const d0 = (ch[i][c] - ch[i - 1][c]) / h0, d1 = (ch[i + 1][c] - ch[i][c]) / h1;
      m[i][c] = d0 * d1 <= 0 ? 0 : (3 * (h0 + h1)) / ((2 * h1 + h0) / d0 + (h1 + 2 * h0) / d1);
    }
    return (p) => {
      p = clamp(p, ps[0], ps[n - 1]);
      let i = 0; while (i < n - 2 && p > ps[i + 1]) i++;
      const h = ps[i + 1] - ps[i], t = (p - ps[i]) / h, t2 = t * t, t3 = t2 * t;
      const a0 = 2 * t3 - 3 * t2 + 1, a1 = t3 - 2 * t2 + t, b0 = -2 * t3 + 3 * t2, b1 = t3 - t2;
      return ch[i].map((v, c) => a0 * v + a1 * h * m[i][c] + b0 * ch[i + 1][c] + b1 * h * m[i + 1][c]);
    };
  };
  const pathW = spline(CW), pathN = spline(CN);
  let KF = CW;
  const pose = (p) => {
    const [tx, ty, tz, ld, az0, el0] = (KF === CN ? pathN : pathW)(p);
    const tg = V3(tx, ty, tz), d = Math.exp(ld), az = az0 * d2r, el = el0 * d2r;
    return { pos: tg.clone().add(V3(d * Math.cos(el) * Math.sin(az), d * Math.sin(el), d * Math.cos(el) * Math.cos(az))), tgt: tg, d };
  };


  // ---------------------------------------------------------------- per-frame update
  const o3 = new T.Object3D();
  const vehPos = (v, t, out) => {
    if (v.platoon != null) { const lead = 55 - (((t * 11) % 175) + 175) % 175; out.set(6.9, 0, lead + v.platoon * 9.5); out.ry = Math.PI / 2; return out; }
    const Lz = v.L || LZ; const s = ((((v.off + t * v.v) % Lz) + Lz) % Lz) - Lz / 2;
    if (v.axis === 0) { out.set(v.lane, 0, (ZMIN + ZMAX) / 2 + s * v.dir); out.ry = v.dir < 0 ? Math.PI / 2 : -Math.PI / 2; }
    else { out.set(s * v.dir, 0, v.lane); out.ry = v.dir > 0 ? 0 : Math.PI; }
    return out;
  };
  const vp = V3(0, 0, 0);
  const moveCars = X.moveCars = (t) => {
    // vehicles
    let bi = 0;
    Object.keys(vmesh).forEach((k) => {
      const { list, ms } = vmesh[k];
      list.forEach((v, i) => {
        vehPos(v, t, vp); o3.position.copy(vp); o3.rotation.set(0, vp.ry, 0); o3.scale.set(1, 1, 1); o3.updateMatrix();
        ms.forEach((m) => m.setMatrixAt(i, o3.matrix));
        if (v.platoon != null) lidar.setMatrixAt(v.platoon, o3.matrix);
        const len = VT[k].len, w = VT[k].w; o3.position.y = 0.025; o3.scale.set(len + 1.2, 1, w + 1.0); o3.updateMatrix(); vblob.setMatrixAt(bi++, o3.matrix);
        v.pos = (v.pos || V3(0, 0, 0)).copy(vp);
      });
      ms.forEach((m) => { m.instanceMatrix.needsUpdate = true; });
    });
    lidar.instanceMatrix.needsUpdate = true; vblob.instanceMatrix.needsUpdate = true;
  };
  const update = (t, p, camera, narrow) => {
    KF = narrow ? CN : CW;
    const ps = pose(p);
    camera.position.copy(ps.pos); camera.up.set(0, 1, 0); camera.lookAt(ps.tgt); camera.updateMatrixWorld();
    const nr = clamp(ps.d * 0.01, 0.3, 8); if (Math.abs(camera.near - nr) > 1e-3) { camera.near = nr; camera.updateProjectionMatrix(); }
    sky.position.copy(camera.position);
    scene.fog.density = 0.00062 * clamp(1 - (camera.position.y - 120) / 1300, 0.3, 1);
    setShadow(ps.tgt, clamp(ps.d * 0.9, 22, 520));
    focusMat.uniforms.t.value = t;
    moveCars(t);
    const lead = platoon[0].pos, fp = V3(lead.x, 1.9, lead.z);
    const near = aps.map((a) => ({ a, d: a.distanceTo(fp) })).sort((x, y) => x.d - y.d);
    fBeams.forEach((b, k) => { b.visible = !!near[k]; if (near[k]) placeBeam(b, near[k].a, fp); });
    const cand = vehicles.filter((v) => v.axis === 0 && Math.abs(v.pos.z - ps.tgt.z) < 90).slice(0, dBeams.length);
    dBeams.forEach((b, k) => { const v = cand[k]; b.visible = !!v && p < 0.9; if (v) { const cp = V3(v.pos.x, 1.6, v.pos.z); const nn = aps.reduce((m, a) => (a.distanceTo(cp) < m.d ? { a, d: a.distanceTo(cp) } : m), { a: aps[0], d: 1e9 }); placeBeam(b, nn.a, cp); } });
    const pr = (t * 0.9) % 1; focusRing.position.set(lead.x, 0.06, lead.z); focusRing.scale.setScalar(0.6 + pr * 1.2); focusRing.material.opacity = 0.9 * (1 - pr) * ss(0.64, 0.68, p);
    focusDisk.position.set(lead.x, 0.05, lead.z); focusDisk.material.opacity = 0.16 * ss(0.64, 0.68, p); focusGlow.position.copy(fp).add(V3(0, 0.4, 0)); focusGlow.material.opacity = ss(0.64, 0.68, p);
    vBeams.forEach((b, k) => placeBeam(b, V3(6.9, 1.2, lead.z + k * 9.5 + 2.5), V3(6.9, 1.2, lead.z + (k + 1) * 9.5 - 2.5)));
    // drone
    const dp = droneBase.clone().add(V3(Math.sin(t * 0.4) * 2.5, Math.sin(t * 1.3) * 0.4, Math.cos(t * 0.3) * 3));
    drone.position.copy(dp); drone.rotation.y = Math.sin(t * 0.2) * 0.5; spinProps(rotors, t);
    placeBeam(upBeam, dp.clone().add(V3(0, 0.6, 0)), dp.clone().add(V3(0, 600, 0)));
    const da = aps.reduce((m, a) => (a.distanceTo(dp) < m.d ? { a, d: a.distanceTo(dp) } : m), { a: aps[0], d: 1e9 }).a; placeBeam(daBeam, da, dp);
    // ground station
    const gsA = feedLines();
    // XR plaza
    const rz = 30.8 + 2.3 * Math.sin(t * 0.2); robot.position.set(39.2, 0.155, rz); robot.rotation.y = Math.cos(t * 0.2) > 0 ? -Math.PI / 2 : Math.PI / 2; R0.step(t);
    { const dz = 33.2 + 1.9 * Math.sin(t * 0.16), vz = Math.cos(t * 0.16); dog.g.position.set(41.6, 0.155, dz); dog.g.rotation.y = vz > 0 ? -Math.PI / 2 : Math.PI / 2; dog.step(t, Math.abs(vz) > 0.08); placeBeam(dogBeam, smallCell, dog.g.position.clone().add(V3(0, 0.78, 0))); }
    const head = user ? user.localToWorld(headset.position.clone()) : XR.clone().add(V3(0, 1.62, 0));
    placeBeam(xrBeam, smallCell, head); placeBeam(phoneBeam, smallCell, phonePos); placeBeam(robBeam, smallCell, robot.position.clone().add(V3(0, 0.8, 0))); placeBeam(mecBeam, V3(37.2, 1.75, 26.6), smallCell.clone().add(V3(0, -0.5, 0)));
    // 추가 로봇: 하나는 광장 안쪽을 앞뒤로, 하나는 사용자 오른쪽 보도를 가로로 오갑니다.
    { const a = robots2[0], b = robots2[1];
      const z2 = 28.6 + 3.2 * Math.sin(t * 0.17 + 1.3); a.position.set(43.6, 0.155, z2); a.rotation.y = Math.cos(t * 0.17 + 1.3) > 0 ? -Math.PI / 2 : Math.PI / 2;
      const x3 = 37 + 3.0 * Math.sin(t * 0.21 + 0.4); b.position.set(x3, 0.155, 36.4); b.rotation.y = Math.cos(t * 0.21 + 0.4) > 0 ? 0 : Math.PI;
      R2.forEach((r) => r.step(t));
      robots2.forEach((r, k) => placeBeam(rob2Beams[k], smallCell, r.position.clone().add(V3(0, 0.8, 0)))); }
    { const d2 = V3(36.5 + Math.sin(t * 0.35) * 1.6, 6.2 + Math.sin(t * 1.1) * 0.25, 31.5 + Math.cos(t * 0.27) * 2.2);
      drone2.position.copy(d2); drone2.rotation.y = 0.6 + Math.sin(t * 0.25) * 0.4; spinProps(rotors2, t);
      placeBeam(dr2Beam, smallCell, d2.clone().add(V3(0, 0.2, 0))); }
    holoMat.uniforms.t.value = t; if (holo) holo.rotation.y = -0.5 + Math.sin(t * 0.25) * 0.06;
    holoBase.visible = holoDisc.visible = SHOW_HOLO; holoBase.scale.setScalar(1 + 0.04 * Math.sin(t * 3)); apLed.color.setHSL(0.58, 0.65, 0.55 + 0.1 * Math.sin(t * 5)); mecLed.color.setHSL(0.58, 0.65, 0.55 + 0.12 * Math.sin(t * 7));
    // opacities by chapter
    const gGS = ss(0.545, 0.575, p) * (1 - ss(0.615, 0.64, p)), g2 = ss(0.655, 0.685, p) * (1 - ss(0.765, 0.79, p)), g3 = ss(0.79, 0.815, p) * (1 - ss(0.875, 0.895, p)), g4 = ss(0.925, 0.955, p) * (1 - ss(0.982, 0.996, p)); // 첫 화면(넓은 장면)에서는 라벨을 숨김
    feedMat.uniforms.op.value = ss(0.53, 0.57, p) * (1 - ss(0.66, 0.7, p));
    L.gs.material.opacity = gGS; L.gs.position.copy(G0).add(V3(-26, 22, -4));
    L.feed.material.opacity = gGS; if (gsA[0]) L.feed.position.copy(gsA[0]).add(V3(-6, 30, -10));
    const beamOp = ss(0.64, 0.68, p); focusMat.uniforms.op.value = beamOp; dimMat.uniforms.op.value = beamOp * (1 - ss(0.9, 0.93, p));
    L.ap.material.opacity = g2; L.ap.position.copy(near[1] ? near[1].a : aps[0]).add(V3(0, 1.2, 0));
    L.focus.material.opacity = g2; L.focus.position.copy(fp).add(V3(0, 3.2, 0));
    v2xMat.uniforms.op.value = ss(0.77, 0.81, p) * (1 - ss(0.9, 0.93, p)); upMat.uniforms.op.value = ss(0.77, 0.81, p); daMat.uniforms.op.value = ss(0.77, 0.81, p);
    L.v2x.material.opacity = g3; L.v2x.position.set(lead.x + 0.6, 3.4, lead.z + 12);
    L.uav.material.opacity = g3; L.uav.position.copy(dp).add(V3(1.6, 0.5, 0));
    L.up.material.opacity = g3; L.up.position.copy(dp).add(V3(0.6, 20, 0));
    const x4 = ss(0.9, 0.95, p); xrMat.uniforms.op.value = x4; robMat.uniforms.op.value = x4; mecMat.uniforms.op.value = x4; dr2Mat.uniforms.op.value = x4;
    holoMat.uniforms.op.value = 0.35 + 0.65 * x4;
    const g4n = narrow ? 0 : g4;
    L.xr.center.x = 1.08; L.mec.center.x = 1.08; L.focus.center.x = narrow ? 0.5 : -0.08; L.holo.center.x = narrow ? 0.25 : -0.08;
    L.xr.material.opacity = 0; L.xr.position.copy(head).add(V3(0, 0.45, 0));
    L.holo.material.opacity = SHOW_HOLO ? g4 : 0; L.holo.position.copy(HOLO).add(V3(0, 2.25, -0.4));
    L.uav2.material.opacity = g4; L.uav2.center.x = narrow ? 0.5 : -0.08; L.uav2.position.copy(drone2.position).add(V3(0, 1.4, 0));
    // 첫 화면에서도 'PHYSICAL AI' 라벨은 보이게 둡니다.
    L.rob.material.opacity = ss(0.925, 0.955, p); L.rob.center.x = 0.5; L.rob.position.copy(robot.position).add(V3(0, 2.75, 0));
    L.mec.material.opacity = g4n; L.mec.position.set(37.2, 2.3, 26.6);
    L.sc.material.opacity = g4n; L.sc.position.copy(smallCell).add(V3(0, 0.9, 0));
    ps.gs = gGS;
    return ps;
  };

  return { scene, update, setNarrow: () => {}, X };
}
