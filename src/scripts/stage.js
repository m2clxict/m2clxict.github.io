// 홈 첫 화면: 스크롤 진행도에 맞춰 3D 장면·문구·헤더 색을 바꿉니다.
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function initStage({ track, stage, canvas, base }) {
  const root = document.documentElement;
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  let sc = null, lp = -1, last = 0, cw = 0, ch = 0, raf = 0;
  const t0 = performance.now();

  const vars = (p, r) => {
    const o = [1 - ss(0.05, 0.11, p), ss(0.15, 0.2, p) * (1 - ss(0.36, 0.41, p)), ss(0.655, 0.685, p) * (1 - ss(0.765, 0.79, p)), ss(0.79, 0.815, p) * (1 - ss(0.875, 0.895, p)), ss(0.925, 0.955, p)];
    o.forEach((v, i) => stage.style.setProperty('--o' + i, v.toFixed(3)));
    // rail: NTN stays lit while the ground station is on screen
    const gs = ss(0.545, 0.575, p) * (1 - ss(0.615, 0.64, p));
    o.forEach((v, i) => stage.style.setProperty('--r' + i, (i === 1 ? Math.max(v, gs) : v).toFixed(3)));
    stage.style.setProperty('--veil', (ss(0.43, 0.505, p) * (1 - ss(0.52, 0.555, p))).toFixed(3));
    root.style.setProperty('--dk', (1 - ss(0.49, 0.52, p)).toFixed(3));
    root.style.setProperty('--hb', r.bottom < 90 || p > 0.515 ? '1' : '0');
  };

  // 스크롤 위치(p)를 바로 쓰지 않고 부드럽게 따라가게(ps) 해서 휠 한 칸마다 화면이 툭툭 끊기지 않게 합니다.
  let ps = -1, prev = 0;
  // 아직 준비되지 않은 장면까지 스크롤했으면 '불러오는 중' 표시를 띄웁니다.
  const waitUI = () => {
    const p = lp < 0 ? 0 : lp;
    const wait = (!sc && p > 0.04) || (sc && p >= 0.47 && !sc.cityReady());
    if (stage.dataset.wait !== (wait ? '1' : '0')) stage.dataset.wait = wait ? '1' : '0';
  };
  const tick = (now) => {
    raf = requestAnimationFrame(tick);
    const dt = Math.min(0.1, prev ? (now - prev) / 1000 : 0.016); prev = now;
    const r = track.getBoundingClientRect();
    const sh = stage.clientHeight;
    const p = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - sh)));
    if (ps < 0 || mq.matches || Math.abs(p - ps) > 0.25) ps = p;
    else { ps += (p - ps) * (1 - Math.exp(-dt / 0.14)); if (Math.abs(p - ps) < 2e-5) ps = p; }
    if (Math.abs(ps - lp) > 1e-5 || lp < 0) { lp = ps; vars(ps, r); }
    waitUI();
    if (!sc || !(r.bottom > 0 && r.top < window.innerHeight)) return;
    const w = stage.clientWidth;
    if (w !== cw || sh !== ch) { cw = w; ch = sh; sc.resize(w, sh); }
    sc.setProgress(ps);
    if (mq.matches && !sc.needs()) return;
    last = now;
    sc.render(mq.matches ? 12 : (now - t0) / 1000 + 12);
  };
  raf = requestAnimationFrame(tick);

  // WebGL 이 없으면 정지 이미지(배경)만 보입니다.
  const gl = (() => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; } })();
  if (!gl) return;
  // 글꼴을 기다리지 않고 바로 3D 모듈을 받습니다(글꼴은 라벨에만 쓰이고, 나중에 와도 됩니다).
  Promise.all([import('three'), import('./scene.js')]).then(([THREE, mod]) => {
    try {
      sc = mod.buildScene(THREE, canvas, {
        urls: { day: base + '/textures/earth_day.webp', night: base + '/textures/earth_night.webp', spec: base + '/textures/earth_spec.webp', clouds: base + '/textures/earth_clouds.webp', people: base + '/models/people.json' },
      });
      canvas.style.opacity = '1';
      // 도시 장면은 무거워서, 우주 장면을 먼저 보여 준 뒤 잠깐 쉬었다가 만듭니다.
      const later = window.requestIdleCallback || ((f) => setTimeout(f, 200));
      requestAnimationFrame(() => requestAnimationFrame(() => later(() => { sc.prepareCity(); waitUI(); }, { timeout: 1200 })));
    } catch (e) { console.warn('3D scene disabled:', e); }
    waitUI();
  });
}
