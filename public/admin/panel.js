// 편집 화면 오른쪽 칸: 관리자 프로그램에서 입력칸만 남기고, 입력하는 값을 왼쪽 실제 화면에 넘깁니다. (index.html?panel=1 일 때만)
(() => {
  const h = window.h, { Component } = CMS.React ?? window.React ?? {};
  const host = (() => { try { return parent !== window ? parent.xictHost : null; } catch { return null; } })();
  // 미리보기 칸은 보이지 않게 두고, 바뀐 값을 받아 오는 데만 씁니다
  const feed = (to) => class extends (Component ?? class {}) {
    send() { const p = this.props, d = p.entry.get('data'); if (window.xictPanel?.to !== to) return; const v = d && typeof d.toJS === 'function' ? d.toJS() : d; window.xictPanel.data = v; host?.live?.(to, v, (x) => { const a = p.getAsset(x); return a && String(a.url || a); }); }
    componentDidMount() { this.send(); }
    componentDidUpdate() { cancelAnimationFrame(this.r); this.r = requestAnimationFrame(() => this.send()); }
    render() { return h('i'); }
  };
  if (!window.xictPanel) return;
  const at = { content: ['members', 'alumni', 'news'], pages: ['home', 'lab', 'professor', 'research'], research: ['projects', 'intl-journals', 'intl-conferences', 'dom-journals', 'dom-conferences', 'intl-patents', 'dom-patents'] };
  for (const [c, l] of Object.entries(at)) for (const n of l) CMS.registerPreviewTemplate(n, feed(`${c}/${n}`));

  const X = window.xictPanel, wait = (ms) => new Promise((r) => setTimeout(r, ms)), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const pane = () => document.querySelector('.content-editor .pane[data-mode=edit]'), norm = (t) => String(t ?? '').replace(/\s+/g, ' ').trim();
  const route = () => (location.hash.match(/^#\/collections\/([\w-]+)\/entries\/([\w-]+)/) ?? []).slice(1).join('/');
  const until = async (fn, ms = 2500) => { for (let i = 0; i < ms / 50; i++) { const x = fn(); if (x) return x; await wait(50); } return null; };
  X.to = route();
  // 준비 상태: 자료를 다 읽어 목록이나 글이 보이면 됨
  const up = () => until(() => !!document.querySelector('.content-editor .pane, .list-container, .entry-list, [role=grid], [role=listbox] [role=option], .collection-info, main [role=table]'), 60000);
  X.go = (to) => { if (X.to !== to) X.data = null; X.to = to; if (route() !== to) location.replace(location.href.split('#')[0] + '#/collections/' + (to ? to.replace('/', '/entries/') : 'settings')); };
  const fields = async () => { for (let i = 0; i < 150; i++) { if (X.data && route() === X.to && pane()?.querySelector('section.field, [data-key-path]')) return true; await wait(100); } return false; };
  let busy = 0;
  X.show = async (to, { add, hint, keep } = {}) => {
    X.go(to); if (!(await fields()) || keep) return; const me = ++busy;
    if (add) {
      const b = $$('button', pane()).find((x) => /(추가$|\bAdd )/.test(norm(x.textContent)) && !x.disabled); if (!b) return; b.click(); await wait(350);
      const t = $$('[role=textbox], input, textarea', pane()).find((x) => x.offsetParent); const it = $$('.item-list .item', pane()).find((x) => x.querySelector('button[aria-expanded=true]')); (it ?? t)?.scrollIntoView({ block: 'start' }); const f = $$('input[type=text], textarea, [role=textbox]', it ?? pane()).find((x) => x.offsetParent && !x.value); f?.focus({ preventScroll: true }); return;
    }
    if (hint) reach(hint, me);
  };
  // 누른 글이 자료의 어디에 있는지 찾아(예: items.3.title) 목록을 차례로 펼치고 그 칸에 커서를 둡니다
  const seek = (v, H, at = []) => {
    let best = null; const better = (x) => { if (x && (!best || x.score < best.score)) best = x; };
    if (typeof v === 'string' || typeof v === 'number') { const t = norm(v); return t && t === H ? { at, score: 0 } : t.length > 3 && (t.includes(H) || H.includes(t)) ? { at, score: 1 + Math.abs(t.length - H.length) } : null; }
    if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) better(seek(x, H, [...at, k]));
    return best;
  };
  const key = (k) => pane()?.querySelector(`[data-key-path="${CSS.escape(k)}"]`);
  const reach = async (hint, me) => {
    await until(() => X.data, 8000); if (me !== busy) return;
    const at = seek(X.data, norm(String(hint).replace(/<br\s*\/?>/g, ' ')))?.at; if (!at) return;
    // 입력칸은 화면에 보일 때 만들어지므로, 없으면 조금씩 내려가며 찾습니다
    const box = pane()?.querySelector('.content');
    const bring = async (k) => {
      let f = await until(() => key(k), 300); if (f || !box) return f;
      for (let i = 0; !f && i < 30 && me === busy; i++) { const y = box.scrollTop; box.scrollBy({ top: box.clientHeight * .7 }); f = await until(() => key(k), 150); if (!f && box.scrollTop === y) break; }
      return f;
    };
    const expand = async (e) => { const b = await until(() => e.querySelector('button[aria-expanded][aria-controls]'), 800); if (b?.getAttribute('aria-expanded') === 'false') { b.click(); await wait(150); } };
    let k = '', item = null, f = null; box?.scrollTo({ top: 0 });
    for (const seg of at) {
      if (me !== busy) return;
      if (/^\d+$/.test(seg)) {
        f ??= await bring(k); const w = f && await until(() => [...(f.querySelector('.item-list')?.children ?? [])].filter((x) => x.classList.contains('item-wrapper'))[+seg]); if (!w) break;
        for (let i = 0, y = -1; i < 20 && (y !== w.getBoundingClientRect().top || !w.querySelector('button[aria-expanded]')); i++) { w.scrollIntoView({ block: 'start' }); await wait(60); y = w.getBoundingClientRect().top; w.scrollIntoView({ block: 'start' }); } await expand(w); w.scrollIntoView({ block: 'start' }); item ??= w; k += '.' + seg; f = w;
      } else {
        if (f && k && !/\.\d+$/.test(k)) await expand(f); // 묶음 칸(주소·연락처 등)
        k = k ? `${k}.${seg}` : seg; f = await bring(k); if (!f) break;
      }
    }
    const i = f?.querySelector('input, textarea, [role=textbox]'); if (!i) return; i.focus({ preventScroll: true }); const r = i.getBoundingClientRect(); if (r.bottom > innerHeight - 20 || r.top < 60) f.scrollIntoView({ block: 'center' });
  };
  addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); e.stopPropagation(); parent.dispatchEvent(new parent.KeyboardEvent('keydown', { key: 's', ctrlKey: true })); }
    if (e.key === 'Escape') { e.stopPropagation(); }
  }, true);
  // 사진 칸의 '찾아보기'·'교체'를 누르면 내 기기의 사진 선택창을 바로 엽니다. 이미 올려 둔 사진은 '올려 둔 사진'에서 고릅니다
  const pick = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*,.heic,.heif', hidden: true }); document.body.append(pick); let into = null, pass = false;
  pick.addEventListener('change', () => {
    const f = [...pick.files]; pick.value = ''; if (f.length) into?.querySelector('.drop-target')?.dispatchEvent(new CustomEvent('Select', { detail: { files: f } }));
  });
  addEventListener('click', (e) => {
    const b = e.target.closest?.('button'), f = b?.closest('.field[data-field-type=image], [data-key-path]'); if (pass || !f || !/^(찾아보기|교체|Browse…?|Replace)$/.test(norm(b.textContent).replace(/^\w+ /, ''))) return;
    e.preventDefault(); e.stopImmediatePropagation(); into = f; pick.click();
  }, true);
  const library = () => $$('button', pane() ?? pick).filter((b) => /^(찾아보기|교체|Browse…?|Replace)$/.test(norm(b.textContent).replace(/^\w+ /, '')) && !b.parentElement.querySelector('.xp-lib')).forEach((b) => {
    const x = b.cloneNode(true); x.classList.add('xp-lib'); x.removeAttribute('aria-label'); x.textContent = '올려 둔 사진'; x.addEventListener('click', (e) => { e.stopPropagation(); pass = true; b.click(); pass = false; }); b.after(x);
  });
  // 큰 창(사진 고르기 등)이 뜨면 오른쪽 칸을 넓힙니다
  setInterval(() => { library(); host?.wide?.(!!document.querySelector('dialog[open], [role=dialog]')); }, 200);
  // 목록 위에는 '추가' 버튼만 남깁니다(붙여넣기·모두 펼치기·모두 접기 숨김)
  const tidy = () => $$('button', pane() ?? document.createElement('i')).forEach((b) => { if (/^(모두 (펼치기|접기)|(Expand|Collapse) All)$/.test(norm(b.textContent)) || /붙여|Paste/.test((b.getAttribute('aria-label') ?? '') + (b.dataset.label ?? '') + (b.title ?? '')) && !norm(b.textContent).match(/이미지|Image/)) b.classList.add('xp-hide'); });
  setInterval(tidy, 400);
  (async () => { if (X.to) await fields(); else await up(); X.ready = true; })();
  // 내가 다른 탭에서 열어 둔 글이면 이 칸으로 가져옵니다(동시 편집 잠금)
  setInterval(() => { const n = $$('.content-editor .infobar').find((x) => /다른 탭에서/.test(x.textContent)); const b = n?.querySelector('button'); if (b && !b.disabled) b.click(); }, 500);
  document.head.append(Object.assign(document.createElement('style'), { textContent: `
    .content-editor > [role=toolbar], #first-pane-header, #second-pane-header, .content-editor .swap-button, .content-editor .resizable-handle { display: none !important; }
    .content-editor .pane { min-width: 0; } .content-editor .content-area .sui.resizable-pane:has([data-mode=edit]) { flex: 1 1 100% !important; width: 100% !important; max-width: none !important; } .content-editor .content-area .sui.resizable-pane:has([data-mode=preview]) { position: absolute; inset: 0; z-index: -1; opacity: 0; pointer-events: none; }
    .content-editor .item-wrapper { scroll-margin-top: 48px; } .content-editor .item { scroll-margin-top: 48px; }
    .content-editor .content-area { isolation: isolate; } .xp-hide, .sui.alert.success { display: none !important; }
    .content-editor .content-area { border: 0 !important; border-radius: 0 !important; } .content-editor .body > :not(.content-area) { display: none !important; }
  ` }));
})();
