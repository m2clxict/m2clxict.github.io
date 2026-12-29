import { initPhoto } from './world.js';
import { toQ } from './warp.js';

// 홈 첫 화면: 스크롤 진행도에 맞춰 3D 장면·문구·헤더 색을 바꿉니다.
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// 스크롤 순서: 도시(Physical AI·XR) → V2X·UAV → Cell-Free → 위성 지상국 → 대기권 → 저궤도 위성(NTN).
// 3D 장면은 원래 '궤도 → 도시' 순서(p: 0→1)로 만들어져 있어서, 스크롤 q 를 장면 p 로 거꾸로 바꿔 씁니다.
// [q, p] 지점 사이는 직선으로 잇습니다. 각 장의 설명 카드가 머무는 구간을 넉넉히 잡았습니다.
const KNOTS = [[0, 1], [0.08, 1], [0.16, 0.975], [0.26, 0.955], [0.34, 0.895], [0.44, 0.815], [0.52, 0.79], [0.62, 0.685], [0.7, 0.6], [0.78, 0.5], [0.86, 0.41], [0.92, 0.3], [1, 0.2]];
export const toScene = (q) => {
  for (let i = 1; i < KNOTS.length; i++) {
    const [q1, p1] = KNOTS[i];
    if (q <= q1) { const [q0, p0] = KNOTS[i - 1]; return p0 + (p1 - p0) * ((q - q0) / Math.max(1e-6, q1 - q0)); }
  }
  return KNOTS[KNOTS.length - 1][1];
};

export function initStage({ track, stage, canvas, base }) {
  const root = document.documentElement;
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  let sc = null, lp = -1, last = 0, cw = 0, ch = 0, raf = 0;
  const t0 = performance.now();
  const V = typeof __ASSET_V__ === 'object' ? __ASSET_V__ : {};
  // 도시 구간은 사진을 입힌 도시(world.js), 우주 구간만 3D. 가로 화면은 wide, 휴대폰·좁은 창은 tall. 터치 기기의 가로 화면은 3D 그대로입니다.
  // 사진을 못 받거나 데이터 절약 모드면 도시도 3D로 나옵니다. home.yaml 의 real_video 를 끄면 real 은 항상 null 입니다.
  let warmed = false, real = null, mode = null;
  const pickMode = () => (navigator.connection && navigator.connection.saveData ? '' : window.innerWidth / window.innerHeight < 0.9 ? 'tall' : window.matchMedia('(pointer: fine)').matches ? 'wide' : '');
  const setMode = () => {
    const m = pickMode(); if (m === mode) return; mode = m;
    if (real) real.destroy();
    real = m ? initPhoto({ stage, base, mode: m, v: V.photo || '0', still: mq.matches, onFail: () => { stage.dataset.real = '0'; lp = -1; if (sc) sc.prepareCity(); } }) : null;
    stage.dataset.real = real ? '1' : '0'; stage.dataset.mode = real ? m : ''; lp = -1;
    if (!real && sc) sc.prepareCity();
  };
  setMode(); window.addEventListener('resize', setMode);
  window.addEventListener('pagehide', () => { try { sessionStorage.setItem('xict-home-q', String(toQ(Math.max(0, lp)))); } catch (e) {} });
  const isReal = () => !!real && real.ok();

  // 바뀐 값만 씁니다(문서 전체 스타일을 매 프레임 다시 계산하지 않게).
  const seen = {}, put = (el, k, v) => { if (seen[k] !== v) { seen[k] = v; el.style.setProperty(k, v); } };
  const vars = (q, r) => {
    const p = toScene(q), away = q > 0.12 ? '1' : '0'; if (stage.dataset.away !== away) stage.dataset.away = away;
    // --o0: 첫 화면 문구, --o1~4: 장 카드 (01 XR·Physical AI, 02 V2X·UAV, 03 Cell-Free, 04 NTN)
    const o = [
      1 - ss(0.06, 0.1, q),
      ss(0.925, 0.955, p) * ss(0.11, 0.15, q),
      ss(0.79, 0.815, p) * (1 - ss(0.875, 0.895, p)),
      ss(0.655, 0.685, p) * (1 - ss(0.765, 0.79, p)),
      ss(0.15, 0.2, p) * (1 - ss(0.36, 0.41, p)),
      ss(0.676, 0.686, q) * (1 - ss(0.708, 0.72, q)), // 위성 지상국
    ];
    if (isReal()) { o[1] *= 1 - ss(0.244, 0.258, q); o[3] *= 1 - ss(0.588, 0.602, q); } // 카메라가 떠나기 전에 카드를 먼저 거둠
    o.forEach((v, i) => put(stage, '--o' + i, v.toFixed(3)));
    // 오른쪽 목차(rail): 첫 화면 동안은 01, 위성 지상국이 보이는 동안은 04(NTN)가 켜져 있습니다.
    const gs = ss(0.545, 0.575, p) * (1 - ss(0.615, 0.64, p));
    const rl = [Math.max(o[0], o[1]), o[2], o[3], Math.max(o[4], gs, ss(0.5, 0.42, p))];
    rl.forEach((v, i) => put(stage, '--r' + i, v.toFixed(3)));
    const veil = ss(0.43, 0.505, p) * (1 - ss(0.52, 0.555, p)), rl2 = isReal(); put(stage, '--veil', veil.toFixed(3));
    put(stage, '--rt', rl2 && p > 0.512 ? 1 : 0); put(stage, '--rl', (rl2 ? ss(0.53, 0.56, p) : 0).toFixed(3)); if (stage.dataset.real !== (rl2 ? '1' : '0')) stage.dataset.real = rl2 ? '1' : '0';
    // 히어로를 지나 흰 본문으로 내려오면(r.bottom < 90) 장면과 상관없이 어두운 글자로 되돌립니다.
    put(root, '--dk', (r.bottom < 90 ? 0 : rl2 ? 1 - veil : 1 - ss(0.49, 0.52, p)).toFixed(3));
    put(root, '--hb', r.bottom < 90 || (!rl2 && p > 0.515) ? '1' : '0');
  };

  // 스크롤 위치(p)를 바로 쓰지 않고 부드럽게 따라가게(ps) 해서 휠 한 칸마다 화면이 툭툭 끊기지 않게 합니다.
  let ps = -1, prev = 0, moved = 0, asked = false;
  // 아직 준비되지 않은 장면까지 스크롤했으면 '불러오는 중' 표시를 띄웁니다.
  const waitUI = () => {
    const q = toQ(Math.max(0, lp)), p = toScene(q);
    const wait = isReal() ? (p > 0.515 ? real.waiting() : !sc) : (!sc && q > 0.04) || (sc && p >= 0.47 && !sc.cityReady());
    if (stage.dataset.wait !== (wait ? '1' : '0')) stage.dataset.wait = wait ? '1' : '0';
  };
  const tick = (now) => {
    raf = requestAnimationFrame(tick);
    const dt = Math.min(0.1, prev ? (now - prev) / 1000 : 0.016); prev = now;
    const r = track.getBoundingClientRect();
    const sh = stage.clientHeight;
    const p = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - sh)));
    if (ps < 0 || mq.matches || Math.abs(p - ps) > 0.25) ps = p;
    else { ps += (p - ps) * (1 - Math.exp(-dt / 0.1)); if (Math.abs(p - ps) < 2e-5) ps = p; }
    if (Math.abs(ps - lp) > 1e-5 || lp < 0) { lp = ps; vars(toQ(ps), r); }
    waitUI();
    if (Math.abs(p - ps) > 1e-4) moved = now;
    if (!asked && (!isReal() || real.calm() || ps > 0.42 || now - t0 > 15000) && (now - moved > 300 || ps > 0.42 || !isReal())) load3D();
    if (!(r.bottom > 0 && r.top < window.innerHeight)) return;
    const w = stage.clientWidth, q = toQ(ps), sp = toScene(q), useReal = isReal();
    if (useReal) real.update(q, sp, now, w, sh);
    if (!sc) return;
    if (w !== cw || sh !== ch) { cw = w; ch = sh; sc.resize(w, sh); }
    sc.setProgress(sp);
    if (mq.matches && !sc.needs()) return;
    // 사진 장면이 덮고 있는 동안은 3D를 그리지 않습니다. 단, 우주 장면을 한 번 미리 그려 두어 넘어갈 때 멈칫하지 않게 합니다.
    if (useReal && sp > 0.516) { if (warmed || (now - moved < 600 && sp > 0.6)) return; warmed = true; sc.setProgress(0.45); sc.render(12); return; }
    last = now;
    sc.render(mq.matches ? 12 : (now - t0) / 1000 + 12);
    // 실제로 한 장면이 그려진 뒤에 캔버스를 보이게 합니다(그 전에는 첫 장면 사진이 보임).
    if (canvas.style.opacity !== '1' && sc.hasFrame()) canvas.style.opacity = '1';
  };

  // WebGL 이 없으면 정지 이미지(배경)만 보입니다.
  const gl = (() => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; } })();
  // 글꼴을 기다리지 않고 바로 3D 모듈을 받습니다(글꼴은 라벨에만 쓰이고, 나중에 와도 됩니다).
  // 사진 장면을 쓸 때는 우주 장면에서만 3D가 필요하므로, 첫 영상들을 받고 스크롤이 멈춘 틈에 준비합니다.
  const load3D = () => { asked = true; if (!gl) return; Promise.all([import('three'), import('./scene.js')]).then(([THREE, mod]) => {
    try {
      sc = mod.buildScene(THREE, canvas, {
        // ?v= 는 파일 내용 해시(astro.config.mjs): 파일이 바뀌면 캐시된 옛 파일 대신 새 파일을 받습니다.
        urls: { day: base + '/textures/earth_day.webp?v=' + V.day, night: base + '/textures/earth_night.webp?v=' + V.night, spec: base + '/textures/earth_spec.webp?v=' + V.spec, clouds: base + '/textures/earth_clouds.webp?v=' + V.clouds, people: base + '/models/people.json?v=' + V.people },
      });
      // 첫 화면이 도시라서, 첫 렌더 때 도시를 만듭니다(그동안은 첫 장면 사진이 보임). 아래는 혹시 그 전에 쉬는 시간이 생기면 미리 만드는 것.
      const later = window.requestIdleCallback || ((f) => setTimeout(f, 200));
      requestAnimationFrame(() => requestAnimationFrame(() => later(() => { if (!isReal()) sc.prepareCity(); waitUI(); }, { timeout: 1200 })));
    } catch (e) { console.warn('3D scene disabled:', e); }
    waitUI();
  }); };
  raf = requestAnimationFrame(tick);
}
