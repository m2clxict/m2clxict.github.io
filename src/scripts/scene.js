// 3D 장면: 궤도 → 대기권 → 도시. stage.js 가 스크롤 진행도(0~1)를 넘겨 줍니다.
// 텍스처: public/textures (NASA 기반, three.js 예제 저장소, MIT)
import { buildCity } from './city.js';

export function buildScene(THREE, canvas, opts) {
  const T = THREE, U = opts.urls, reduced = !!opts.reduced;
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  // 휴대폰(터치 화면)은 해상도를 조금 낮춰 부드럽게 돌립니다.
  const touch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, touch ? 1.25 : 1.5));
  renderer.outputEncoding = T.sRGBEncoding;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false; // city.js 가 시점이 바뀔 때만 다시 그립니다.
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
    const s = new T.Sprite(m); s.center.set(-0.08, 0.5); s.renderOrder = 999; s.userData = { w, h }; if (opts.hideLabels) s.visible = false; labels.push(s); return s;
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
  const satGlowMat = new T.PointsMaterial({ size: 12, sizeAttenuation: false, map: glowTex, color: 0x9CC8EE, transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false });
  const satGlow = new T.Points(satGlowGeo, satGlowMat); satGlow.frustumCulled = false; space.add(satGlow);
  const ringMat = new T.LineBasicMaterial({ color: 0x7FB6E6, transparent: true, opacity: 0.25, depthWrite: false, toneMapped: false });
  const rings = new T.Group(); space.add(rings);
  for (let i = 0; i < NP; i++) { const raan = i * Math.PI / NP * 2 + 0.3, ps = []; for (let k = 0; k <= 160; k++) { const a = k / 160 * Math.PI * 2, x = Math.cos(a) * rO, y0 = Math.sin(a) * rO, y = y0 * Math.cos(inc), z = y0 * Math.sin(inc); ps.push(V3(x * Math.cos(raan) + z * Math.sin(raan), y, -x * Math.sin(raan) + z * Math.cos(raan))); } rings.add(new T.Line(new T.BufferGeometry().setFromPoints(ps), ringMat)); }
  const islGeo = new T.BufferGeometry(); const islP = new Float32Array(NT * 2 * 2 * 3); islGeo.setAttribute('position', new T.BufferAttribute(islP, 3));
  const islMat = new T.LineBasicMaterial({ color: 0x7FB6E6, transparent: true, opacity: 0.6, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false });
  const isl = new T.LineSegments(islGeo, islMat); isl.frustumCulled = false; space.add(isl);
  const gwMarker = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: 0xff4a5a, transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false })); gwMarker.position.copy(K).multiplyScalar(1.003); gwMarker.scale.setScalar(0.05); space.add(gwMarker);
  const downMat = beamMat(0x8EC0EA, true, 0.22);
  const downs = []; for (let i = 0; i < 5; i++) { const b = mkBeam(downMat, 0.0028); space.add(b); downs.push(b); }
  const lbSat = mkLabel('LEO CONSTELLATION · ISL', '#7FB6E6', true); space.add(lbSat);
  // 라벨은 위성 하나를 골라 계속 따라갑니다. 고를 때 화면 안에 가장 오래 머물 위성을 미리 계산해 고르고,
  // 그 위성이 화면 밖·지구 뒤로 넘어갈 때만 서서히 사라졌다가 다음 위성으로 옮깁니다. 따라가는 위성은 빛나는 표시로 강조합니다.
  let satIdx = -1, satOp = 0, satT = null;
  const satAt = (k, t, out) => { const i = Math.floor(k / NS), j = k % NS, raan = i * Math.PI / NP * 2 + 0.3, a = j * Math.PI * 2 / NS + i * Math.PI / NS + t * 0.035;
    const x = Math.cos(a) * rO, y0 = Math.sin(a) * rO, y = y0 * Math.cos(inc), z = y0 * Math.sin(inc); return out.set(x * Math.cos(raan) + z * Math.sin(raan), y, -x * Math.sin(raan) + z * Math.cos(raan)); };
  const satTmp = new T.Vector3(), satNdc = new T.Vector3();
  const gwNdc = new T.Vector3();
  const inZone = (v, camDir, xMin) => { if (satTmp.copy(v).normalize().dot(camDir) < 0.18) return false; satNdc.copy(v).project(camera);
    // 라벨이 오른쪽 가운데 목차나 지상국(NTN-GW) 라벨과 겹치는 자리는 피합니다
    if (vw > 1180 && Math.abs(satNdc.y) < 210 / vh && satNdc.x > 1 - 880 / vw) return false;
    gwNdc.copy(lbGw.position).project(camera); if (Math.abs(satNdc.y - gwNdc.y) < 76 / vh && satNdc.x > gwNdc.x - 440 / vw && satNdc.x < gwNdc.x + 400 / vw) return false;
    return satNdc.x > xMin && satNdc.x < 0.9 && satNdc.y > -0.8 && satNdc.y < 0.78; };
  const satMark = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: 0x9CDCFF, transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false })); space.add(satMark);
  const lbGw = mkLabel('NTN-GW · YONGIN, KOREA', '#ff4a5a', true); space.add(lbGw);
  lbGw.position.copy(K).multiplyScalar(1.004);

  // =====================================================================
  // CITY (city.js)
  // =====================================================================
  // 도시는 처음 화면을 띄운 뒤에 만듭니다(prepareCity). 그 전에 도시 구간까지 스크롤하면 그때 바로 만듭니다.
  let cityW = null, cityPending = false;
  const prepareCity = () => { if (!cityW) { cityW = buildCity(T, { renderer, pm, mkLabel, beamMat, mkBeam, placeBeam, glowTex, peopleUrl: U.people, lowShadow: touch, onChange: () => { dirty = true; } }); sizeLabels(); dirty = true; } return cityW; };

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
    const a = S[i], b = S[i + 1]; const lu = clamp((p - a.p) / (b.p - a.p), 0, 1);
    // 가운데 키프레임에서는 완전히 멈추지 않게 선형과 섞습니다(처음·끝 구간만 완전 감속).
    const w = (i === 0 ? 1 : 0.45), u = i === S.length - 2 ? ss(a.p, b.p, p) : lu + (ss(a.p, b.p, p) - lu) * w;
    let pos;
    if (i >= 2) { const ra = a.pos.length(), rb = b.pos.length(); const da = a.pos.clone().normalize(), db = b.pos.clone().normalize(); const q = new T.Quaternion().setFromUnitVectors(da, db); const qi = new T.Quaternion().slerp(q, u); pos = da.applyQuaternion(qi).multiplyScalar(ra + (rb - ra) * Math.pow(u, 1.6)); }
    else { pos = lerpV(a.pos, b.pos, u); if (pos.length() < 1.3) pos.setLength(1.3); }
    return { pos, tgt: lerpV(a.tgt, b.tgt, u), up: lerpV(a.up, b.up, u).normalize() };
  };
  // =====================================================================
  // FRAME
  // =====================================================================
  let prog = 0, drawn = false;
  const tmp = new T.Object3D();
  const render = (t) => {
    const p = prog, inCity = p >= 0.515;
    beamMats.forEach((m) => { m.uniforms.t.value = t; });
    if (!inCity) {
      if (camera.near !== 0.004 || camera.far !== 4000) { camera.near = 0.004; camera.far = 4000; camera.updateProjectionMatrix(); }
      renderer.toneMappingExposure = 1.12;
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
      const alive = satIdx >= 0 && inZone(satPos[satIdx], camDir, 0.0);
      if (!alive && satOp < 0.03) {
        satIdx = -1; let bestT = -1;
        for (let k = 0; k < NT; k++) {
          if (!inZone(satPos[k], camDir, 0.12)) continue;
          let life = 0; for (let dt = 4; dt <= 80; dt += 4) { if (!inZone(satAt(k, t + dt, satTmp.clone()), camDir, 0.0)) break; life = dt; }
          if (life > bestT) { bestT = life; satIdx = k; }
        }
      }
      const sdt = Math.min(0.1, Math.max(0, t - (satT ?? t))); satT = t;
      satOp += ((satIdx >= 0 && inZone(satPos[satIdx], camDir, 0.0) ? 1 : 0) - satOp) * (1 - Math.exp(-sdt * 3.5));
      const so = narrow ? 0 : cv * satOp;
      lbSat.material.opacity = so; satMark.material.opacity = so;
      if (satIdx >= 0) { lbSat.position.copy(satPos[satIdx]); satMark.position.copy(satPos[satIdx]); satMark.scale.setScalar(0.05 + 0.008 * Math.sin(t * 3)); }
      renderer.render(space, camera);
    } else {
      if (camera.far !== 9000) { camera.far = 9000; camera.updateProjectionMatrix(); }
      renderer.toneMappingExposure = 0.96;
      // 도시가 아직 없으면 먼저 '불러오는 중' 표시가 화면에 그려지게 한 박자 쉬고 만듭니다.
      if (!cityW) { if (!cityPending) { cityPending = true; setTimeout(() => { prepareCity(); }, 60); } return; }
      cityW.update(t, p, camera, narrow);
      renderer.render(cityW.scene, camera);
    }
    dirty = false; drawn = true;
  };
  return {
    setProgress: (p) => { if (Math.abs(p - prog) > 1e-5) { prog = p; dirty = true; } },
    resize: (w, h) => { vw = Math.max(1, w); vh = Math.max(1, h); renderer.setSize(vw, vh, false); camera.aspect = vw / vh; narrow = vw / vh < 0.9; S = mkS(narrow); camera.fov = narrow ? 46 : 32; if (narrow) camera.setViewOffset(vw, vh, 0, -vh * 0.17, vw, vh); else camera.clearViewOffset(); camera.updateProjectionMatrix(); sizeLabels(); dirty = true; },
    render,
    prepareCity: () => { prepareCity(); },
    cityReady: () => !!cityW,
    hasFrame: () => drawn,
    needs: () => dirty,
    dispose: () => { renderer.dispose(); pm.dispose(); },
  };
}
