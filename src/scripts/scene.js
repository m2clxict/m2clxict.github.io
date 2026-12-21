// 3D 장면: 궤도 → 대기권 → 도시. stage.js 가 스크롤 진행도(0~1)를 넘겨 줍니다.
// 텍스처: public/textures (NASA 기반, three.js 예제 저장소, MIT)
export function buildScene(THREE, canvas, opts) {
  const T = THREE, U = opts.urls, reduced = !!opts.reduced;
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.outputEncoding = T.sRGBEncoding;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const camera = new T.PerspectiveCamera(32, 16 / 9, 0.004, 4000);
  const loader = new T.TextureLoader();
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const ltex = (u) => { const t = loader.load(u, () => { dirty = true; }); t.anisotropy = aniso; return t; };
  const d2r = Math.PI / 180;
  const V3 = (x, y, z) => new T.Vector3(x, y, z);
  const ll = (lat, lon, r) => { const ph = (lon + 180) * d2r, th = (90 - lat) * d2r; return V3(-Math.cos(ph) * Math.sin(th), Math.cos(th), Math.sin(ph) * Math.sin(th)).multiplyScalar(r || 1); };
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  let dirty = true, vw = 1, vh = 1;
  const Y = V3(0, 1, 0);
  const frame = (v) => { const e = new T.Vector3().crossVectors(Y, v).normalize(); const n = new T.Vector3().crossVectors(v, e).normalize(); return { e, n }; };

  // ---------- shared helpers ----------
  const labels = [];
  const mkLabel = (text, dot, dark) => {
    const c = document.createElement('canvas'), g = c.getContext('2d');
    const font = "600 26px 'Space Grotesk', 'Noto Sans KR', sans-serif";
    g.font = font; const w = Math.ceil(g.measureText(text).width) + 66, h = 52; c.width = w; c.height = h; g.font = font;
    const r = 26; g.beginPath(); g.moveTo(r, 1); g.arcTo(w - 1, 1, w - 1, h - 1, r); g.arcTo(w - 1, h - 1, 1, h - 1, r); g.arcTo(1, h - 1, 1, 1, r); g.arcTo(1, 1, w - 1, 1, r); g.closePath();
    g.fillStyle = dark ? 'rgba(8,12,26,0.72)' : 'rgba(255,255,255,0.95)'; g.fill();
    g.lineWidth = 2; g.strokeStyle = dark ? 'rgba(255,255,255,0.28)' : '#D5DAE3'; g.stroke();
    g.fillStyle = dot; g.beginPath(); g.arc(24, h / 2, 6, 0, Math.PI * 2); g.fill();
    g.fillStyle = dark ? '#FFFFFF' : '#0B0D12'; g.textBaseline = 'middle'; g.fillText(text, 40, h / 2 + 1);
    const tx = new T.CanvasTexture(c); tx.encoding = T.sRGBEncoding; tx.minFilter = T.LinearFilter; tx.generateMipmaps = false;
    const m = new T.SpriteMaterial({ map: tx, transparent: true, depthTest: false, depthWrite: false, sizeAttenuation: false, toneMapped: false });
    const s = new T.Sprite(m); s.center.set(-0.08, 0.5); s.renderOrder = 999; s.userData = { w, h }; labels.push(s); return s;
  };
  const sizeLabels = () => { const k = 2 * Math.tan(camera.fov * d2r / 2) / vh; labels.forEach((s) => s.scale.set(k * s.userData.w / 2, k * s.userData.h / 2, 1)); };
  const beamVS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
  const beamFS = 'uniform float t; uniform vec3 color; uniform float op; uniform float base; varying vec2 vUv; void main(){ float f = fract(vUv.y * 4.0 - t * 1.1); float band = smoothstep(0.0, 0.12, f) * (1.0 - smoothstep(0.12, 0.42, f)); float a = (base + 0.85 * band) * op; gl_FragColor = vec4(color * (1.0 + 0.6 * band), a); }';
  const beamMats = [];
  const beamMat = (hex, additive, base) => { const m = new T.ShaderMaterial({ uniforms: { t: { value: 0 }, color: { value: new T.Color(hex) }, op: { value: 1 }, base: { value: base == null ? 0.3 : base } }, vertexShader: beamVS, fragmentShader: beamFS, transparent: true, depthWrite: false, blending: additive ? T.AdditiveBlending : T.NormalBlending, toneMapped: false }); beamMats.push(m); return m; };
  const tubeGeo = new T.CylinderGeometry(1, 1, 1, 10, 1, true);
  const mkBeam = (mat, r) => { const m = new T.Mesh(tubeGeo, mat); m.userData.r = r; m.frustumCulled = false; return m; };
  const placeBeam = (m, a, b) => { const d = new T.Vector3().subVectors(b, a); const L = d.length(); m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(Y, d.normalize()); m.scale.set(m.userData.r, L, m.userData.r); };
  const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new T.CanvasTexture(c); })();

  // =====================================================================
  // SPACE
  // =====================================================================
  const space = new T.Scene();
  space.background = new T.Color(0x01030a);
  const sun = ll(-14, 96).normalize();
  const K = ll(37.24, 127.18); // Yongin, Korea
  const earthVS = 'varying vec2 vUv; varying vec3 vNw; varying vec3 vPw; void main(){ vUv = uv; vNw = normalize(mat3(modelMatrix) * normal); vec4 wp = modelMatrix * vec4(position, 1.0); vPw = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }';
  const earthFS = [
    'uniform sampler2D dayMap; uniform sampler2D nightMap; uniform sampler2D specMap; uniform vec3 sunDir;',
    'varying vec2 vUv; varying vec3 vNw; varying vec3 vPw;',
    'void main(){',
    ' vec3 N = normalize(vNw); vec3 L = normalize(sunDir); vec3 V = normalize(cameraPosition - vPw);',
    ' float ndl = dot(N, L);',
    ' vec3 day = pow(texture2D(dayMap, vUv).rgb, vec3(2.2));',
    ' vec3 night = pow(texture2D(nightMap, vUv).rgb, vec3(2.2)) * vec3(1.0, 0.72, 0.42) * 3.0;',
    ' float spec = texture2D(specMap, vUv).r;',
    ' float lit = smoothstep(-0.1, 0.3, ndl);',
    ' vec3 col = day * (0.015 + 1.35 * max(ndl, 0.0));',
    ' vec3 H = normalize(L + V);',
    ' col += vec3(1.0, 0.9, 0.75) * pow(max(dot(N, H), 0.0), 160.0) * spec * 0.16 * lit;',
    ' col += night * (1.0 - smoothstep(-0.22, 0.04, ndl));',
    ' float fres = pow(1.0 - max(dot(N, V), 0.0), 2.6);',
    ' col = mix(col, vec3(0.32, 0.58, 1.0) * (0.08 + 1.1 * max(ndl + 0.2, 0.0)), fres * 0.8);',
    ' gl_FragColor = vec4(col, 1.0);',
    ' #include <tonemapping_fragment>',
    ' #include <encodings_fragment>',
    '}'].join('\n');
  const earthMat = new T.ShaderMaterial({ uniforms: { dayMap: { value: ltex(U.day) }, nightMap: { value: ltex(U.night) }, specMap: { value: ltex(U.spec) }, sunDir: { value: sun } }, vertexShader: earthVS, fragmentShader: earthFS });
  const earth = new T.Mesh(new T.SphereGeometry(1, 192, 128), earthMat); space.add(earth);
  const cloudFS = [
    'uniform sampler2D map; uniform vec3 sunDir; varying vec2 vUv; varying vec3 vNw; varying vec3 vPw;',
    'void main(){ vec4 c = texture2D(map, vUv); float ndl = dot(normalize(vNw), normalize(sunDir));',
    ' vec3 col = vec3(1.0) * (0.02 + 1.15 * max(ndl, 0.0)); gl_FragColor = vec4(col, c.a * 0.92 * smoothstep(-0.35, 0.1, ndl));',
    ' #include <tonemapping_fragment>',
    ' #include <encodings_fragment>',
    '}'].join('\n');
  const clouds = new T.Mesh(new T.SphereGeometry(1.008, 160, 112), new T.ShaderMaterial({ uniforms: { map: { value: ltex(U.clouds) }, sunDir: { value: sun } }, vertexShader: earthVS, fragmentShader: cloudFS, transparent: true, depthWrite: false }));
  space.add(clouds);
  const atmVS = 'varying vec3 vN; varying vec3 vV; varying vec3 vNw; void main(){ vN = normalize(normalMatrix * normal); vNw = normalize(mat3(modelMatrix) * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }';
  const atmFS = 'uniform vec3 sunDir; varying vec3 vN; varying vec3 vV; varying vec3 vNw; void main(){ float d = dot(vN, vV); float i = pow(clamp(0.62 - d, 0.0, 2.0), 8.0) * 0.85; float lit = smoothstep(-0.35, 0.55, dot(vNw, normalize(sunDir))); vec3 c = mix(vec3(0.18, 0.35, 0.9), vec3(0.45, 0.72, 1.0), lit); gl_FragColor = vec4(c * i * (0.12 + 1.3 * lit), 1.0); }';
  const atm = new T.Mesh(new T.SphereGeometry(1.075, 128, 96), new T.ShaderMaterial({ uniforms: { sunDir: { value: sun } }, vertexShader: atmVS, fragmentShader: atmFS, side: T.BackSide, blending: T.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false }));
  space.add(atm);
  // stars
  { const N = 4200, pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { const u = rnd() * 2 - 1, a = rnd() * Math.PI * 2, s = Math.sqrt(1 - u * u); pos[i * 3] = 900 * s * Math.cos(a); pos[i * 3 + 1] = 900 * u; pos[i * 3 + 2] = 900 * s * Math.sin(a); const b = 0.35 + 0.65 * Math.pow(rnd(), 3), w = rnd(); col[i * 3] = b * (0.85 + 0.15 * w); col[i * 3 + 1] = b * 0.92; col[i * 3 + 2] = b * (1.0 - 0.1 * w); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('color', new T.BufferAttribute(col, 3));
    space.add(new T.Points(g, new T.PointsMaterial({ size: 1.7, sizeAttenuation: false, vertexColors: true, transparent: true, depthWrite: false, toneMapped: false }))); }
  const sunL = new T.DirectionalLight(0xffffff, 2.6); sunL.position.copy(sun).multiplyScalar(50); space.add(sunL);
  space.add(new T.AmbientLight(0x1a2640, 0.5));
  // env map for metals
  const pm = new T.PMREMGenerator(renderer);
  const envScene = new T.Scene();
  const heroDir = ll(20, 121);
  envScene.add(new T.Mesh(new T.SphereGeometry(10, 48, 24), new T.ShaderMaterial({ side: T.BackSide, uniforms: { sun: { value: sun }, ed: { value: heroDir.clone().negate() } },
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 sun; uniform vec3 ed; varying vec3 vD; void main(){ float e = smoothstep(0.1, 0.9, dot(vD, ed)); vec3 c = mix(vec3(0.004, 0.006, 0.015), vec3(0.3, 0.5, 0.85), e); float s = max(dot(vD, sun), 0.0); c += vec3(1.0, 0.95, 0.85) * (pow(s, 300.0) * 60.0 + pow(s, 8.0) * 0.5); gl_FragColor = vec4(c, 1.0); }' })));
  const env = pm.fromScene(envScene, 0.02).texture;
  // hero satellite
  const canvasTex = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.anisotropy = aniso; return t; };
  const pvTex = canvasTex(1024, 512, (g, w, h) => {
    g.fillStyle = '#0a1430'; g.fillRect(0, 0, w, h);
    const cx = 16, cy = 8, cw = w / cx, chh = h / cy;
    for (let i = 0; i < cx; i++) for (let j = 0; j < cy; j++) { const gr = g.createLinearGradient(i * cw, j * chh, (i + 1) * cw, (j + 1) * chh); gr.addColorStop(0, '#1b3a86'); gr.addColorStop(1, '#0c1f55'); g.fillStyle = gr; g.fillRect(i * cw + 3, j * chh + 3, cw - 6, chh - 6); g.strokeStyle = 'rgba(160,180,215,0.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(i * cw + 3, j * chh + chh / 2); g.lineTo((i + 1) * cw - 3, j * chh + chh / 2); g.stroke(); }
    g.strokeStyle = '#a9b4c6'; g.lineWidth = 4; g.strokeRect(2, 2, w - 4, h - 4);
  });
  pvTex.encoding = T.sRGBEncoding;
  const foilTex = canvasTex(512, 512, (g, w, h) => { g.fillStyle = '#808080'; g.fillRect(0, 0, w, h); for (let i = 0; i < 260; i++) { const v = Math.floor(112 + rnd() * 40); g.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')'; g.beginPath(); const x = rnd() * w, y = rnd() * h; g.moveTo(x, y); for (let k = 0; k < 4; k++) g.lineTo(x + (rnd() - 0.5) * 70, y + (rnd() - 0.5) * 70); g.closePath(); g.fill(); } });
  const gold = new T.MeshStandardMaterial({ color: 0xd6aa4c, metalness: 1.0, roughness: 0.3, bumpMap: foilTex, bumpScale: 0.0018, envMap: env, envMapIntensity: 1.4 });
  const silver = new T.MeshStandardMaterial({ color: 0xdfe3ea, metalness: 0.95, roughness: 0.22, envMap: env, envMapIntensity: 1.2 });
  const whiteM = new T.MeshStandardMaterial({ color: 0xf1f1f1, metalness: 0.05, roughness: 0.45, envMap: env, envMapIntensity: 0.8 });
  const pvM = new T.MeshStandardMaterial({ map: pvTex, metalness: 0.55, roughness: 0.25, envMap: env, envMapIntensity: 1.3 });
  const darkM = new T.MeshStandardMaterial({ color: 0x222831, metalness: 0.6, roughness: 0.5, envMap: env });
  const mkSat = () => {
    const g = new T.Group();
    const bus = new T.Mesh(new T.BoxGeometry(1, 1, 1.4), gold); g.add(bus);
    const deck = new T.Mesh(new T.CylinderGeometry(0.42, 0.42, 0.22, 40), silver); deck.position.set(0, 0.61, 0); g.add(deck);
    const pts = []; for (let i = 0; i <= 24; i++) { const r = 0.62 * i / 24; pts.push(new T.Vector2(r, r * r * 0.55)); }
    const dish = new T.Mesh(new T.LatheGeometry(pts, 48), new T.MeshStandardMaterial({ color: 0xf4f4f4, metalness: 0.1, roughness: 0.35, side: T.DoubleSide, envMap: env })); dish.rotation.x = Math.PI; dish.position.set(0, -0.62, 0.25); g.add(dish);
    const feed = new T.Mesh(new T.CylinderGeometry(0.03, 0.03, 0.42, 12), darkM); feed.position.set(0, -0.82, 0.25); g.add(feed);
    const horn = new T.Mesh(new T.CylinderGeometry(0.16, 0.22, 0.3, 24), silver); horn.position.set(0.3, 0.55, -0.5); g.add(horn);
    const ant = new T.Mesh(new T.CylinderGeometry(0.015, 0.015, 0.9, 8), silver); ant.position.set(-0.3, 0.95, 0.4); g.add(ant);
    [-1, 1].forEach((s) => {
      const yoke = new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 0.9, 12), silver); yoke.rotation.z = Math.PI / 2; yoke.position.set(s * 0.95, 0, 0); g.add(yoke);
      for (let k = 0; k < 3; k++) { const p = new T.Mesh(new T.BoxGeometry(1.25, 0.035, 1.0), [silver, silver, pvM, darkM, silver, silver]); p.position.set(s * (1.45 + 0.65 + k * 1.32), 0, 0); g.add(p); }
      const rail = new T.Mesh(new T.BoxGeometry(3.95, 0.05, 0.05), silver); rail.position.set(s * (1.45 + 0.02 + 1.97), -0.02, 0); g.add(rail);
    });
    return g;
  };
  const hero = mkSat(); hero.scale.setScalar(0.04); space.add(hero);
  // constellation
  const NP = 6, NS = 14, rO = 1.09, inc = 53 * d2r, NT = NP * NS;
  const satPos = []; for (let i = 0; i < NT; i++) satPos.push(new T.Vector3());
  const updSats = (t) => { for (let i = 0; i < NP; i++) { const raan = i * Math.PI / NP * 2 + 0.3; for (let j = 0; j < NS; j++) { const a = j * Math.PI * 2 / NS + i * Math.PI / NS + t * 0.035; const x = Math.cos(a) * rO, y0 = Math.sin(a) * rO; const y = y0 * Math.cos(inc), z = y0 * Math.sin(inc); satPos[i * NS + j].set(x * Math.cos(raan) + z * Math.sin(raan), y, -x * Math.sin(raan) + z * Math.cos(raan)); } } };
  const miniGeo = new T.BoxGeometry(0.007, 0.0035, 0.0035);
  const minis = new T.InstancedMesh(miniGeo, new T.MeshBasicMaterial({ color: 0xffffff }), NT); space.add(minis);
  const satGlowGeo = new T.BufferGeometry(); const sgp = new Float32Array(NT * 3); satGlowGeo.setAttribute('position', new T.BufferAttribute(sgp, 3));
  const satGlowMat = new T.PointsMaterial({ size: 12, sizeAttenuation: false, map: glowTex, color: 0x9fb8ff, transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false });
  const satGlow = new T.Points(satGlowGeo, satGlowMat); satGlow.frustumCulled = false; space.add(satGlow);
  const ringMat = new T.LineBasicMaterial({ color: 0x7f9bff, transparent: true, opacity: 0.25, depthWrite: false, toneMapped: false });
  const rings = new T.Group(); space.add(rings);
  for (let i = 0; i < NP; i++) { const raan = i * Math.PI / NP * 2 + 0.3, ps = []; for (let k = 0; k <= 160; k++) { const a = k / 160 * Math.PI * 2, x = Math.cos(a) * rO, y0 = Math.sin(a) * rO, y = y0 * Math.cos(inc), z = y0 * Math.sin(inc); ps.push(V3(x * Math.cos(raan) + z * Math.sin(raan), y, -x * Math.sin(raan) + z * Math.cos(raan))); } rings.add(new T.Line(new T.BufferGeometry().setFromPoints(ps), ringMat)); }
  const islGeo = new T.BufferGeometry(); const islP = new Float32Array(NT * 2 * 2 * 3); islGeo.setAttribute('position', new T.BufferAttribute(islP, 3));
  const islMat = new T.LineBasicMaterial({ color: 0x7f9bff, transparent: true, opacity: 0.6, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false });
  const isl = new T.LineSegments(islGeo, islMat); isl.frustumCulled = false; space.add(isl);
  const gwMarker = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: 0xff4a5a, transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false })); gwMarker.position.copy(K).multiplyScalar(1.003); gwMarker.scale.setScalar(0.05); space.add(gwMarker);
  const downMat = beamMat(0x8fb0ff, true, 0.22);
  const downs = []; for (let i = 0; i < 5; i++) { const b = mkBeam(downMat, 0.0028); space.add(b); downs.push(b); }
  const lbSat = mkLabel('LEO CONSTELLATION · ISL', '#7f9bff', true); space.add(lbSat);
  const lbGw = mkLabel('NTN-GW · YONGIN, KOREA', '#ff4a5a', true); space.add(lbGw);
  lbGw.position.copy(K).multiplyScalar(1.004);

  // =====================================================================
  // CITY — digital-twin boulevard
  // =====================================================================
  const city = new T.Scene();
  const skyC = 0xe9eff7;
  city.background = new T.Color(skyC);
  city.fog = new T.Fog(skyC, 160, 560);
  const skyMat = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec3 vD; void main(){ vec3 c = mix(vec3(0.93, 0.95, 0.98), vec3(0.62, 0.76, 0.95), smoothstep(0.0, 0.6, vD.y)); gl_FragColor = vec4(c, 1.0);\n#include <tonemapping_fragment>\n#include <encodings_fragment>\n}' });
  const skyDome = new T.Mesh(new T.SphereGeometry(1500, 32, 16), skyMat); city.add(skyDome);
  const cenv = (() => { const sc = new T.Scene(); sc.add(new T.Mesh(new T.SphereGeometry(10, 32, 16), new T.ShaderMaterial({ side: T.BackSide, vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec3 vD; void main(){ vec3 c = mix(vec3(0.82, 0.85, 0.9), vec3(0.75, 0.86, 1.0), smoothstep(-0.1, 0.6, vD.y)); gl_FragColor = vec4(c * 1.1, 1.0); }' }))); return pm.fromScene(sc, 0.03).texture; })();
  city.add(new T.HemisphereLight(0xffffff, 0xd6dde8, 0.62));
  const cdir = new T.DirectionalLight(0xfff6ea, 2.3); cdir.position.set(110, 170, 40); cdir.castShadow = true; cdir.shadow.mapSize.set(2048, 2048);
  Object.assign(cdir.shadow.camera, { left: -130, right: 130, top: 130, bottom: -130, near: 20, far: 500 }); cdir.shadow.bias = -0.0004; cdir.shadow.normalBias = 0.04; city.add(cdir);
  const ground = new T.Mesh(new T.PlaneGeometry(2400, 2400), new T.MeshStandardMaterial({ color: 0xedf0f4, roughness: 1 })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; city.add(ground);
  const roadM = new T.MeshStandardMaterial({ color: 0xc9d0da, roughness: 0.95 });
  const P = 16, NB = 6, AVX = 8, AVW = 13;
  const addRoad = (x, z, w, d, y) => { const m = new T.Mesh(new T.PlaneGeometry(w, d), roadM); m.rotation.x = -Math.PI / 2; m.position.set(x, y || 0.02, z); m.receiveShadow = true; city.add(m); };
  for (let k = -NB; k < NB; k++) { const c = k * P + P / 2; if (c !== AVX) addRoad(c, 0, 4.2, 2 * NB * P + 60); addRoad(0, c, 2 * NB * P + 60, 4.2, 0.021); }
  addRoad(AVX, 0, AVW, 2 * NB * P + 60, 0.022);
  { const inst = []; for (let k = -NB; k < NB; k++) { const c = k * P + P / 2; for (let s2 = -NB * P - 20; s2 < NB * P + 20; s2 += 4) { if (c !== AVX) inst.push([c, s2, 0, 0.14, 1.6]); inst.push([s2, c, 1, 0.14, 1.6]); } }
    for (let s2 = -NB * P - 20; s2 < NB * P + 20; s2 += 4) { [-3.1, 0, 3.1].forEach((dx) => inst.push([AVX + dx, s2, 0, dx === 0 ? 0.22 : 0.14, dx === 0 ? 3.6 : 1.8])); }
    for (let k = -NB; k < NB; k++) { const c = k * P + P / 2; for (let q = -5; q <= 5; q++) { inst.push([AVX + q * 1.1, c - 3.2, 0, 0.6, 1.6]); inst.push([AVX + q * 1.1, c + 3.2, 0, 0.6, 1.6]); } }
    const dm = new T.InstancedMesh(new T.PlaneGeometry(1, 1), new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 }), inst.length); const o = new T.Object3D(); dm.receiveShadow = true;
    inst.forEach((d, i) => { o.position.set(d[0], 0.035, d[1]); o.rotation.set(-Math.PI / 2, 0, d[2] ? Math.PI / 2 : 0); o.scale.set(d[3], d[4], 1); o.updateMatrix(); dm.setMatrixAt(i, o.matrix); }); city.add(dm); }
  const lots = [];
  for (let i = -NB; i < NB; i++) for (let j = -NB; j < NB; j++) {
    const bx = i * P, bz = j * P, dist = Math.hypot(bx - AVX, bz);
    for (let a2 = 0; a2 < 2; a2++) for (let b2 = 0; b2 < 2; b2++) {
      const x = bx - 3 + a2 * 6, z = bz - 3 + b2 * 6; if (Math.abs(x - AVX) < 7.5) continue; if (rnd() < 0.06) continue;
      const fall = Math.max(0.3, 1 - dist / 120); const front = Math.abs(x - AVX) < 12 ? 1.25 : 1; const h = 4 + Math.pow(rnd(), 1.5) * 34 * fall * front;
      lots.push({ x, z, w: 4.6 + rnd() * 0.8, d: 4.6 + rnd() * 0.8, h, glass: rnd() < 0.45 });
    } }
  const facade = (m, wall, glass) => { m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvec4 wpp = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\nwpp = instanceMatrix * wpp;\n#endif\nwpp = modelMatrix * wpp; vWP = wpp.xyz; vWN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN;').replace('#include <color_fragment>', '#include <color_fragment>\nfloat side = 1.0 - step(0.6, abs(vWN.y));\nfloat uu = abs(vWN.x) > 0.5 ? vWP.z : vWP.x;\nfloat fu = fract(uu / 1.5), fv = fract(vWP.y / 3.0);\nfloat win = step(0.14, fu) * step(fu, 0.86) * step(0.28, fv) * step(fv, 0.86) * step(2.2, vWP.y) * side;\ndiffuseColor.rgb = mix(vec3(' + wall + '), vec3(' + glass + '), win);\ndiffuseColor.rgb *= mix(0.78, 1.0, smoothstep(0.0, 7.0, vWP.y) * side + (1.0 - side));\n').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.12, win);');
    }; return m; };
  const wallA = '0.955, 0.962, 0.975', wallB = '0.90, 0.92, 0.95';
  const bmA = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), facade(new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, envMap: cenv, envMapIntensity: 0.6 }), wallA, '0.70, 0.78, 0.88'), lots.length);
  const bmB = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), facade(new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0.15, envMap: cenv, envMapIntensity: 1.0 }), wallB, '0.56, 0.68, 0.84'), lots.length);
  [bmA, bmB].forEach((m) => { m.castShadow = true; m.receiveShadow = true; m.count = 0; city.add(m); });
  { const o = new T.Object3D(); lots.forEach((l) => { const m = l.glass ? bmB : bmA; o.position.set(l.x, l.h / 2, l.z); o.scale.set(l.w, l.h, l.d); o.updateMatrix(); m.setMatrixAt(m.count++, o.matrix); }); }
  { const ep = []; lots.forEach((l) => { const x0 = l.x - l.w / 2, x1 = l.x + l.w / 2, z0 = l.z - l.d / 2, z1 = l.z + l.d / 2, y1 = l.h + 0.01; ep.push(x0, y1, z0, x1, y1, z0, x0, y1, z1, x1, y1, z1, x0, y1, z0, x0, y1, z1, x1, y1, z0, x1, y1, z1); });
    const eg = new T.BufferGeometry(); eg.setAttribute('position', new T.Float32BufferAttribute(ep, 3)); city.add(new T.LineSegments(eg, new T.LineBasicMaterial({ color: 0xaab4c3, transparent: true, opacity: 0.7 }))); }
  // trees along the boulevard
  { const tr = []; for (let z = -92; z <= 92; z += 7) { if (Math.abs(((z % P) + P) % P - P / 2) < 3.5) continue; tr.push([AVX - AVW / 2 - 1.6, z]); if (!(z > -22 && z < -6)) tr.push([AVX + AVW / 2 + 1.6, z]); }
    const tm = new T.InstancedMesh(new T.IcosahedronGeometry(1.5, 1), new T.MeshStandardMaterial({ color: 0x9cc7a4, roughness: 0.9, flatShading: true }), tr.length);
    const tk = new T.InstancedMesh(new T.CylinderGeometry(0.12, 0.16, 2.2, 6), new T.MeshStandardMaterial({ color: 0x8a7a68, roughness: 0.9 }), tr.length);
    const o = new T.Object3D(); tr.forEach((p, i) => { const s3 = 0.85 + rnd() * 0.35; o.position.set(p[0], 2.9 * s3, p[1]); o.scale.set(s3, s3 * 1.15, s3); o.rotation.set(0, rnd() * 6, 0); o.updateMatrix(); tm.setMatrixAt(i, o.matrix); o.position.set(p[0], 1.1, p[1]); o.scale.set(1, 1, 1); o.updateMatrix(); tk.setMatrixAt(i, o.matrix); });
    [tm, tk].forEach((m) => { m.castShadow = true; m.receiveShadow = true; city.add(m); }); }
  // access points on rooftops along the boulevard
  const front = lots.filter((l) => Math.abs(l.x - AVX) < 13 && Math.abs(l.z) < 58 && l.h > 7).sort((a2, b2) => a2.z - b2.z);
  const roofAP = front.filter((l, i) => i % 2 === 0).slice(0, 14);
  const blueM = new T.MeshStandardMaterial({ color: 0x2a46ff, emissive: 0x2a46ff, emissiveIntensity: 0.7, roughness: 0.4 });
  const mastM = new T.MeshStandardMaterial({ color: 0x4a5262, roughness: 0.5, metalness: 0.5, envMap: cenv });
  const aps = roofAP.map((l) => { const g = new T.Group(); const m = new T.Mesh(new T.CylinderGeometry(0.1, 0.14, 2.6, 10), mastM); m.position.y = 1.3; g.add(m); const h = new T.Mesh(new T.BoxGeometry(0.55, 1.1, 0.25), blueM); h.position.y = 2.7; h.rotation.y = l.x < AVX ? Math.PI / 2 : -Math.PI / 2; g.add(h); g.position.set(l.x + (l.x < AVX ? 1.6 : -1.6), l.h, l.z); g.traverse((o) => { o.castShadow = true; }); city.add(g); return V3(g.position.x, l.h + 2.9, l.z); });
  // cars
  const carMs = [0xffffff, 0xe7eaef, 0x2c323c, 0xb9c0cb, 0xffffff].map((c) => new T.MeshStandardMaterial({ color: c, roughness: 0.3, metalness: 0.35, envMap: cenv, envMapIntensity: 1.0 }));
  const carHlM = new T.MeshStandardMaterial({ color: 0x2f4cff, roughness: 0.28, metalness: 0.35, envMap: cenv });
  const glassM = new T.MeshStandardMaterial({ color: 0x18202e, roughness: 0.1, metalness: 0.6, envMap: cenv, envMapIntensity: 1.2 });
  const wheelM = new T.MeshStandardMaterial({ color: 0x15171b, roughness: 0.8 });
  const carGeo = new T.BoxGeometry(1.9, 0.7, 4.3), cabGeo = new T.BoxGeometry(1.66, 0.6, 2.3), whGeo = new T.CylinderGeometry(0.34, 0.34, 0.26, 14);
  const mkCar = (mat) => { const g = new T.Group(); const b = new T.Mesh(carGeo, mat); b.position.y = 0.64; g.add(b); const c = new T.Mesh(cabGeo, glassM); c.position.set(0, 1.26, -0.25); g.add(c);
    [[-0.95, 1.35], [0.95, 1.35], [-0.95, -1.35], [0.95, -1.35]].forEach((p) => { const w = new T.Mesh(whGeo, wheelM); w.rotation.z = Math.PI / 2; w.position.set(p[0], 0.34, p[1]); g.add(w); });
    g.traverse((o) => { o.castShadow = true; }); city.add(g); return g; };
  const platoon = [mkCar(carHlM), mkCar(carHlM), mkCar(carHlM)];
  const traffic = [];
  [[AVX + 4.4, 1], [AVX - 1.9, -1], [AVX - 4.4, -1], [AVX + 4.4, 1], [AVX - 1.9, -1], [AVX - 4.4, -1], [AVX + 4.4, 1], [AVX - 1.9, -1]].forEach((ln, k) => traffic.push({ g: mkCar(carMs[k % carMs.length]), axis: 0, lane: ln[0], dir: ln[1], off: rnd() * 200, v: 5 + rnd() * 3 }));
  for (let k = 0; k < 14; k++) { const road = (Math.floor(rnd() * 10) - 5) * P + P / 2, dir = rnd() < 0.5 ? 1 : -1; traffic.push({ g: mkCar(carMs[k % carMs.length]), axis: 1, lane: road + dir * 1.05, dir, off: rnd() * 200, v: 5 + rnd() * 4 }); }
  const roadPos = (c, t) => { const L = 2 * NB * P + 40; const s2 = (((c.off + t * c.v) % L) + L) % L - L / 2; return c.axis ? V3(s2 * c.dir, 0, c.lane) : V3(c.lane, 0, s2 * c.dir); };
  // beams
  const focusMat = beamMat(0x2340ff, false, 0.34), dimMat = beamMat(0x5d74ff, false, 0.14), v2xMat = beamMat(0xff2d3f, false, 0.55);
  const fBeams = []; for (let i = 0; i < 5; i++) { const b = mkBeam(focusMat, 0.085); city.add(b); fBeams.push(b); }
  const dBeams = traffic.map(() => { const b = mkBeam(dimMat, 0.06); city.add(b); return b; });
  const vBeams = [mkBeam(v2xMat, 0.1), mkBeam(v2xMat, 0.1)]; vBeams.forEach((b) => city.add(b));
  const focusRing = new T.Mesh(new T.RingGeometry(2.0, 2.45, 56), new T.MeshBasicMaterial({ color: 0xff2d3f, transparent: true, depthWrite: false, side: T.DoubleSide, toneMapped: false })); focusRing.rotation.x = -Math.PI / 2; city.add(focusRing);
  const focusDisk = new T.Mesh(new T.CircleGeometry(1.9, 48), new T.MeshBasicMaterial({ color: 0xff2d3f, transparent: true, opacity: 0.18, depthWrite: false, toneMapped: false })); focusDisk.rotation.x = -Math.PI / 2; city.add(focusDisk);
  const focusGlow = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: 0xff3a4c, transparent: true, depthWrite: false, toneMapped: false })); focusGlow.scale.setScalar(3.4); city.add(focusGlow);
  // drone over the boulevard
  const drone = new T.Group(); const rotors = [];
  { const dk = new T.MeshStandardMaterial({ color: 0x23272f, roughness: 0.35, metalness: 0.6, envMap: cenv }); const body = new T.Mesh(new T.BoxGeometry(0.9, 0.3, 1.1), dk); drone.add(body);
    [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach((p) => { const arm = new T.Mesh(new T.BoxGeometry(0.1, 0.08, 1.5), dk); arm.position.set(p[0] * 0.42, 0.05, p[1] * 0.42); arm.rotation.y = Math.atan2(p[0], p[1]); drone.add(arm); const hub = new T.Mesh(new T.CylinderGeometry(0.1, 0.1, 0.16, 10), dk); hub.position.set(p[0] * 0.82, 0.12, p[1] * 0.82); drone.add(hub); const rot = new T.Mesh(new T.CircleGeometry(0.55, 24), new T.MeshBasicMaterial({ color: 0x8ea3c7, transparent: true, opacity: 0.4, side: T.DoubleSide, depthWrite: false })); rot.rotation.x = -Math.PI / 2; rot.position.set(p[0] * 0.82, 0.21, p[1] * 0.82); drone.add(rot); rotors.push(rot); });
    drone.traverse((o) => { o.castShadow = true; }); drone.scale.setScalar(1.6); city.add(drone); }
  const droneBase = V3(AVX + 1.5, 15, 14);
  const upMat = beamMat(0x5a78ff, false, 0.2); const upBeam = mkBeam(upMat, 0.12); city.add(upBeam);
  const daMat = beamMat(0x2340ff, false, 0.32); const daBeam = mkBeam(daMat, 0.08); city.add(daBeam);
  // MEC + XR user on the east sidewalk
  const xrPos = V3(AVX + AVW / 2 + 2.2, 0, -14);
  const mecLot = lots.filter((l) => l.x > AVX && Math.abs(l.x - AVX) < 13 && l.h > 6).sort((a2, b2) => Math.abs(a2.z + 14) - Math.abs(b2.z + 14))[0];
  const mecPos = V3(mecLot.x - 1.2, mecLot.h, mecLot.z);
  const mecM = new T.MeshStandardMaterial({ color: 0x2b3240, roughness: 0.45, metalness: 0.4, envMap: cenv });
  const ledM = new T.MeshBasicMaterial({ color: 0x3a5bff, toneMapped: false });
  const mec = new T.Group(); [0, 1].forEach((k) => { const r = new T.Mesh(new T.BoxGeometry(0.9, 1.7, 1.2), mecM); r.position.set(0, 0.85, k * 1.35 - 0.65); mec.add(r); const led = new T.Mesh(new T.BoxGeometry(0.02, 0.06, 0.9), ledM); led.position.set(-0.46, 1.3, k * 1.35 - 0.65); mec.add(led); }); mec.position.copy(mecPos); mec.traverse((o) => { o.castShadow = true; }); city.add(mec);
  const person = new T.Group(); { const pw = new T.MeshStandardMaterial({ color: 0x1d2230, roughness: 0.6 }); const sk = new T.MeshStandardMaterial({ color: 0xe9d3c2, roughness: 0.7 }); const jk = new T.MeshStandardMaterial({ color: 0x2b3550, roughness: 0.65 }); const body = new T.Mesh(new T.CylinderGeometry(0.27, 0.22, 0.95, 16), jk); [-1, 1].forEach((sd) => { const arm = new T.Mesh(new T.CylinderGeometry(0.075, 0.065, 0.8, 10), jk); arm.position.set(sd * 0.34, 1.12, 0.08); arm.rotation.x = -0.35; person.add(arm); }); body.position.y = 1.12; person.add(body); const legs = new T.Mesh(new T.CylinderGeometry(0.22, 0.17, 0.66, 12), pw); legs.position.y = 0.33; person.add(legs); const head = new T.Mesh(new T.SphereGeometry(0.2, 20, 14), sk); head.position.y = 1.8; person.add(head); const hs = new T.Mesh(new T.BoxGeometry(0.36, 0.15, 0.18), new T.MeshStandardMaterial({ color: 0x1f3bff, emissive: 0x1f3bff, emissiveIntensity: 0.6, metalness: 0.3, roughness: 0.3 })); hs.position.set(0, 1.82, 0.16); person.add(hs); person.traverse((o) => { o.castShadow = true; }); }
  person.position.copy(xrPos); person.rotation.y = -Math.PI / 2; city.add(person);
  const holo = (() => { const g = new T.TorusKnotGeometry(0.34, 0.11, 220, 18, 2, 3); const p = g.attributes.position; const n = p.count, a3 = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a3[i * 3] = p.getX(i) + (rnd() - 0.5) * 0.05; a3[i * 3 + 1] = p.getY(i) + (rnd() - 0.5) * 0.05; a3[i * 3 + 2] = p.getZ(i) + (rnd() - 0.5) * 0.05; } const bg = new T.BufferGeometry(); bg.setAttribute('position', new T.BufferAttribute(a3, 3)); return new T.Points(bg, new T.PointsMaterial({ color: 0x2340ff, size: 0.035, transparent: true, opacity: 0.95, toneMapped: false })); })();
  holo.position.set(xrPos.x - 1.25, 1.75, xrPos.z - 0.2); city.add(holo);
  const xrMat = beamMat(0x2340ff, false, 0.3); const xrBeam = mkBeam(xrMat, 0.035); city.add(xrBeam);
  const xrHead = V3(xrPos.x, 1.85, xrPos.z);
  const mecTop = V3(mecPos.x - 0.5, mecPos.y + 1.3, mecPos.z);
  const lAP = mkLabel('CELL-FREE AP', '#1f3bff'), lFocus = mkLabel('BEAM FOCUS · ZERO-INTERFERENCE', '#ff2d3f'), lV2X = mkLabel('C-V2X PLATOON', '#ff2d3f'), lUAV = mkLabel('UAV · U2X', '#1f3bff'), lUp = mkLabel('NTN UPLINK → LEO', '#1f3bff'), lMEC = mkLabel('MEC SERVER', '#0B0D12'), lXR = mkLabel('XR · 3D POINT CLOUD', '#1f3bff');
  [lAP, lFocus, lV2X, lUAV, lUp, lMEC, lXR].forEach((s3) => city.add(s3));

  // =====================================================================
  // CAMERA PATHS
  // =====================================================================
  const lerpV = (a, b, t) => a.clone().lerp(b, t);
  const f0 = frame(heroDir), f1d = ll(28, 131), f1 = frame(f1d), fK = frame(K);
  let narrow = false;
  const mkS = (nw) => nw ? [
    { p: 0.0, pos: heroDir.clone().multiplyScalar(2.75).addScaledVector(f0.n, -1.05).addScaledVector(f0.e, 0.15), tgt: heroDir.clone().multiplyScalar(0.9).addScaledVector(f0.n, 0.62).addScaledVector(f0.e, -0.12), up: f0.n.clone().multiplyScalar(Math.cos(0.25)).addScaledVector(f0.e, Math.sin(0.25)) },
    { p: 0.12, pos: heroDir.clone().multiplyScalar(3.1).addScaledVector(f0.n, -0.9), tgt: heroDir.clone().multiplyScalar(0.8).addScaledVector(f0.n, 0.55), up: f0.n.clone() },
    { p: 0.24, pos: f1d.clone().multiplyScalar(5.4), tgt: f1.n.clone().multiplyScalar(0.62), up: f1.n.clone() },
    { p: 0.38, pos: f1d.clone().multiplyScalar(5.0).addScaledVector(f1.e, 0.25), tgt: f1.n.clone().multiplyScalar(0.55), up: f1.n.clone() },
    { p: 0.505, pos: K.clone().multiplyScalar(1.09).addScaledVector(fK.n, -0.06), tgt: K.clone().multiplyScalar(0.99).addScaledVector(fK.n, 0.03), up: fK.n.clone() },
  ] : [
    { p: 0.0, pos: heroDir.clone().multiplyScalar(1.82).addScaledVector(f0.n, -0.6).addScaledVector(f0.e, 0.32), tgt: heroDir.clone().multiplyScalar(0.92).addScaledVector(f0.n, 0.78).addScaledVector(f0.e, -0.6), up: f0.n.clone().multiplyScalar(Math.cos(0.42)).addScaledVector(f0.e, Math.sin(0.42)) },
    { p: 0.12, pos: heroDir.clone().multiplyScalar(2.2).addScaledVector(f0.n, -0.55).addScaledVector(f0.e, 0.2), tgt: heroDir.clone().multiplyScalar(0.8).addScaledVector(f0.n, 0.7).addScaledVector(f0.e, -0.5), up: f0.n.clone().multiplyScalar(Math.cos(0.3)).addScaledVector(f0.e, Math.sin(0.3)) },
    { p: 0.24, pos: f1d.clone().multiplyScalar(3.9), tgt: f1.e.clone().multiplyScalar(-0.95).addScaledVector(f1.n, 0.05), up: f1.n.clone() },
    { p: 0.38, pos: f1d.clone().multiplyScalar(3.6).addScaledVector(f1.e, 0.25), tgt: f1.e.clone().multiplyScalar(-0.8), up: f1.n.clone() },
    { p: 0.505, pos: K.clone().multiplyScalar(1.09).addScaledVector(fK.n, -0.06), tgt: K.clone().multiplyScalar(0.99).addScaledVector(fK.n, 0.03), up: fK.n.clone() },
  ];
  let S = mkS(false);
  const spacePose = (p) => {
    let i = 0; while (i < S.length - 2 && p > S[i + 1].p) i++;
    const a = S[i], b = S[i + 1]; const u = ss(a.p, b.p, p);
    let pos;
    if (i >= 2) { const ra = a.pos.length(), rb = b.pos.length(); const da = a.pos.clone().normalize(), db = b.pos.clone().normalize(); const q = new T.Quaternion().setFromUnitVectors(da, db); const qi = new T.Quaternion().slerp(q, u); pos = da.applyQuaternion(qi).multiplyScalar(ra + (rb - ra) * Math.pow(u, 1.6)); }
    else { pos = lerpV(a.pos, b.pos, u); if (pos.length() < 1.3) pos.setLength(1.3); }
    return { pos, tgt: lerpV(a.tgt, b.tgt, u), up: lerpV(a.up, b.up, u).normalize() };
  };
  const C = [
    { p: 0.52, t: V3(8, 0, -6), d: 250, az: 18, el: 62 },
    { p: 0.60, t: V3(8, 3, -8), d: 120, az: 9, el: 33 },
    { p: 0.72, t: V3(8, 4, -4), d: 80, az: 7, el: 22 },
    { p: 0.80, t: V3(8, 9, 2), d: 50, az: 8, el: 12 },
    { p: 0.885, t: V3(13, 5, -10), d: 30, az: -8, el: 12 },
    { p: 0.95, t: V3(14.9, 1.7, -15.5), d: 10.5, az: -16, el: 9 },
    { p: 1.0, t: V3(14.9, 1.7, -15.5), d: 8.6, az: -30, el: 7 },
  ];
  const cityPose = (p) => {
    let i = 0; while (i < C.length - 2 && p > C[i + 1].p) i++;
    const a = C[i], b = C[i + 1], u = ss(a.p, b.p, p);
    const tg = lerpV(a.t, b.t, u), d = a.d + (b.d - a.d) * u, az = (a.az + (b.az - a.az) * u) * d2r, el = (a.el + (b.el - a.el) * u) * d2r;
    return { pos: tg.clone().add(V3(d * Math.cos(el) * Math.sin(az), d * Math.sin(el), d * Math.cos(el) * Math.cos(az))), tgt: tg, up: Y.clone() };
  };

  // =====================================================================
  // FRAME
  // =====================================================================
  let prog = 0;
  const tmp = new T.Object3D();
  const render = (t) => {
    const p = prog, inCity = p >= 0.515;
    beamMats.forEach((m) => { m.uniforms.t.value = t; });
    if (!inCity) {
      const pose = spacePose(p);
      camera.position.copy(pose.pos); camera.up.copy(pose.up); camera.lookAt(pose.tgt);
      camera.updateMatrixWorld();
      clouds.rotation.y = t * 0.004;
      // hero satellite
      const hv = 1 - ss(0.06, 0.16, p);
      hero.visible = hv > 0.001;
      if (hero.visible) { const off = narrow ? V3(0.12 - 0.2 * (1 - hv), 0.02 + 0.08 * (1 - hv), -0.95 + 0.25 * (1 - hv)) : V3(0.0 - 0.22 * (1 - hv), 0.088 + 0.08 * (1 - hv), -0.66 + 0.25 * (1 - hv)); hero.position.copy(camera.localToWorld(off)); hero.quaternion.copy(camera.quaternion); hero.rotateY(0.85 + Math.sin(t * 0.07) * 0.06); hero.rotateX(-0.42); hero.rotateZ(0.18 + t * 0.006); }
      updSats(t);
      const cv = ss(0.1, 0.2, p) * (1 - ss(0.42, 0.48, p));
      const camDir = camera.position.clone().normalize();
      for (let i = 0; i < NT; i++) { tmp.position.copy(satPos[i]); tmp.lookAt(0, 0, 0); tmp.updateMatrix(); minis.setMatrixAt(i, tmp.matrix); sgp[i * 3] = satPos[i].x; sgp[i * 3 + 1] = satPos[i].y; sgp[i * 3 + 2] = satPos[i].z; }
      minis.instanceMatrix.needsUpdate = true; satGlowGeo.attributes.position.needsUpdate = true;
      satGlowMat.opacity = 0.25 + 0.75 * cv; ringMat.opacity = 0.06 + 0.22 * cv; islMat.opacity = 0.32 * cv; minis.visible = cv > 0.02;
      let q = 0; for (let i = 0; i < NP; i++) for (let j = 0; j < NS; j++) { const a = satPos[i * NS + j], b = satPos[i * NS + (j + 1) % NS], c = satPos[((i + 1) % NP) * NS + j]; islP.set([a.x, a.y, a.z, b.x, b.y, b.z], q); q += 6; islP.set([a.x, a.y, a.z, c.x, c.y, c.z], q); q += 6; }
      islGeo.attributes.position.needsUpdate = true;
      const vis = satPos.map((s, i) => ({ i, d: s.clone().normalize().dot(K) })).filter((o) => o.d > Math.cos(19 * d2r)).sort((a, b) => b.d - a.d).slice(0, downs.length);
      downs.forEach((b, k) => { const o = vis[k]; b.visible = !!o && cv > 0.01; if (o) placeBeam(b, satPos[o.i], K.clone().multiplyScalar(1.002)); });
      downMat.uniforms.op.value = cv;
      gwMarker.material.opacity = cv; gwMarker.scale.setScalar(0.045 + 0.01 * Math.sin(t * 3));
      lbGw.material.opacity = narrow ? 0 : cv * (camDir.dot(K) > 0.2 ? 1 : 0);
      const best = satPos.reduce((m, s) => { const sc = s.clone().normalize().dot(camDir); return sc > m.s && s.clone().project(camera).x > 0.05 ? { s: sc, v: s } : m; }, { s: -9, v: null });
      lbSat.material.opacity = narrow ? 0 : cv * (best.v && best.v.clone().project(camera).x < 0.4 ? 1 : 0); if (best.v) lbSat.position.copy(best.v);
      renderer.render(space, camera);
    } else {
      const pose = cityPose(p);
      camera.position.copy(pose.pos); camera.up.copy(pose.up); camera.lookAt(pose.tgt); camera.updateMatrixWorld();
      const lead = ((((t * 6.5) % 110) + 110) % 110) - 70, lx = AVX + 1.9;
      platoon.forEach((c, k) => { c.position.set(lx, 0, lead - k * 7.4); c.rotation.y = 0; });
      traffic.forEach((c) => { c.g.position.copy(roadPos(c, t)); c.g.rotation.y = c.axis ? (c.dir > 0 ? Math.PI / 2 : -Math.PI / 2) : (c.dir > 0 ? 0 : Math.PI); });
      const fp = V3(lx, 1.7, lead);
      const near = aps.map((a2) => ({ a: a2, d: a2.distanceTo(fp) })).sort((x, y) => x.d - y.d);
      fBeams.forEach((b2, k) => { b2.visible = !!near[k]; if (near[k]) placeBeam(b2, near[k].a, fp); });
      traffic.forEach((c, k) => { const cp = c.g.position.clone(); cp.y = 1.4; const nn = aps.reduce((m, a2) => (a2.distanceTo(cp) < m.d ? { a: a2, d: a2.distanceTo(cp) } : m), { a: null, d: 1e9 }); dBeams[k].visible = nn.d < 45; if (nn.a) placeBeam(dBeams[k], nn.a, cp); });
      const pr = (t * 0.9) % 1; focusRing.position.set(lx, 0.06, lead); focusRing.scale.setScalar(0.6 + pr * 1.2); focusRing.material.opacity = 0.95 * (1 - pr);
      focusDisk.position.set(lx, 0.05, lead); focusGlow.position.copy(fp).add(V3(0, 0.3, 0));
      vBeams.forEach((b2, k) => placeBeam(b2, V3(lx, 1.1, lead - k * 7.4 - 2.2), V3(lx, 1.1, lead - (k + 1) * 7.4 + 2.2)));
      const dp = droneBase.clone().add(V3(Math.sin(t * 0.4) * 2.0, Math.sin(t * 1.3) * 0.35, Math.cos(t * 0.3) * 2.5));
      drone.position.copy(dp); drone.rotation.y = Math.sin(t * 0.2) * 0.4; rotors.forEach((r, k) => { r.rotation.z = t * 25 + k; });
      placeBeam(upBeam, dp.clone().add(V3(0, 0.5, 0)), dp.clone().add(V3(0, 300, 0)));
      const da = aps.reduce((m, a2) => (a2.distanceTo(dp) < m.d ? { a: a2, d: a2.distanceTo(dp) } : m), { a: aps[0], d: 1e9 }).a;
      placeBeam(daBeam, da, dp);
      placeBeam(xrBeam, mecTop, xrHead);
      holo.rotation.y = t * 0.5; holo.rotation.x = Math.sin(t * 0.3) * 0.2;
      ledM.color.setHSL(0.64, 1, 0.45 + 0.15 * Math.sin(t * 6));
      const g2 = ss(0.55, 0.6, p) * (1 - ss(0.73, 0.76, p)), g3 = ss(0.75, 0.79, p) * (1 - ss(0.86, 0.89, p)), g4 = ss(0.9, 0.94, p);
      lAP.material.opacity = g2; lAP.position.copy(near[1] ? near[1].a : aps[0]).add(V3(0, 1.4, 0));
      lFocus.material.opacity = g2; lFocus.position.copy(fp).add(V3(0, 2.6, 0));
      lV2X.material.opacity = g3; lV2X.position.set(lx + 0.5, 2.8, lead - 9);
      lUAV.material.opacity = g3; lUAV.position.copy(dp).add(V3(1.2, 0.4, 0));
      lUp.material.opacity = g3; lUp.position.copy(dp).add(V3(0.5, 16, 0));
      lMEC.material.opacity = g4; lMEC.position.copy(mecTop).add(V3(0, 1.0, 0));
      lXR.material.opacity = g4; lXR.position.copy(holo.position).add(V3(-0.3, 1.0, 0));
      const beamOp = ss(0.53, 0.6, p); focusMat.uniforms.op.value = beamOp; dimMat.uniforms.op.value = beamOp; v2xMat.uniforms.op.value = ss(0.7, 0.78, p); upMat.uniforms.op.value = ss(0.72, 0.8, p); daMat.uniforms.op.value = ss(0.72, 0.8, p); xrMat.uniforms.op.value = ss(0.85, 0.92, p);
      renderer.render(city, camera);
    }
    dirty = false;
  };
  return {
    setProgress: (p) => { if (Math.abs(p - prog) > 1e-5) { prog = p; dirty = true; } },
    resize: (w, h) => { vw = Math.max(1, w); vh = Math.max(1, h); renderer.setSize(vw, vh, false); camera.aspect = vw / vh; narrow = vw / vh < 0.9; S = mkS(narrow); camera.fov = narrow ? 46 : 32; if (narrow) camera.setViewOffset(vw, vh, 0, -vh * 0.17, vw, vh); else camera.clearViewOffset(); camera.updateProjectionMatrix(); sizeLabels(); dirty = true; },
    render,
    needs: () => dirty,
    dispose: () => { renderer.dispose(); pm.dispose(); },
  };
}
