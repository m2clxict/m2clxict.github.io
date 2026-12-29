// 홈 첫 화면(광장 → 도로 → 도로 위 → 위성 지상국 → 하늘): 3D 도시 하나에 사진을 고정해서 입히고, 카메라 하나가 그 안을 날아갑니다.
// - 벽·지붕: 사진 5장이 또렷하게 찍은 벽에는 그 사진을 제자리에 붙이고, 나머지는 같은 사진에서 뽑은 벽·유리·옥상 재료(w0~w3.webp)를 층과 창 간격에 맞춰 입힙니다. 고르는 기준에 카메라가 없으므로 움직여도 그림이 바뀌지 않습니다.
// - 바닥: 원본 사진에서 치수를 재서 새로 그린 한 장(g*.webp). 나무: 사진에서 오린 잎 덩어리. 차·로봇·사람·드론: 사진에서 오린 3D 조각(sp.webp).
// 만드는 법: tools/photo, README '홈 사진 장면' 참고. WebGL2 전용.
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const win = (k, x) => ss(k[0], k[1], x) * (1 - ss(k[2], k[3], x));
const TY = Math.tan(16 * Math.PI / 180), TX = TY * 16 / 9; // 사진의 화각(세로 32도)
const QMAX = 0.81; // 깊이 그림 크기, path.json 이 덮는 스크롤 범위
// 차선: [x, 방향(+1 다가옴 / -1 멀어짐), 속도 m/s, 달리는 차(':s' 은색, ':g' 짙은 회색)]
const LANES = [[-10.3, 1, 7.2, ['bus', 'wf2', 'bf', 'wf2:s']], [-6.9, 1, 9, ['wf2:s', 'bf', 'wf2']], [-3.5, 1, 8.2, ['wf2', 'bf', 'wf2:g', 'wf2']], [3.5, -1, 9.2, ['w9', 'red', 'ws2', 'wr']], [6.9, -1, 8.4, ['w9', 'bs', 'ws', 'wr2']], [10.3, -1, 7.4, ['wr2', 'bs', 'wr']]];
const ZA = -430, ZL = 800, TINT = { s: [0.7, 0.72, 0.75], g: [0.44, 0.48, 0.55] };
// 도로 위 통신: 안테나 자리(옥상 모서리·교차로 모퉁이, [x, 바닥 높이, z, 기둥 높이, 바라보는 각도])와 드론이 스크롤 구간마다 떠 있는 자리
const SITE = { A: [24.3, 11.9, -24.2, 3.4, 0.5], B: [-24.6, 14.2, 9.9, 3.4, 2.4], C: [-23.9, 12.1, -53.8, 3.4, 2.6], D: [24.3, 15, -53.8, 3.4, 0.6], E: [13.4, 0.15, 1.6, 9.6, 0.4], F: [-13.4, 0.15, -21.6, 9.6, 2.6] };
const FLY = { u2: [[0.3, 6, 21, -60], [0.36, 9.5, 19.6, -28], [0.49, 9.5, 19.6, -28], [0.55, 5, 27, 4], [0.64, 5, 29, 4]] };
const FLOW = 45; // 통신선 위를 흐르는 빛의 속도(초당 픽셀). 더 느리게 하려면 줄이세요
const KIND = [0, 1, 2, 3, 4, 5, 6, 8, 9, 10]; // trees.webp 에서 쓰는 나무

export function initPhoto({ stage, base, mode = 'wide', v = '', still = false, onFail }) {
  const tall = mode === 'tall', box = stage.querySelector('.real'), lc = stage.querySelector('canvas.links');
  if (!box || !lc) return null;
  const el = document.createElement('canvas'), touch = window.matchMedia('(pointer: coarse)').matches, small = touch || tall; el.className = 'fr'; el.style.opacity = '0';
  const gl = el.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
  if (!gl) { setTimeout(() => onFail && onFail()); return null; }
  const c2 = lc.getContext('2d'), url = (f) => `${base}/world/${small && !/json$/.test(f) ? 's/' : ''}${f}?v=${v}`, DW = small ? 480 : 960, DH = small ? 270 : 540;
  let failed = false, dead = false, W = 0, H = 0, D = 1, bw = 0, bh = 0, bb = 0, curP = 1, lastKey = '', drawT = 0, shown = false, mx = 0, my = 0, sx = 0, sy = 0, low = 0, slow = 0, seen = 0, prevT = 0, R = null, data = null, api = null;
  const fail = (e) => { if (failed || dead) return; failed = true; console.warn('사진 장면을 쓸 수 없어 3D 로 바꿉니다:', e); box.style.display = lc.style.display = 'none'; onFail && onFail(); };
  box.appendChild(el); el.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (!dead) fail('context lost'); });
  const move = (e) => { mx = e.clientX / window.innerWidth - 0.5; my = e.clientY / window.innerHeight - 0.5; };
  if (!touch && !still) window.addEventListener('pointermove', move, { passive: true });

  const get = async (f) => { const r = await fetch(url(f)); if (!r.ok) throw new Error(f + ' ' + r.status); return r; };
  const json = async (f) => (await get(f)).json(), bmp = async (f, o) => createImageBitmap(await (await get(f)).blob(), { premultiplyAlpha: 'none', ...o });
  const px = async (f, w, h) => { const b = await bmp(f, { colorSpaceConversion: 'none' }), c = document.createElement('canvas'); c.width = w || b.width; c.height = h || b.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(b, 0, 0, c.width, c.height); b.close(); return g.getImageData(0, 0, c.width, c.height).data; };
  const rest = () => new Promise((ok) => setTimeout(ok));

  const build = async () => {
    const jobs = ['layers.json', 'path.json', 'scene.json', 'trees.json', 'ground.json', 'cars.json'].map(json);
    const [T, { buildCity }] = await Promise.all([import('three'), import('./city.js')]), [L, path, scn, boxes, gb, CJ] = await Promise.all(jobs); if (dead) return;
    // ---- 그림 받기(휴대폰은 작은 파일 world/s)
    R = new T.WebGLRenderer({ canvas: el, context: gl, antialias: true }); R.outputEncoding = T.sRGBEncoding; R.toneMapping = T.NoToneMapping; R.debug.checkShaderErrors = false; R.autoClear = false;
    const tex = async (f, half) => { let b = await bmp(f, { colorSpaceConversion: 'none' }); if (half) { const c = await createImageBitmap(b, { resizeWidth: b.width >> 1, resizeHeight: b.height >> 1, resizeQuality: 'high', premultiplyAlpha: 'none' }); b.close(); b = c; } const t = new T.Texture(b); t.flipY = false; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.anisotropy = small ? 4 : 12; t.needsUpdate = true; return t; };
    const N = L.length, PW = small ? 1024 : 1600, PH = PW * 9 / 16, dep = new Float32Array(DW * DH * N), G4 = ['gf', 'gn', 'gs', 'gw'];
    // 그림은 디코드한 그대로 GPU 로 올립니다(화소를 하나씩 옮기지 않아 휴대폰에서 덜 멈칫함). 가림은 그림의 알파에 들어 있습니다.
    const arrTex = (bs, w, h, wrap, an) => { const t = new T.DataArrayTexture(null, w, h, bs.length), g = gl.createTexture(), A = gl.TEXTURE_2D_ARRAY, x = gl.getExtension('EXT_texture_filter_anisotropic'); gl.bindTexture(A, g); gl.texStorage3D(A, Math.floor(Math.log2(Math.max(w, h))) + 1, gl.RGBA8, w, h, bs.length);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); bs.forEach((b, k) => { gl.texSubImage3D(A, 0, 0, 0, k, w, h, 1, gl.RGBA, gl.UNSIGNED_BYTE, b); b.close(); });
      gl.generateMipmap(A); gl.texParameteri(A, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(A, gl.TEXTURE_MAG_FILTER, gl.LINEAR); [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach((q) => gl.texParameteri(A, q, wrap ? gl.REPEAT : gl.CLAMP_TO_EDGE)); if (x) gl.texParameterf(A, x.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(an, gl.getParameter(x.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
      const q = R.properties.get(t); q.__webglTexture = g; q.__webglInit = true; R.resetState(); return t; };
    const zt = new Float32Array(65536); for (let i = 0; i < 65536; i++) zt[i] = 0.5 * 2 ** (i / 65535 * 13);
    const raw = { colorSpaceConversion: 'none' }, layer = async (l, k) => { const [b, d] = await Promise.all([bmp(l.n + '.webp', raw), px(l.n + '_d.png')]); for (let i = 0, q = k * DW * DH; i < DW * DH; i++) dep[q + i] = zt[d[i * 4] * 256 + d[i * 4 + 1]]; return b; };
    const lay = Promise.all(L.map(layer)), WN = small ? 512 : 1024, [grd, tt, dt, sT, sd, cT, ...wt] = await Promise.all([Promise.all(G4.map((n) => tex(n + '.webp'))), tex('trees.webp'), tex('leaf.webp'), tex('sp.webp'), px('sp_d.png'), tex('cars.webp'), ...[0, 1, 2, 3].map((i) => bmp(`w${i}.webp`, raw))]); const lb = await lay; if (dead) return; dt.wrapS = dt.wrapT = T.RepeatWrapping;
    const arr = (d, w, h, f, ty) => { const t = new T.DataArrayTexture(d, w, h, N); t.format = f; t.type = ty; t.needsUpdate = true; return t; };
    const td = arr(dep, DW, DH, T.RedFormat, T.FloatType); td.minFilter = td.magFilter = T.NearestFilter;
    const tc = arrTex(lb, PW, PH, false, small ? 2 : 8), tl = arrTex(wt, WN, WN, true, small ? 4 : 12);

    const stub = () => { const s = new T.Object3D(); s.material = { opacity: 0 }; s.center = { x: 0 }; return s; }, bm = () => { const m = new T.MeshBasicMaterial(); m.uniforms = { t: { value: 0 }, op: { value: 0 } }; return m; };
    await rest(); const city = buildCity(T, { photo: true, renderer: R, pm: new T.PMREMGenerator(R), mkLabel: stub, beamMat: bm, mkBeam: () => { const o = new T.Object3D(); o.userData.r = 1; return o; }, placeBeam: () => {}, glowTex: null, onChange: () => {}, peopleUrl: null }); if (dead) return; await rest();
    const { scene, X } = city, ch = [...scene.children], cam = new T.PerspectiveCamera(32, 16 / 9, 0.5, 6000); cam.matrixAutoUpdate = false; scene.fog = null;
    // 쓰지 않는 것: 노면 표시(바닥 그림에 있음), 3D 나뭇잎, 드론·로봇·사람
    [...ch.slice(X.i0, X.i1), X.crown, X.shrubM, ch[X.i3 - 1], ...ch.slice(X.i3, X.i4), ...ch.slice(X.i5, X.i6), ...ch.slice(X.i7)].forEach((o) => scene.remove(o));
    ch.forEach((o) => { if (o.isLight || (o.isMesh && o.position.x === 35 && o.position.z === 41)) scene.remove(o); }); // 조명, 사진에 없는 벤치

    // ---- 재질: 바닥 1종, 사진 입힘(건물·물체), 단순 조명(기둥·먼 차)
    const U = { tl: { value: tl }, camP: { value: cam.position }, tc: { value: tc }, td: { value: td }, LM: { value: L.map((l) => new T.Matrix4().fromArray(l.m).invert()) }, LP: { value: L.map((l) => new T.Vector4(l.m[12], l.m[13], l.m[14], l.w)) }, LR: { value: L.map((l) => l.road) } }, UG = { camP: U.camP, tc: U.tc, td: U.td, LM: U.LM }; G4.forEach((n, i) => { UG['t' + n] = { value: grd[i] }; UG['b' + n] = { value: new T.Vector4(...gb[i]) }; });
    const HAZE = 'vec3 haze(vec3 c, float D, float k){ return mix(c, vec3(.84, .85, .85), 1. - exp(-pow(D * k, 1.5))); }';
    // LR: 사진 종류(지금은 모두 원본 사진 = 1)
    const PHOTO = `precision highp sampler2DArray; uniform highp sampler2DArray tc, td; uniform mat4 LM[${N}]; uniform vec4 LP[${N}]; uniform float LR[${N}]; uniform vec3 camP;\n${HAZE}
      vec3 photo(vec3 P, vec3 n, vec3 c){ vec3 s = vec3(0.); float g = 0., cov = 0.; const vec2 tf = vec2(${TX.toFixed(6)}, ${TY.toFixed(6)}), h = vec2(.5 / ${DW}., .5 / ${DH}.); vec3 px = dFdx(P), py = dFdy(P);
        for (int i = 0; i < ${N}; i++) { float r = LR[i]; if ((r < .5 && (P.x > 42.5 || abs(n.x) > .5)) || (r > .5 && r < .58 && n.y < .7)) continue;
          vec3 V = LP[i].xyz - P; float d = length(V), cs = dot(V / d, n); if (cs < .1) continue;
#ifdef FAC
if (i == 4 || cs < .16 || d * .00064 > .17 * cs) continue;
#endif

          vec4 q = LM[i] * vec4(P, 1.); float z = -q.z; if (z < 1.) continue; vec2 u = q.xy / (z * tf); u = vec2(u.x, -u.y) * .5 + .5; vec2 e2 = min(u, 1. - u) * vec2(16., 9.); float e = min(e2.x, e2.y); if (e < .02) continue; float f = float(i);
          vec4 k = vec4(textureLod(td, vec3(u + h, f), 0.).r, textureLod(td, vec3(u + vec2(-h.x, h.y), f), 0.).r, textureLod(td, vec3(u + vec2(h.x, -h.y), f), 0.).r, textureLod(td, vec3(u - h, f), 0.).r); float vis = dot(smoothstep(.035, .012, abs(k / z - 1.)), vec4(.25)); if (vis < .01) continue;
          vec3 a = mat3(LM[i]) * px, b = mat3(LM[i]) * py; vec2 w2 = vec2(.5, -.5) / (z * tf), nd = q.xy / z; vec4 t = textureGrad(tc, vec3(u, f), (a.xy + nd * a.z) * w2, (b.xy + nd * b.z) * w2);
          float fq = 1.;
#ifdef FAC
fq = smoothstep(.17, .11, d * .00064 / cs) * smoothstep(.16, .3, cs);
#endif
float w = LP[i].w * vis * t.a * smoothstep(0., .6, e) * fq * cs / (d * d) * 1e4; w = w * w * w; w *= w; s += t.rgb * w; g += w; cov = max(cov, smoothstep(0., .25, vis * t.a) * smoothstep(.12, .2, cs) * fq * smoothstep(.02, .5, e)); }
        return g > 1e-24 ? mix(c, s / g, cov) : c; }`;
    const VERT = `#ifdef USE_COLOR\nvarying vec3 vC;\n#endif\nvarying vec3 vP; varying vec2 vU; void main(){ vec4 p = vec4(position, 1.);\n#ifdef USE_COLOR\nvC = color;\n#endif\n#ifdef USE_INSTANCING\np = instanceMatrix * p;\n#endif\np = modelMatrix * p; vP = p.xyz; vU = uv; gl_Position = projectionMatrix * viewMatrix * p; }`, NRM = 'vec3 n = normalize(cross(dFdx(vP), dFdy(vP)));';
    const ground = new T.ShaderMaterial({ uniforms: UG, side: T.DoubleSide, toneMapped: false, vertexShader: VERT, fragmentShader: `precision highp sampler2DArray; uniform highp sampler2DArray tc, td; uniform mat4 LM[${N}]; uniform sampler2D tgf, tgn, tgs, tgw; uniform vec4 bgf, bgn, bgs, bgw; uniform vec3 camP; varying vec3 vP;\n${HAZE}
      vec4 gr(sampler2D t, vec4 b, vec2 x, vec2 dx, vec2 dy){ vec2 s = b.yw - b.xz, e = min(x - b.xz, b.yw - x); return vec4(textureGrad(t, (x - b.xz) / s, dx / s, dy / s).rgb, smoothstep(0., 2., min(e.x, e.y))); }
      void main(){ ${NRM} vec2 x = vP.xz, dx = dFdx(x), dy = dFdy(x); if (abs(x.x) > 300.) x.x = 200. + mod(x.x, 100.); if (x.y < -420.) x.y = -420. + mod(x.y + 420., 80.); if (x.y > 335.) x.y = 255. + mod(x.y - 255., 80.);
        // 가장 자세한 그림부터 보고, 덮이지 않은 곳에서만 다음 그림을 읽습니다
        vec3 c = vec3(0.); float left = 1.; vec4 a; vec2 e4 = min(x - bgn.xz, bgn.yw - x); if (min(e4.x, e4.y) > 0.) { a = gr(tgn, bgn, x, dx, dy); c += a.rgb * a.a; left -= a.a; }
        e4 = min(x - bgs.xz, bgs.yw - x); if (left > .004 && min(e4.x, e4.y) > 0.) { a = gr(tgs, bgs, x, dx, dy); c += a.rgb * a.a * left; left *= 1. - a.a; }
        e4 = min(x - bgf.xz, bgf.yw - x); if (left > .004 && min(e4.x, e4.y) > 0.) { a = gr(tgf, bgf, x, dx, dy); c += a.rgb * a.a * left; left *= 1. - a.a; }
        if (left > .004) c += gr(tgw, bgw, x, dx, dy).rgb * left; if (abs(n.y) < .5) c = vec3(.60, .61, .61);
        // 광장 바닥은 첫 장면 사진을 그 자리에 그대로 붙이고, 멀어질수록 그린 바닥으로 넘깁니다
        else if (vP.x > 13. && vP.x < 50. && vP.z > 0. && vP.z < 48.) { vec4 q = LM[0] * vec4(vP, 1.); float z = -q.z; if (z > 1.) { vec2 tf = vec2(${TX.toFixed(6)}, ${TY.toFixed(6)}), u = q.xy / (z * tf); u = vec2(u.x, -u.y) * .5 + .5; vec2 e2 = min(u, 1. - u) * vec2(16., 9.); float e = min(e2.x, e2.y);
          if (e > .02) { vec3 px = mat3(LM[0]) * dFdx(vP), py = mat3(LM[0]) * dFdy(vP); vec2 w2 = vec2(.5, -.5) / (z * tf), nd = q.xy / z; vec4 t = textureGrad(tc, vec3(u, 0.), (px.xy + nd * px.z) * w2, (py.xy + nd * py.z) * w2);
            float k = textureLod(td, vec3(u, 0.), 0.).r, w = t.a * smoothstep(.05, .025, abs(k / z - 1.)) * smoothstep(0., 1.6, e) * smoothstep(46., 34., z); c = mix(c, t.rgb, w); } } }
        gl_FragColor = vec4(haze(c, length(vP - camP), .0009), 1.); }` });
    const objs = new Map(), object = (m) => { if (objs.has(m)) return objs.get(m); const c = m.color ? m.color.clone().convertLinearToSRGB() : new T.Color(1, 1, 1), q = new T.ShaderMaterial({ uniforms: { ...U, col: { value: c }, map: { value: m.map || null } }, defines: m.map ? { HAS_MAP: 1 } : {}, vertexColors: !!m.vertexColors, side: m.side, toneMapped: false, vertexShader: VERT, fragmentShader: `uniform vec3 col; varying vec3 vP; varying vec2 vU;\n#ifdef USE_COLOR\nvarying vec3 vC;\n#endif\n#ifdef HAS_MAP\nuniform sampler2D map;\n#endif\n${PHOTO}
      void main(){ ${NRM} if (dot(n, camP - vP) < 0.) n = -n; vec3 c = col;\n#ifdef USE_COLOR\nc *= pow(vC, vec3(1. / 2.2));\n#endif\n#ifdef HAS_MAP\nc *= texture2D(map, vU).rgb;\n#endif\nc *= .74 + .22 * n.y + .06 * n.z; gl_FragColor = vec4(photo(vP, n, haze(c, length(vP - camP), .00115)), 1.); }` }); objs.set(m, q); return q; };
    const facade = (m) => { const q = new T.MeshBasicMaterial(), o = m.onBeforeCompile, key = m.customProgramCacheKey(); q.toneMapped = false; q.onBeforeCompile = (sh, r) => { o.call(m, sh, r); Object.assign(sh.uniforms, U); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;').replace('#include <project_vertex>', '#include <project_vertex>\nvP = (modelMatrix * instanceMatrix * vec4(position, 1.)).xyz;'); sh.fragmentShader = sh.fragmentShader.replace('if (isSide > 0.5) {', 'if (isSide > 0.5 && kind > 4.5) {').replace('else if (isTop > 0.5) {', 'else if (isTop > 0.5 && kind > 4.5) {').replace('#include <common>', '#include <common>\n#define FAC\nvarying vec3 vP; uniform highp sampler2DArray tl;\n' + PHOTO).replace('#include <dithering_fragment>', `{ ${NRM} vec3 al = pow(clamp(diffuseColor.rgb, 0., 1.), vec3(1. / 2.2)); vec3 vc = pow(clamp(vCol, 0., 1.), vec3(1. / 2.2)); float top_ = vSc.y * .5 - vLp.y;
          // 사진에서 뽑은 벽 재료: 0 띠창, 1 창 난 벽, 2 유리. 층(4m)과 창 간격에 맞춰 붙입니다
          if (isSide > .5 && kind < 4.5 && y > (kind > 2.5 && kind < 3.5 ? 0. : 4.05)) { float bay = kind < .5 ? 1.45 : kind < 1.5 ? 1.6 : 2.4, wm = kind < .5 ? 17.4 : 24., ph = kind < .5 ? 0. : kind < 1.5 ? 1.2 : 1.98, ly = kind < .5 ? 2. : kind < 1.5 ? 0. : 1., sc = kind > 2.5 && kind < 3.5 ? 1.379 : 1.;
            vec2 m2 = vec2(fwid - u - ph + floor(sd * 15.) * bay, 36. - y * sc + floor(sd * 53.) * 4.) / vec2(wm, 24.); al = textureGrad(tl, vec3(m2, ly), dFdx(vec2(-u, -y * sc)) / vec2(wm, 24.), dFdy(vec2(-u, -y * sc)) / vec2(wm, 24.)).rgb;
            al *= mix(vec3(1.), vc / (kind < .5 ? .77 : .85), kind < .5 ? .5 : .6) * (kind < .5 ? 1.08 : 1.); al = mix(al, vec3(.74, .75, .75) * mix(vec3(1.), vc / .85, .5), smoothstep(1.15 + dy, 1.15 - dy, top_)); al *= .9 + .1 * smoothstep(4., 30., y); }
          // 1층: 유리 상점
          else if (isSide > .5 && kind < 4.5) { vec2 m2 = vec2(fwid - u, -y) / vec2(17.4, 24.); al = textureGrad(tl, vec3(m2, 2.), dFdx(vec2(-u, -y)) / vec2(17.4, 24.), dFdy(vec2(-u, -y)) / vec2(17.4, 24.)).rgb * 1.1; al = mix(al, vec3(.52, .52, .51), max(smoothstep(3.3 - dy, 3.3 + dy, y), 1. - aaP(.1, .9, fract(u / 5.), du / 5.))); }
          // 옥상: 콘크리트 바닥 + 난간
          else if (n.y > .5 && kind < 4.5 && y > 4.) { float eg = ${key.indexOf('box') > -1 ? 'min(vSc.x * .5 - abs(vLp.x), vSc.z * .5 - abs(vLp.z))' : 'vSc.x * .5 - length(vLp.xz)'}, h7 = fract(sd * 7.31); vec3 rf = textureGrad(tl, vec3(vP.xz / 12.8 + sd * 3., 3.), dFdx(vP.xz) / 12.8, dFdy(vP.xz) / 12.8).rgb; float g = dot(rf, vec3(.33)); rf = h7 < .4 ? rf * 1.08 : h7 < .75 ? mix(vec3(g), rf, .25) * 1.32 : mix(vec3(g), rf, .3) * vec3(1.08, 1.14, 1.16);
            float fe = max(fwidth(eg), .02); al = rf * mix(.66, 1., smoothstep(.4, 1.9, eg)); al = mix(vec3(.80, .81, .80), al, smoothstep(.42 - fe, .42 + fe, eg)); }
          else if (n.y < .5) al = mix(vec3(.12, .19, .20) + .25 * al, al, smoothstep(.45, .72, dot(al, vec3(.33)))); al *= n.y > .5 ? 1.04 : .93 + .09 * n.x + .06 * n.z; al = mix(al, al * vec3(.95, .985, 1.03), n.y > .5 ? 0. : clamp(-n.x, 0., 1.)); gl_FragColor = vec4(photo(vP, n, haze(al, length(vP - camP), .00115)), 1.); }`); }; q.customProgramCacheKey = () => 'ph-' + key; return q; };
    const lam = new Map(), plain = (m, k = 1) => { if (!lam.has(m)) { const c = (m.color ? m.color.clone() : new T.Color(1, 1, 1)).multiplyScalar(k).convertLinearToSRGB(); lam.set(m, new T.ShaderMaterial({ uniforms: { col: { value: c }, camP: U.camP }, vertexColors: !!m.vertexColors, side: m.side === undefined ? T.FrontSide : m.side, toneMapped: false, vertexShader: VERT, fragmentShader: `uniform vec3 col, camP; varying vec3 vP;\n#ifdef USE_COLOR\nvarying vec3 vC;\n#endif\n${HAZE}
      void main(){ ${NRM} if (dot(n, camP - vP) < 0.) n = -n; vec3 c = col;\n#ifdef USE_COLOR\nc *= pow(vC, vec3(1. / 2.2));\n#endif\nc *= .80 + .18 * n.y + .06 * n.x + .05 * n.z; gl_FragColor = vec4(haze(c, length(vP - camP), .00115), 1.); }` })); } return lam.get(m); };
    const each = (o, f) => o.traverse((q) => { if (q.isMesh) { q.castShadow = q.receiveShadow = false; q.material = Array.isArray(q.material) ? q.material.map((m) => f(m, q)) : f(q.material, q); } });
    const skyM = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, toneMapped: false, vertexShader: 'varying float h; void main(){ h = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying float h; void main(){ gl_FragColor = vec4(mix(vec3(.885, .892, .898), vec3(.80, .825, .85), smoothstep(0., .5, h)), 1.); }' });
    let sky = null; ch.forEach((o, i) => { if (!o.parent || o.isLight) return; if (o.geometry && o.geometry.type === 'SphereGeometry' && i < 3) { sky = o; o.material = skyM; o.frustumCulled = false; return; }
      if ((i >= X.i2 && i < X.i4) || i === X.i6) return each(o, (m) => plain(m, i >= X.i3 ? 1.15 : 0.85));
      if (i >= X.i4 || i > ch.indexOf(X.shrubM)) return each(o, object);
      each(o, (m, q) => (m.customProgramCacheKey && /^facade-/.test(m.customProgramCacheKey()) ? facade(m) : m.transparent ? ((q.visible = false), m) : q.geometry.type === 'CylinderGeometry' ? plain(m, 0.34) : ground)); });

    // ---- 나무: 잎 덩어리를 늘 카메라 쪽으로 세움(먼 것부터 겹쳐 그림)
    const TR = [...X.trees.map((t, i) => [t[0], 4.55 * t[2], t[1], 3.75 * t[2], 1, i]), ...X.shrubs.flatMap((s, i) => [0, 1.3].map((d, j) => [s[0] + (j ? 0.35 : -0.35), 0.8, s[1] + d, 1.45, 0.5, i * 7 + 3 + j * 5]))], n = TR.length, g = new T.InstancedBufferGeometry(), A = new Float32Array(n * 4), B = new Float32Array(n * 4), C = new Float32Array(n * 2);
    g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = n; g.setAttribute('a', new T.InstancedBufferAttribute(A, 4)); g.setAttribute('b', new T.InstancedBufferAttribute(B, 4)); g.setAttribute('c', new T.InstancedBufferAttribute(C, 2));
    let sp = null; const sort = () => { const p = cam.position; if (sp && sp.distanceToSquared(p) < 0.5) return; (sp = sp || new T.Vector3()).copy(p); TR.forEach((t) => { t[6] = (t[0] - p.x) ** 2 + (t[1] - p.y) ** 2 + (t[2] - p.z) ** 2; }); TR.sort((x, y) => y[6] - x[6]); TR.forEach((t, i) => { const k = KIND[(t[5] * 7 + (t[5] >> 3)) % KIND.length], b = boxes[k], w = b[2] - b[0], h = b[3] - b[1]; A.set([t[0], t[1], t[2], t[3]], i * 4); B.set([((k % 4) * 256 + b[0]) / 1024, ((k >> 2) * 256 + b[1]) / 768, w / 1024, h / 768], i * 4); C.set([(h / w) * (t[4] < 1 ? 0.8 : 1), t[5] % 2 ? -1 : 1], i * 2); }); ['a', 'b', 'c'].forEach((k) => { g.attributes[k].needsUpdate = true; }); };
    const leaf = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, toneMapped: false, uniforms: { t: { value: tt }, dt: { value: dt } }, vertexShader: 'attribute vec4 a, b; attribute vec2 c; varying vec2 u, k; varying float z; void main(){ k = position.xy * .5 + .5; vec4 v = viewMatrix * vec4(a.xyz, 1.); v.xy += position.xy * vec2(c.y, c.x) * a.w; v.z += a.w * .35; z = -v.z; u = b.xy + vec2(position.x * .5 + .5, .5 - position.y * .5) * b.zw; gl_Position = projectionMatrix * v; }',
      fragmentShader: `uniform sampler2D t, dt; varying vec2 u, k; varying float z;\n${HAZE}\nvoid main(){ vec4 c = texture2D(t, u); float mg = smoothstep(1.1, .35, length(fwidth(u) * vec2(1024., 768.))), d = texture2D(dt, u * vec2(5.2, 7.8)).r - .5; c.a = mix(c.a, smoothstep(.38, .62, c.a + d * .7), mg); vec2 e = min(k, 1. - k); c.a *= smoothstep(.0, .09, min(e.x, min(1. - k.y, k.y * 2.)) + d * .07 * mg); if (c.a < .03) discard; c.rgb *= 1. + d * 1.5 * mg; vec3 l = vec3(dot(c.rgb, vec3(.3, .6, .1))); gl_FragColor = vec4(haze(mix(l, c.rgb, .82) * .9, z, .00115), c.a); }` })); leaf.frustumCulled = false; leaf.renderOrder = 5; scene.add(leaf);

    // ---- 움직이는 물체: 차를 먼저(깊이까지) 그리고 나뭇잎을 그 위에 겹쳐, 나무 뒤로 지나갈 때 잎 사이로 보임
    const V = Object.fromEntries(scn.views.map((q) => [q.n, q.m])), [SW, SH] = scn.sp.size, NN = 20, sg = {};
    for (const [k, o] of Object.entries(scn.sp.sp)) { const M = new T.Matrix4().fromArray(V['p' + o.k]), ps = [], uv = [], ix = []; let zs = 0; for (let r = 0; r < NN; r++) for (let c = 0; c < NN; c++) { const a = c / (NN - 1), b = r / (NN - 1), ax = Math.min(o.at[0] + o.at[2] - 2, Math.max(o.at[0] + 1, Math.floor(o.at[0] + a * o.at[2]))), ay = Math.min(o.at[1] + o.at[3] - 2, Math.max(o.at[1] + 1, Math.floor(o.at[1] + b * o.at[3]))), i = (ay * SW + ax) * 4, z = 0.5 * 2 ** ((sd[i] * 256 + sd[i + 1]) / 65535 * 13), w = new T.Vector3(((o.box[0] + a * o.box[2]) / 960 - 1) * TX * z, (1 - (o.box[1] + b * o.box[3]) / 540) * TY * z, -z).applyMatrix4(M); zs += z; ps.push(w.x - o.pos[0], w.y, w.z - o.pos[2]); uv.push((o.at[0] + a * o.at[2]) / SW, (o.at[1] + b * o.at[3]) / SH); if (r < NN - 1 && c < NN - 1) { const q = r * NN + c; ix.push(q, q + NN, q + 1, q + 1, q + NN, q + NN + 1); } }
      const q = new T.BufferGeometry(); q.setAttribute('position', new T.Float32BufferAttribute(ps, 3)); q.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); q.setIndex(ix); sg[k] = { g: q, o, M, z: zs / NN / NN, dir: new T.Vector3(...o.pos).sub(new T.Vector3().setFromMatrixPosition(M)).normalize() }; }
    const cut = (al, tn) => new T.ShaderMaterial({ transparent: true, side: T.DoubleSide, toneMapped: false, uniforms: { t: { value: sT }, al, tn: { value: new T.Vector3(...(TINT[tn] || [1, 1, 1])) } }, vertexShader: 'varying vec2 u; void main(){ u = uv; vec4 v = modelViewMatrix * vec4(position, 1.); v.xyz *= 1. - min(.35 / -v.z, .02); gl_Position = projectionMatrix * v; }', fragmentShader: 'uniform sampler2D t; uniform float al; uniform vec3 tn; varying vec2 u; void main(){ vec4 c = texture2D(t, u); if (c.a * al < .3) discard; gl_FragColor = vec4(c.rgb * tn, smoothstep(.3, .8, c.a) * al); }' });
    const shG = new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), shade = (op) => new T.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -40, toneMapped: false, uniforms: { op: { value: op } }, vertexShader: 'varying vec2 u; void main(){ u = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'uniform float op; varying vec2 u; void main(){ vec2 d = smoothstep(vec2(1.), vec2(.5), abs(u)); gl_FragColor = vec4(.03, .035, .05, d.x * d.y * op); }' }), carSh = shade(0.55);
    const mk = (id, w, l, op, y) => { const [k, tn] = id.split(':'), s = sg[k], q = new T.Group(), al = { value: 1 }, a = new T.Mesh(s.g, cut(al, tn)), h = new T.Mesh(shG, op === 0.55 ? carSh : shade(op)); a.renderOrder = 4; h.renderOrder = 3; h.scale.set(w, 1, l); h.position.y = y; a.frustumCulled = false; q.add(a, h); q.position.set(s.o.pos[0], 0, s.o.pos[2]); scene.add(q); return { n: k, tn, G: q, s, al }; };
    const cars = []; { let r = 7; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647; LANES.forEach(([x, dir, sv, K], l) => { let z = rnd() * 20, k = l; while (z < ZL - 24) { const id = K[k++ % K.length], b = id === 'bus'; cars.push({ l, x, dir, sv, z0: z, ...mk(id, b ? 1.65 : 1.3, b ? 5.95 : 2.8, 0.55, 0.06) }); z += (b ? 36 : 25) + rnd() * 24; } }); }
    const rx = new T.Vector3(1, 0, 0).transformDirection(new T.Matrix4().fromArray(V.p1)).setY(0).normalize(), drift = (k, t) => { const m = (a, y = 0) => rx.clone().multiplyScalar(a).setY(y); return k === 'r5' ? m(-1.1 + 1.1 * Math.cos(t * 0.42)) : k === 'r3' ? m(Math.sin(t * 0.36)) : k === 'r4' ? m(1.2 * Math.sin(t * 0.3 + 2)) : k === 'dog' ? m(-0.8 + 0.35 * Math.sin(t * 0.5 + 1)) : k === 'uav' ? m(0.34 * Math.sin(t * 0.55), 0.17 * Math.sin(t * 1.15)) : m(0); };
    const plaza = ['pb', 'pc', 'pa', 'r4', 'dog', 'r3', 'uav', 'wom', 'man', 'r5'].map((k) => mk(k, ...(k === 'uav' ? [1.5, 1.5, 0.12] : k[0] === 'r' ? [0.62, 0.55, 0.34] : k === 'dog' ? [0.65, 0.4, 0.3] : [0.42, 0.36, 0.34]), 0.19)), tv = new T.Vector3();
    // ---- 도로 위 드론(사진에서 오린 드론을 늘 카메라 쪽으로 세움)과 안테나
    const uo = scn.sp.sp.uav, uw = 3.9, uh = uw * uo.at[3] / uo.at[2], fly = {}, fp = {};
    for (const [k, crop, flip] of [['u2', 0.665, -1]]) { const g = new T.PlaneGeometry(uw, uh * crop); g.translate(0, uh * (0.387 - crop / 2), 0); const uv = g.attributes.uv; for (let i = 0; i < 4; i++) { const a = flip > 0 ? uv.getX(i) : 1 - uv.getX(i); uv.setXY(i, (uo.at[0] + 1 + a * (uo.at[2] - 2)) / SW, (uo.at[1] + 1 + (1 - uv.getY(i)) * crop * (uo.at[3] - 2)) / SH); }
      g.setAttribute('k', new T.Float32BufferAttribute([0, 0, 1, 0, 0, crop, 1, crop], 2));
      const al = { value: 0 }, tm = { value: 0 }, o = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, uniforms: { t: { value: sT }, al, tm }, vertexShader: 'attribute vec2 k; varying vec2 u, w; void main(){ u = uv; w = k; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        // 날개가 도는 흐림(모터 네 곳)
        fragmentShader: 'uniform sampler2D t; uniform float al, tm; varying vec2 u, w; float rot(vec2 c, float s){ vec2 d = (w - c) / vec2(.135, .062); float r = length(d), a = atan(d.y, d.x) + tm * s; return smoothstep(1., .82, r) * smoothstep(.04, .2, r) * (.2 + .3 * pow(abs(cos(a)), 10.)); } void main(){ vec4 c = texture2D(t, u); float m = max(max(rot(vec2(.40, .115), 1.), rot(vec2(.085, .31), -1.)), max(rot(vec2(.915, .245), -1.), rot(vec2(.70, .51), 1.))); float a = smoothstep(.25, .8, c.a); vec3 q = mix(vec3(.17, .18, .20), c.rgb, a); a = max(a, m); if (a * al < .02) discard; gl_FragColor = vec4(q, a * al); }' }));
      o.frustumCulled = false; o.renderOrder = 6; o.visible = false; scene.add(o); fly[k] = { o, al, tm }; fp[k] = new T.Vector3(); }
    const box = (w, h, d, x, y, z, ry = 0) => new T.BoxGeometry(w, h, d).translate(x, y, z).applyMatrix4(new T.Matrix4().makeRotationY(ry)), wm = plain({ color: new T.Color(0xf4f6f8).convertSRGBToLinear() }), gm = plain({ color: new T.Color(0x59616b).convertSRGBToLinear() });
    for (const [x, y, z, h, ry] of Object.values(SITE)) { const G = new T.Group(), small_ = h > 5, m = new T.Mesh(new T.CylinderGeometry(small_ ? 0.09 : 0.07, small_ ? 0.15 : 0.1, h, 8).translate(0, h / 2, 0), gm); G.add(m); const n = 3, r0 = small_ ? 0.3 : 0.42, ph = small_ ? 0.95 : 1.7;
      for (let i = 0; i < n; i++) { const a = i * 2 * Math.PI / n; G.add(new T.Mesh(box(small_ ? 0.3 : 0.42, ph, 0.16, 0, h - ph / 2 + 0.1, r0, a), wm), new T.Mesh(box(0.06, 0.06, r0, 0, h - ph * 0.3, r0 / 2, a), gm), new T.Mesh(box(0.06, 0.06, r0, 0, h - ph * 0.75, r0 / 2, a), gm)); }
      if (!small_) { G.add(new T.Mesh(box(1.1, 0.12, 1.1, 0, 0.06, 0), gm), new T.Mesh(box(0.55, 0.8, 0.4, 0.65, 0.5, 0.2), wm)); } G.position.set(x, y, z); G.rotation.y = ry; scene.add(G); }
    const lerp = (K, q) => { let i = 0; while (i < K.length - 2 && q > K[i + 1][0]) i++; const f = ss(K[i][0], K[i + 1][0], q); return [1, 2, 3].map((j) => K[i][j] + (K[i + 1][j] - K[i][j]) * f); };
    const hover = (q, t) => { const a = win([0.3, 0.34, 0.618, 0.634], q); for (const k in fly) { const f = fly[k], s = 1, [x, y, z] = lerp(FLY[k], q); fp[k].set(x + 1.3 * Math.sin(t * 0.33 * s + s), y + 0.35 * Math.sin(t * 0.9 + s), z + 1.6 * Math.cos(t * 0.27 + s)); if (tall) { fp[k].y -= 4.5 * (1 - ss(0.49, 0.55, q)); f.o.scale.setScalar(1.6); } f.o.position.copy(fp[k]); f.o.quaternion.copy(cam.quaternion); f.o.rotateZ(0.045 * Math.cos(t * 0.33 * s + s)); f.o.visible = a > 0.02; f.al.value = a; f.tm.value = (t * 9) % 6.2832; } };
    // 입체 차: 사진 속 차의 앞·뒤·옆·지붕을 펼쳐 입힌 모형(cars.webp). 위나 옆에서 볼 때는 오린 차 대신 이걸 보여 줍니다
    const loft = (S, k) => { const NU = 23, NV = 17, al = [0]; for (let i = 1; i < S.length; i++) al.push(al[i - 1] + Math.hypot(S[i][0] - S[i - 1][0], S[i][1] - S[i - 1][1])); const at1 = (u, c) => { const x = u * al[al.length - 1]; let i = 0; while (i < S.length - 2 && x > al[i + 1]) i++; return S[i][c] + (S[i + 1][c] - S[i][c]) * Math.min(1, Math.max(0, (x - al[i]) / (al[i + 1] - al[i]))); };
      const W = [0.35, 0.45, 0.75, 0.45, 0.45, 0.45, 0.45, 0.75, 0.45, 0.35], C = [0]; W.forEach((w) => C.push(C[C.length - 1] + w)); const ps = [], uv = [], ix = [], [AW, AH] = CJ.size, x0 = k * (CJ.tv + 2 * CJ.pad) + CJ.pad;
      for (let i = 0; i < NU; i++) { const u = i / (NU - 1), [Z, T1, B, wb, wm, w2] = [0, 1, 2, 3, 4, 5].map((c) => at1(u, c)), lo = Math.min(0.28, T1 - 0.02), X1 = [wb, wm, wm * 0.985, w2, w2 * 0.55, 0], Y1 = [lo, Math.min(0.55 * B + 0.15, B), B, T1 - (T1 > 0.6 ? 0.05 : 0), T1 - 0.01, T1], PX = [...X1, ...X1.slice(0, 5).reverse().map((a) => -a)], PY = [...Y1, ...Y1.slice(0, 5).reverse()];
        for (let j = 0; j < NV; j++) { const v = j / (NV - 1), x = v * C[10]; let q = 0; while (q < 9 && x > C[q + 1]) q++; const f = (x - C[q]) / (C[q + 1] - C[q]); ps.push(PX[q] + (PX[q + 1] - PX[q]) * f, PY[q] + (PY[q + 1] - PY[q]) * f, -Z); uv.push((x0 + v * (CJ.tv - 1) + 0.5) / AW, (CJ.pad + u * (CJ.tu - 1) + 0.5) / AH); if (i < NU - 1 && j < NV - 1) { const a = i * NV + j; ix.push(a, a + 1, a + NV, a + 1, a + NV + 1, a + NV); } } }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(ps, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(ix); return g; };
    const c3m = new T.ShaderMaterial({ side: T.DoubleSide, toneMapped: false, uniforms: { t: { value: cT }, camP: U.camP }, vertexShader: 'attribute vec3 tn; varying vec2 u; varying vec3 c, P; void main(){ u = uv; c = tn; vec4 w = instanceMatrix * vec4(position, 1.); P = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: `uniform sampler2D t; uniform vec3 camP; varying vec2 u; varying vec3 c, P;\n${HAZE}\nvoid main(){ vec3 a = texture2D(t, u).rgb; float l = dot(a, vec3(.33)); a *= mix(vec3(1.), c, smoothstep(.28, .62, l)); vec3 n = normalize(cross(dFdx(P), dFdy(P))); a += .05 * pow(abs(n.y), 6.) * (1. - l); gl_FragColor = vec4(haze(a, length(P - camP), .00115), 1.); }` });
    const c3s = new T.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -40, toneMapped: false, vertexShader: 'varying vec2 u; void main(){ u = uv * 2. - 1.; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 u; void main(){ vec2 d = smoothstep(vec2(1.), vec2(.45), abs(u)); gl_FragColor = vec4(.03, .035, .05, d.x * d.y * .6); }' });
    // 옆길 차: 높이 올라갔을 때만 보임
    { let q = 11; const rnd = () => (q = (q * 16807) % 2147483647) / 2147483647, K = ['wr', 'ws2', 'bs', 'wr:s', 'ws', 'bf', 'wr2', 'red', 'wr:g']; [-200, -100, 100, 200].forEach((X0) => [[3, -1], [-3, 1]].forEach(([dx, dir]) => { let z = rnd() * 50; while (z < ZL - 30) { const [n, tn] = K[Math.floor(rnd() * K.length)].split(':'); cars.push({ l: 9, x: X0 + dx, dir, sv: 7.5 + dx * 0.2, z0: z, n, tn, side: true }); z += 34 + rnd() * 60; } })); }
    const TY3 = { bus: 'bus', ws: 'suv', ws2: 'suv', bs: 'suv' }, TN3 = { red: [0.52, 0.1, 0.1], bs: [0.2, 0.21, 0.23], bf: [0.17, 0.18, 0.21] }, c3 = {}, m4 = new T.Matrix4();
    ['sedan', 'suv', 'bus'].forEach((k, i) => { const list = cars.filter((c) => (TY3[c.n] || 'sedan') === k), g = loft(CJ[k], i), tn = new Float32Array(list.length * 3); list.forEach((c) => { c.tint = TN3[c.n] || TINT[c.tn] || [1, 1, 1]; }); const tA = new T.InstancedBufferAttribute(tn, 3); g.setAttribute('tn', tA); const a = new T.InstancedMesh(g, c3m, list.length), h = new T.InstancedMesh(shG, c3s, list.length); a.frustumCulled = h.frustumCulled = false; a.renderOrder = 2; h.renderOrder = 1; scene.add(h, a); c3[k] = { list, a, h, tn: tA, w: k === 'bus' ? 1.75 : 1.3, l: k === 'bus' ? 6.1 : 2.9 }; });
    const roll = (t) => { const hi = cam.position.y > 72;
      // 오린 차는 찍힌 방향과 비슷하게 보일 때만, 그 밖에는 입체 차
      cars.forEach((c) => { c.z = ZA + (((c.z0 + c.dir * c.sv * t) % ZL) + ZL) % ZL; if (c.side) { c.d3 = (hi || cam.position.x < -80) && (Math.abs(c.x) < 150 || c.z < 125); return; } c.G.position.set(c.x, 0, c.z); tv.set(c.x, 1, c.z).sub(cam.position); const k = tv.length(), f = ss(0.955, 0.985, tv.dot(c.s.dir) / k), a = hi ? 0 : f * ss(24, 34, k); c.al.value = 1; c.G.visible = a > 0.5; c.d3 = !c.G.visible && (hi || k > 17); c.vis = c.d3 || c.G.visible ? 1 : 0; });
      for (const k in c3) { const o = c3[k]; let n = 0; o.list.forEach((c) => { if (!c.d3) return; m4.makeRotationY(c.dir > 0 ? Math.PI : 0).setPosition(c.x, 0, c.z); o.a.setMatrixAt(n, m4); m4.makeScale(o.w, 1, o.l).setPosition(c.x + 0.15, 0.06, c.z + 0.1); o.h.setMatrixAt(n, m4); o.tn.array.set(c.tint, n * 3); n++; }); o.a.count = o.h.count = n; o.a.instanceMatrix.needsUpdate = o.h.instanceMatrix.needsUpdate = o.tn.needsUpdate = true; }
      const on = cam.position.y < 40; plaza.forEach((a) => { a.G.visible = on; const d = drift(a.n, t); a.G.position.set(a.s.o.pos[0] + d.x, d.y, a.s.o.pos[2] + d.z); a.G.children[1].position.y = 0.19 - d.y; }); };
    // 끝점: 좌표 [x,y,z] / { s } 광장 물체 / { d } 드론 / { a } 안테나 / { lane, z } 그 자리에 가장 가까운 차. 차가 바뀔 때는 흐려졌다가 다음 차로 넘어갑니다
    const at = (e, t) => { if (Array.isArray(e)) return [e, 1]; if (e.d) return [[fp[e.d].x, fp[e.d].y, fp[e.d].z], fly[e.d].al.value]; if (e.a) { const S = SITE[e.a]; return [[S[0], S[1] + S[3] - (S[3] > 5 ? 0.35 : 0.7), S[2]], 1]; }
      if (e.s) { const s = sg[e.s], z = s.z; return [tv.set((e.p[0] / 960 - 1) * TX * z, (1 - e.p[1] / 540) * TY * z, -z).applyMatrix4(s.M).add(drift(e.s, t)).toArray(), 1]; } let b = null, bd = 1e9, b2 = 1e9; cars.forEach((c) => { if (c.l !== e.lane) return; const d = Math.abs(c.z - e.z); if (d < bd) { b2 = bd; bd = d; b = c; } else if (d < b2) b2 = d; }); return b ? [[b.x, b.n === 'bus' ? 3 : 1.5, b.z], (1 - ss(0.93, 1, bd / b2)) * (1 - ss(0.75 * (e.r || 30), e.r || 30, bd)) * ss(0.35, 0.75, b.vis), 1] : null; };
    data = { path, groups: scn.groups }; const pre = new T.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 6 }); scene.traverse((o) => { if (o.isMesh && ((o.isInstancedMesh && o.geometry.attributes.aKind) || o.material === ground)) o.layers.enable(1); });
    const paint = () => { R.clear(); cam.layers.set(1); scene.overrideMaterial = pre; R.render(scene, cam); scene.overrideMaterial = null; cam.layers.set(0); R.render(scene, cam); };
    api = { T, scene, cam, sky, sort, roll, hover, at, paint }; if (R.compile) R.compile(scene, cam); lastKey = '';
  };
  build().catch(fail);

  // ---- 카메라와 화면
  const resize = (w, h) => { W = w; H = h; D = Math.min(1.5, window.devicePixelRatio || 1); lc.width = Math.round(w * D); lc.height = Math.round(h * D); lastKey = '';
    bw = w; bh = h; bb = tall ? Math.min(h, Math.round(Math.max(0.66 * h, w * 0.8))) : h; /* bb: 휴대폰에서 장면의 중심이 되는 아래쪽 높이. 그 위로도 같은 장면을 이어 그립니다 */ const d = Math.min(1.5, window.devicePixelRatio || 1, Math.sqrt((small ? 6e5 : 2.3e6) / (bw * bh))) * [1, 0.8, 0.64, 0.5][low]; R.setPixelRatio(1); R.setSize(Math.round(bw * d), Math.round(bh * d), false);
    el.style.cssText += `;height:${bh}px;top:${h - bh}px;`; if (tall) stage.style.setProperty('--vt', `${Math.max(h * 0.16, h - bb, w < 500 ? 280 : 0)}px`); };
  // 화면이 초당 38장을 밑돌면 해상도를 한 단계씩 낮춥니다(PC 2단계, 휴대폰 3단계).
  const pace = (now) => { const d = now - prevT; prevT = now; if (d > 400 || low > (small ? 2 : 1) || !shown) return; seen++; if (d > 26) slow++; if (seen < 24) return; if (slow > 14) { low++; W = 0; } seen = slow = 0; };
  // 화면 비율이 달라도 꽉 채우고, 좁은 화면은 cx 쪽을 보여 줍니다. 장면 앞에 머물 때는 살짝 흔들리고 마우스를 따라 움직입니다.
  const at = (q) => { const P = data.path, x = Math.min(P.length - 1.001, Math.max(0, q / QMAX * (P.length - 1))), i = Math.floor(x), f = x - i; return P[i].map((a, j) => a + (P[i + 1][j] - a) * f); };
  const camera = (q, t) => { const { cam, T } = api, [px, py, pz, tx, ty, tz, zoom, cx] = at(q), far = Math.hypot(px - tx, py - ty, pz - tz), rest = Math.max(1 - ss(0.17, 0.23, q), win([0.385, 0.42, 0.585, 0.602], q), win([0.682, 0.69, 0.704, 0.712], q)), sway = still ? 0 : far * 0.0045 * rest; const go = q < 0.2 ? (1 - q / 0.2) ** 1.5 : 0, gs = tall ? 0 : win([0.66, 0.684, 0.712, 0.735], q); sx += (mx - sx) * 0.05; sy += (my - sy) * 0.05;
    cam.position.set(px, py, pz); cam.up.set(0, 1, 0); cam.updateMatrix(); cam.lookAt(tx, ty, tz); const r = new T.Vector3(1, 0, 0).applyQuaternion(cam.quaternion), a = sway * Math.sin(t * 0.42) + sx * far * 0.016 * rest, b = sway * 0.6 * Math.sin(t * 0.31 + 1) - sy * far * 0.01 * rest; cam.position.addScaledVector(r, a); cam.position.y += b; if (go) { const v = new T.Vector3(px - tx, py - ty, pz - tz).normalize(); cam.position.addScaledVector(v, 3.4 * go).addScaledVector(r, -1.5 * go); } cam.updateMatrix(); cam.lookAt(tx, ty, tz); cam.updateMatrix(); cam.updateMatrixWorld(true);
    let fy = TY / zoom * (1 + 0.14 * gs), fx = fy * bw / bb; if (fx > TX / zoom) { fx = TX / zoom; fy = fx * bb / bw; } const room = Math.max(0, TX / zoom - fx), sh = Math.max(-room, Math.min(room, cx * TX)) - 0.5 * fx * gs, n = Math.max(0.5, far * 0.006); cam.projectionMatrix.makePerspective((-fx + sh) * n, (fx + sh) * n, fy * (2 * bh / bb - 1) * n, -fy * n, n, 6000); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); };

  // ---- 통신선·라벨(끝점이 물체나 차선이면 그 물체를 따라감)
  const clip = (m, a) => [0, 1, 3].map((r) => m[r] * a[0] + m[4 + r] * a[1] + m[8 + r] * a[2] + m[12 + r]);
  const scr = (c) => [(c[0] / c[2] + 1) / 2 * bw, (1 - c[1] / c[2]) / 2 * bh + H - bh];
  const seg = (m, a, b) => { let p = clip(m, a), q = clip(m, b); const n = 1; if (p[2] < n && q[2] < n) return null; const cut = (o, i) => { const t = (n - o[2]) / (i[2] - o[2]); return o.map((x, k) => x + (i[k] - x) * t); }; if (p[2] < n) p = cut(p, q); if (q[2] < n) q = cut(q, p); return [...scr(p), ...scr(q)]; };
  const line = (x0, y0, x1, y1) => { c2.beginPath(); c2.moveTo(x0, y0); c2.lineTo(x1, y1); c2.stroke(); };
  const pill = (text, col, x, y, a) => {
    c2.globalAlpha = a; c2.font = `600 ${W > 1500 ? 14 : 12.5}px "Space Grotesk", Pretendard, "Noto Sans KR", sans-serif`;
    const w = c2.measureText(text).width + 34, h = W > 1500 ? 30 : 27, limit = !tall && Math.abs(y - H / 2) < 100 && W > 1180 ? W - 240 : W - (tall ? 8 : 16);
    if (tall && (x > W - 24 || x < -20 || y < (lastQ > 0.65 ? 110 : Math.max(H * 0.42, W < 500 ? 392 : 0)) || y > H - 8)) return;
    if (!tall && limit < W - 100 && x + w > limit) return; if (x + w > limit) { x = limit - w; y += 34; } if (y < 92) y = 92; if (tall) y = Math.min(y, H - 48);
    c2.fillStyle = 'rgba(6,10,20,.78)'; c2.strokeStyle = 'rgba(255,255,255,.26)'; c2.lineWidth = 1; c2.beginPath(); c2.roundRect ? c2.roundRect(x, y - h / 2, w, h, h / 2) : c2.rect(x, y - h / 2, w, h); c2.fill(); c2.stroke();
    c2.fillStyle = '#' + col; c2.beginPath(); c2.arc(x + 14, y, 3.2, 0, 7); c2.fill(); c2.fillStyle = '#fff'; c2.textBaseline = 'middle'; c2.fillText(text, x + 23, y + 1);
  };
  // 선마다 빛의 위치를 기억해 두고 조금씩 더합니다(시간×속도로 계산하면 선 길이가 변할 때 빛이 튀고, 오래 열어 둘수록 빨라짐)
  const flow = new WeakMap(); let flowT = 0, dirty = true;
  let lastQ = 0; const draw = (q, t, m) => { lastQ = q; const dt = Math.min(0.1, Math.max(0, t - flowT)); flowT = t;
    const any = data.groups.some((G) => win(G.q, q) >= 0.02); if (!any && !dirty) return; dirty = any; c2.setTransform(D, 0, 0, D, 0, 0); c2.clearRect(0, 0, W, H); if (!any) return; const k = Math.max(0.75, bb / 720); c2.lineCap = 'round';
    data.groups.forEach((G) => { const ga = win(G.q, q); if (ga < 0.02) return;
      const node = new Map(), mark = (e, col, al, hot) => { const key = JSON.stringify(e), o = node.get(key); if (!o || o.al < al) node.set(key, { e, col, al, hot: hot || (o && o.hot) }); };
      G.links.forEach((lk, li) => { const [a, b, col, lw, kind] = lk; const A1 = api.at(a, t), B1 = api.at(b, t); if (!A1 || !B1) return; const al = ga * A1[1] * B1[1]; if (al < 0.02) return; const s = seg(m, A1[0], B1[0]); if (!s) return; const [x0, y0, x1, y1] = s, dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1, w = Math.max(1.3, lw * k * 0.8), nx = -dy / L, ny = dx / L;
        c2.strokeStyle = c2.fillStyle = '#' + col; c2.setLineDash([]);
        // kind 'w': 기지국끼리 잇는 유선망(가는 점선), 'b': 한 점으로 모이는 빔, 그 밖: 오가는 두 줄(위로·아래로)
        if (kind === 'w') { c2.setLineDash([1.5, 6]); c2.lineDashOffset = -((t * 2) % 7.5); c2.lineWidth = 1.6; c2.globalAlpha = al * 0.75; line(x0, y0, x1, y1); c2.setLineDash([]); return; }
        const wedge = (h0, h1, o) => { c2.globalAlpha = al * o; c2.beginPath(); c2.moveTo(x0 + nx * h0, y0 + ny * h0); c2.lineTo(x1 + nx * h1, y1 + ny * h1); c2.lineTo(x1 - nx * h1, y1 - ny * h1); c2.lineTo(x0 - nx * h0, y0 - ny * h0); c2.fill(); };
        if (kind === 'b') { wedge(w * 4.6, w * 0.8, 0.16); wedge(w * 2, w * 0.5, 0.26); } else { c2.globalAlpha = al * 0.13; c2.lineWidth = w * 4.5; line(x0, y0, x1, y1); }
        const off = kind === 'b' ? 0 : Math.min(3, w * 0.95), run = (sgn, n, ph) => { const ox = nx * off * sgn, oy = ny * off * sgn; c2.strokeStyle = '#' + col; c2.globalAlpha = al * 0.62; c2.lineWidth = Math.max(1, w * 0.62); line(x0 + ox, y0 + oy, x1 + ox, y1 + oy);
          for (let i = 0; i < n; i++) { let f = (ph + i / n) % 1; const len = Math.min(0.16, 34 * k / L), g0 = Math.max(0, f - len), e = Math.min(1, f * 6, (1 - f) * 6 + 0.25); if (sgn < 0) { f = 1 - f; } const h = sgn < 0 ? Math.min(1, f + len) : g0; const X = (u) => [x0 + dx * u + ox, y0 + dy * u + oy], P = X(h), Q = X(f);
            c2.strokeStyle = '#' + col; c2.globalAlpha = al * 0.45 * e; c2.lineWidth = w * 2.6; line(...P, ...Q); c2.strokeStyle = '#fff'; c2.globalAlpha = al * 0.95 * e; c2.lineWidth = w * 0.95; line(...P, ...Q); } };
        const F = flow.get(lk) || { p: li * 0.23, n: Math.max(1, Math.min(3, Math.round(L / (150 * k)))) }; F.p = (F.p + dt * FLOW * k / Math.max(L, 90)) % 1; flow.set(lk, F); run(1, F.n, F.p); if (kind !== 'b') run(-1, Math.max(1, F.n - 1), (F.p + 0.5) % 1);
        mark(a, col, al); mark(b, col, al, kind === 'b'); });
      // 연결된 물체 표시: 차는 바닥 고리, 나머지는 빛나는 점
      node.forEach(({ e, col, al, hot }) => { const p = api.at(e, t); if (!p) return; const c = clip(m, p[0]); if (c[2] < 1) return; const [x, y] = scr(c); c2.strokeStyle = c2.fillStyle = '#' + col;
        if (p[2]) { const ring = (R, o, lw) => { c2.beginPath(); for (let i = 0; i <= 36; i++) { const g = i / 36 * 6.2832, q2 = clip(m, [p[0][0] + Math.cos(g) * R * 0.72, 0.12, p[0][2] + Math.sin(g) * R]); if (q2[2] < 1) return; const [a, b] = scr(q2); i ? c2.lineTo(a, b) : c2.moveTo(a, b); } c2.globalAlpha = o * 0.22; c2.fill(); c2.globalAlpha = o; c2.lineWidth = lw; c2.stroke(); }; const f = (t * 0.18) % 1; ring(3.2, al * 0.8, 1.4 * k); ring(hot ? 9 - 5.6 * f : 3.2 + 3.4 * f, al * (hot ? f : 1 - f) * 0.7, 1.2 * k); }
        const h = 7 * k; c2.globalAlpha = al * 0.28; c2.beginPath(); c2.arc(x, y, h, 0, 7); c2.fill(); c2.globalAlpha = al; c2.beginPath(); c2.arc(x, y, h * 0.42, 0, 7); c2.fill(); c2.fillStyle = '#fff'; c2.beginPath(); c2.arc(x, y, h * 0.2, 0, 7); c2.fill(); });
      const la = win(G.lq || G.q, q); if (la > 0.03) G.labels.forEach(([txt, col, a, dx, dy]) => { const e = api.at(a, t); if (!e || la * e[1] < 0.03) return; const c = clip(m, e[0]); if (c[2] < 1) return; const [x, y] = scr(c); if (x < 0 || x > W - 40 || y < 0 || y > H) return; pill(txt, col, x + dx * k * 0.9, y + dy * k * 0.9, la * e[1]); }); });
    c2.globalAlpha = 1;
  };

  return {
    ok: () => !failed,
    waiting: () => !failed && curP > 0.515 && !shown,
    calm: () => failed || shown,
    update(q, p, now, w, h) {
      if (failed) return; curP = p; const on = p > (tall ? 0.489 : 0.5); box.style.visibility = lc.style.visibility = on ? 'visible' : 'hidden'; if (!on || !api) return;
      const key = q.toFixed(5); if (key === lastKey && w === W && h === H && (still || (now - drawT < 30 && (low || touch)))) return;
      pace(now); if (w !== W || h !== H) resize(w, h); lastKey = key; drawT = now; const t = still ? 0.4 : now / 1000;
      try { camera(q, t); api.sky.position.copy(api.cam.position); api.roll(t); api.hover(q, t); api.sort(); api.paint(); const m = new api.T.Matrix4().multiplyMatrices(api.cam.projectionMatrix, api.cam.matrixWorldInverse); draw(q, t, m.elements); if (!shown) { shown = true; el.style.opacity = '1'; } } catch (e) { fail(e); }
    },
    destroy() { dead = true; window.removeEventListener('pointermove', move); el.remove(); if (R) R.dispose(); const x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); c2.setTransform(1, 0, 0, 1, 0, 0); c2.clearRect(0, 0, lc.width, lc.height); stage.style.removeProperty('--vt'); },
  };
}
