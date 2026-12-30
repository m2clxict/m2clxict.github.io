// 관리자 프로그램보다 먼저 실행되는 설정
// 저장한 뒤에도 고치던 화면에 그대로 있게 하고, 브라우저 언어와 상관없이 한국어로 띄웁니다
try { const k = 'sveltia-cms.prefs', v = JSON.parse(localStorage.getItem(k) || '{}') || {}; if (v.closeOnSave !== false || !v.locale || v.locale === 'auto') localStorage.setItem(k, JSON.stringify({ ...v, closeOnSave: false, locale: v.locale && v.locale !== 'auto' ? v.locale : 'ko' })); } catch (e) {}
// 편집 화면 오른쪽 칸(?panel=1): 좁은 칸에서도 PC 배치로 뜨게 합니다
if (new URLSearchParams(location.search).has('panel') && parent !== window) {
  window.xictPanel = {}; const real = window.matchMedia.bind(window);
  window.matchMedia = (q) => { const m = real(q), w = /width/.test(q) && (/< 768px\)$/.test(q) ? false : /768px <=/.test(q) ? false : /1024px <=/.test(q) ? true : null); return typeof w !== 'boolean' ? m : { matches: w, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false, onchange: null }; };
  // 첫 화면 메뉴에서 숨긴 항목(hide: true)도 여기서는 열 수 있어야 하므로 그 줄만 빼고 읽습니다
  const get = window.fetch.bind(window);
  window.fetch = async (u, o) => { const r = await get(u, o); return /\/config\.yml(\?|$)/.test(String(u?.url ?? u)) && r.ok ? new Response((await r.text()).replace(/^\s*hide: true.*\n/gm, ''), { status: 200, headers: { 'content-type': 'text/yaml' } }) : r; };
}
