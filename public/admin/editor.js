// 페이지 편집 화면: 실제 사이트 화면(/admin/edit/<페이지>/) 위에서 글·사진·순서를 고치고,
// 소식·구성원·과제처럼 목록으로 쌓이는 내용은 같은 화면 오른쪽 칸에서 고칩니다. 저장 버튼은 하나입니다.
// 오른쪽 칸은 이 관리자 페이지를 '입력칸만 보이게'(index.html?panel=1, panel.js) 한 번 더 띄운 것입니다.
(() => {
  if (window.xictPanel) return;
  const { Component } = CMS.React ?? window.React ?? {}, h = window.h;
  const plain = (v) => (v && typeof v.toJS === 'function' ? v.toJS() : v);
  const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; };
  const here = () => location.href.split('#')[0].split('?')[0];
  const PAGES = [['home', '홈'], ['about', 'About'], ['research', 'Research'], ['projects', 'Projects'], ['publications', 'Publications'], ['professor', 'Professor'], ['members', 'Members'], ['alumni', 'Alumni'], ['news', 'News']];
  const TITLE = { 'content/news': '소식', 'content/members': '재학생', 'content/alumni': '졸업생', 'pages/home': '첫 화면 장면의 글', 'pages/lab': '연구실 소개 글', 'pages/professor': '교수님 정보', 'pages/research': '연구 분야와 연구 과제', 'research/projects': '과제 목록', 'research/intl-journals': '국제 저널', 'research/intl-conferences': '국제 학회', 'research/dom-journals': '국내 저널', 'research/dom-conferences': '국내 학회', 'research/intl-patents': '국제 특허', 'research/dom-patents': '국내 특허' };
  // 사이트의 고치기 버튼에서 왔으면 그 부분을 바로 엽니다: ?at=<부분>&open=<내용>
  let from = Object.fromEntries(new URLSearchParams(location.search));
  if (from.at || from.open) history.replaceState(history.state, '', location.pathname + location.hash);

  // ── 저장 버튼: 원래 화면(글·사진·순서)과 오른쪽 칸들의 저장을 차례로 눌러 줍니다 ──
  const find = (d) => { try { return [...d.querySelectorAll('.content-editor > [role=toolbar] button')].find((b) => /^(저장|Sav)/.test(b.textContent.trim())); } catch { return null; } };
  const dirty = (d) => { const b = find(d); return !!b && !b.disabled; };
  const HINT = '화면에서 고칠 곳을 누르세요', wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const press = async (d) => {
    find(d).click(); await wait(300);
    for (let i = 0; i < 400; i++) { const b = find(d); if (b && /^(저장|Save)$/.test(b.textContent.trim())) { if (b.disabled) return true; if (i > 3) return false; } await wait(200); }
    return false;
  };

  // ── 오른쪽 칸 ──
  const frames = []; // { to, f, live }
  let panel, head, shown = null, ed = null;
  const P = (x) => { try { return x.f.contentWindow.xictPanel; } catch { return null; } };
  const doc = (x) => { try { return x.f.contentDocument; } catch { return null; } };
  const make = () => {
    if (panel) return;
    head = el('b'); panel = el('div', { className: 'xp', role: 'complementary', ariaLabel: '내용 고치기' }, el('div', { className: 'xp-h' }, head, el('button', { type: 'button', textContent: '닫기', onclick: () => close() })));
    document.body.append(panel);
  };
  const frame = (to) => {
    make();
    let x = frames.find((y) => y.to === to); if (x) return x;
    x = frames.find((y) => y !== shown && !dirty(doc(y)) && P(y)?.ready);
    if (x) { x.to = to; x.live = null; P(x).go(to); return x; }
    x = { to, f: el('iframe', { title: TITLE[to] ?? '내용 고치기', src: `${here()}?panel=1#/collections/${to ? to.replace('/', '/entries/') : 'settings'}` }) }; frames.push(x); panel.append(x.f); return x;
  };
  const open = async (to, opt = {}) => {
    const x = frame(to); shown = x; head.textContent = TITLE[to] ?? '내용 고치기';
    frames.forEach((y) => y.f.classList.toggle('on', y === x)); document.documentElement.classList.add('xp-on'); ed?.scene(to === 'pages/home'); ed?.fit();
    for (let i = 0; i < 150 && !P(x)?.ready; i++) await wait(100);
    if (shown === x) P(x)?.show(to, opt);
  };
  // 닫을 때는 연 글을 놓아 줍니다. 글을 열고 있으면 다른 사람이 그 글을 고치지 못합니다(로그인 서버의 동시 편집 잠금)
  const free = (x) => { if (x && P(x)?.ready && !dirty(doc(x))) { x.to = ''; x.live = null; P(x).go(''); } };
  const close = () => { free(shown); shown = null; document.documentElement.classList.remove('xp-on'); ed?.scene(false); ed?.fit(); };
  window.xictHost = {
    // 오른쪽 칸에서 입력하는 값을 왼쪽 실제 화면에 바로 반영
    live: (to, value, asset) => { const x = frames.find((y) => y.to === to); if (x) x.live = { value, asset }; ed?.live(to, value, asset); },
    wide: (on) => document.documentElement.classList.toggle('xp-wide', !!on && !!shown),
  };

  // 첫 화면(도시·지구 장면)은 실제 첫 화면을 따로 띄워 보여 줍니다
  let sceneFn, sceneNow; window.xictScene = (fn) => { sceneFn = fn; if (sceneNow) fn(...sceneNow); };

  // ── 위쪽 막대 ──
  let saving = false;
  const anyDirty = () => dirty(document) || frames.some((x) => dirty(doc(x)));
  const saveAll = async (b) => {
    if (saving) return; saving = window.xictSaving = true; b.disabled = true; b.textContent = '저장 중…'; document.activeElement?.blur?.();
    let ok = true, n = 0;
    await ed?.flush();
    for (const x of frames) if (dirty(doc(x))) { if (await press(doc(x))) n++; else { ok = false; open(x.to, { keep: true }); break; } }
    if (ok && dirty(document)) { if (await press(document)) n++; else ok = false; }
    saving = window.xictSaving = false; b.textContent = '저장';
    if (n) window.xictWatch?.();
  };
  const leave = (go) => {
    const out = () => { frames.splice(0).forEach((x) => x.f.remove()); close(); go(); };
    if (!anyDirty()) { close(); return go(); }
    const btn = (t, fn, c = '') => el('button', { type: 'button', className: c, textContent: t, onclick: () => { d.remove(); fn(); } });
    const d = el('dialog', { className: 'xq' }, el('p', { textContent: '저장하지 않은 내용이 있습니다.' }), el('div', {}, btn('계속 고치기', () => {}), btn('저장 안 함', out), btn('저장하고 나가기', async () => { await saveAll(ed?.btn); if (!anyDirty()) { close(); go(); } }, 'p')));
    document.body.append(d); d.showModal();
  };

  class PageEditor extends (Component ?? class {}) {
    constructor(props) {
      super(props);
      this.state = { mode: innerWidth < 760 ? 'phone' : 'pc', scene: false, dirty: false, saving: false };
      const p = () => this.props;
      this.page = props.field.get('page');
      this.host = {
        value: plain(props.value),
        onChange: (v) => p().onChange(v),
        addFile: (f) => p().addFile(new File([f], f.name, { type: f.type })), // 편집 화면(iframe)의 파일을 이 창의 파일로 바꿔 넘깁니다
        pickFile: (o) => p().pickFile(o),
        asset: (path) => { const a = p().getAsset?.(path); return a && String(a.url || a); },
        go: (to, opt) => { open(to, opt); },
        blur: () => {}, from,
        mode: this.state.mode,
        width: (mode) => this.setState({ mode }, this.fit),
        ready: (api) => {
          this.api = api; for (const x of frames) if (x.live) this.live(x.to, x.live.value, x.live.asset);
          const f = from; from = {}; if (f.open) open(f.open, { add: !!f.add }); else setTimeout(() => { if (ed === this && !frames.length) frame(''); }, 600); // 누르자마자 뜨도록 미리 준비만 해 둡니다
        },
      };
      window.veHost = this.host;
      this.live = (to, v, asset) => { this.api?.live?.(to.split('/')[1], v, asset); if (to === 'pages/home') { sceneNow = [v, asset]; sceneFn?.(v, asset); } };
      this.flush = () => wait(60);
      this.scene = (on) => { if (on !== this.state.scene) this.setState({ scene: on }, this.fit); };
      // PC 보기는 실제 PC 폭(최소 1200px)으로 그린 뒤 칸에 맞게 줄여서, 좁은 화면에서도 PC 배치를 그대로 보여 줍니다
      this.fit = () => {
        for (const f of this.box?.children ?? []) {
          const W = this.box.clientWidth, H = this.box.clientHeight, w = this.state.mode === 'phone' ? Math.min(390, W) : Math.max(1200, W), z = Math.min(1, W / w);
          Object.assign(f.style, { width: w + 'px', height: H / z + 'px', transform: `scale(${z})`, left: Math.max(0, (W - w) / 2) + 'px' });
        }
      };
    }
    componentDidMount() {
      ed = this; document.documentElement.classList.add('xe'); this.ro = new ResizeObserver(this.fit); this.ro.observe(this.box);
      this.tick = setInterval(() => { const d = anyDirty(); if (this.btn && !saving) this.btn.disabled = !d;
        // 다른 사람이 이 페이지를 고치고 있으면 위쪽 막대에 알립니다. 내가 다른 탭에서 열어 둔 것이면 이 탭으로 가져옵니다
        const n = [...document.querySelectorAll('.content-editor .infobar')].find((x) => x.querySelector('button')), bs = [...(n?.querySelectorAll('button') ?? [])].filter((x) => x.textContent.trim());
        const t = n ? bs.reduce((a, x) => a.replace(x.textContent, ''), n.textContent).trim().replace(/엔트리/g, '페이지') : '';
        if (/다른 탭에서/.test(t)) { if (!bs[0].disabled) bs[0].click(); } else if (this.note && this.note.dataset.t !== t) {
          this.note.dataset.t = t; this.note.className = t ? 'hint lock' : 'hint'; this.note.title = t; this.note.replaceChildren(el('span', { textContent: t || HINT }), ...bs.map((x) => el('button', { type: 'button', textContent: /넘겨받기/.test(x.textContent) ? '내가 고치기' : x.textContent.trim(), onclick: () => x.click() })));
        }
      }, 300);
      this.key = (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); e.stopPropagation(); if (anyDirty()) saveAll(this.btn); } };
      addEventListener('keydown', this.key, true); this.warn = (e) => { if (anyDirty()) e.preventDefault(); }; addEventListener('beforeunload', this.warn);
    }
    componentDidUpdate(prev) { if (prev.value !== this.props.value) this.api?.set(plain(this.props.value)); }
    componentWillUnmount() {
      this.ro?.disconnect(); clearInterval(this.tick); removeEventListener('keydown', this.key, true); removeEventListener('beforeunload', this.warn);
      if (window.veHost === this.host) delete window.veHost; if (ed === this) { ed = null; close(); document.documentElement.classList.remove('xe'); }
    }
    render() {
      const at = here().replace(/[^/]*$/, ''), src = (p) => new URL(p, at).href;
      return h('div', { className: 'xict-ve' },
        h('div', { className: 'xb' },
          h('button', { type: 'button', className: 'b', 'aria-label': '페이지 목록으로', onClick: () => leave(() => { location.hash = '#/collections/layout'; }) }, '← 목록'),
          h('select', { 'aria-label': '고칠 페이지', value: this.page, onChange: (e) => { const to = e.target.value; e.target.value = this.page; leave(() => { location.hash = '#/collections/layout/entries/' + to; }); } }, PAGES.map(([v, t]) => h('option', { key: v, value: v }, t))),
          h('span', { className: 'hint', ref: (x) => { if (x && !x.childNodes.length) x.append(HINT); this.note = x; } }),
          h('button', { type: 'button', className: 's', ref: (x) => { this.btn = x; }, onClick: () => saveAll(this.btn) }, '저장')),
        h('div', { className: 'xs', ref: (x) => { this.box = x; } },
          h('iframe', { id: this.props.forID, src: src(`edit/${this.page}/index.html`), title: '페이지 편집 화면' }),
          this.state.scene && h('iframe', { key: 'scene', className: 'scene', src: src('live/home/index.html'), title: '첫 화면 장면 미리보기' })));
    }
  }
  CMS.registerWidget('xict-page', PageEditor);
  document.head.append(el('style', { textContent: `
    .xict-ve { position: fixed; z-index: 3; inset: 0; display: flex; flex-direction: column; background: #C9D0DC; font-family: 'Noto Sans KR', system-ui, sans-serif; word-break: keep-all; transition: right .18s; }
    .xs { position: relative; flex: 1; min-height: 0; overflow: hidden; } .xs iframe { position: absolute; top: 0; left: 0; display: block; border: 0; background: #fff; transform-origin: 0 0; } .xs .scene { z-index: 2; }
    .xb { display: flex; align-items: center; gap: 10px; height: 56px; padding: 0 14px; background: #fff; border-bottom: 1px solid #C3C9D4; color: #0B0D12; }
    .xb button, .xb select, .xp-h button, .xq button { height: 38px; padding: 0 14px; border: 1px solid #C3C9D4; border-radius: 0; background: #fff; color: #0B0D12; font: 600 15px/1 'Noto Sans KR', system-ui, sans-serif; white-space: nowrap; cursor: pointer; }
    .xb button:hover, .xp-h button:hover, .xq button:hover { background: #EDF4FF; } .xb select { min-width: 130px; appearance: auto; } .xb .hint { flex: 1; color: #4A5160; font-size: 14px; }
    .xb .s, .xq .p { min-width: 92px; background: #1F6FEB; border-color: #1F6FEB; color: #fff; } .xb .s:hover, .xq .p:hover { background: #1657BD; } .xb .s:disabled { background: #E6E9EF; border-color: #E6E9EF; color: #7B8291; cursor: default; }
    :is(.xb, .xp-h, .xq) :is(button, select):focus-visible { outline: 3px solid #0B0D12; outline-offset: 2px; }
    .xp { position: fixed; z-index: 101; top: 56px; right: 0; bottom: 0; width: var(--xp); background: #fff; border-left: 1px solid #C3C9D4; translate: 100% 0; visibility: hidden; } .xp-on .xp { translate: none; visibility: visible; }
    .xp-h { display: flex; align-items: center; justify-content: space-between; height: 54px; padding: 0 12px 0 20px; border-bottom: 1px solid #E2E5EB; color: #0B0D12; font: 700 17px/1.3 'Noto Sans KR', system-ui, sans-serif; }
    .xp iframe { position: absolute; left: 0; top: 54px; width: 100%; height: calc(100% - 54px); border: 0; visibility: hidden; } .xp-on .xp iframe.on { visibility: visible; }
    :root { --xp: clamp(400px, 34vw, 560px); } .xp-on .xs { margin-right: var(--xp); }
    .xq { width: min(420px, calc(100vw - 32px)); padding: 24px; border: 0; background: #fff; color: #0B0D12; font: 500 17px/1.6 'Noto Sans KR', system-ui, sans-serif; box-shadow: 0 10px 40px rgba(11, 13, 18, .32); } .xq::backdrop { background: rgba(11, 13, 18, .45); } .xq p { margin: 0 0 20px; } .xq div { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; }
    .sui.alert.success { display: none !important; }
    .xp-wide .xp { width: min(100vw, 980px); }
    .xb .lock { color: #A3121D; font-weight: 600; visibility: visible !important; } .xb .lock button { margin-left: 10px; }
    @media (max-width: 900px) { :root { --xp: 100vw; } .xp-on .xs { margin-right: 0; } .xb .hint { visibility: hidden; } .xb { gap: 8px; padding: 0 10px; } .xp { border-left: 0; } }
  ` }));
})();
