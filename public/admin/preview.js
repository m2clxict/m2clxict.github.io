// 입력 화면 오른쪽 '미리보기'에 실제 사이트 화면(/admin/live/<이름>/)을 띄우고, 입력하는 값을 바로 넘깁니다.
// 화면에 반영하는 일은 src/scripts/live-preview.ts 가 합니다. '페이지 꾸미기'는 editor.js 를 씁니다.
(() => {
  const h = window.h, { Component } = CMS.React ?? window.React ?? {};
  const live = (name) => class extends (Component ?? class {}) {
    constructor(props) {
      super(props);
      this.data = () => { const d = this.props.entry.get('data'); return d && typeof d.toJS === 'function' ? d.toJS() : d; };
      this.asset = (p) => { const a = this.props.getAsset(p); return a && String(a.url || a); };
      this.fit = () => { const f = this.f, w = this.props.window; if (!f || !w) return; const W = w.innerWidth, z = Math.min(1, W / 1200); Object.assign(f.style, { width: W / z + 'px', height: w.innerHeight / z + 'px', transform: `scale(${z})` }); };
      window.xictLive = { data: this.data(), asset: this.asset, ready: (fn) => { this.apply = fn; fn(this.data()); } };
    }
    componentDidMount() { this.fit(); this.props.window?.addEventListener('resize', this.fit); }
    componentDidUpdate() { cancelAnimationFrame(this.r); this.r = requestAnimationFrame(() => this.apply?.(this.data())); }
    render() { return h('iframe', { ref: (x) => { this.f = x; }, src: new URL(`live/${name}/index.html`, location.href.split('#')[0]).href, title: '실제 사이트 미리보기', style: { position: 'fixed', left: 0, top: 0, border: 0, transformOrigin: '0 0', background: '#fff' } }); }
  };
  for (const n of ['home', 'lab', 'professor', 'members', 'alumni', 'news', 'research', 'projects', 'intl-journals', 'intl-conferences', 'dom-journals', 'dom-conferences', 'intl-patents', 'dom-patents']) CMS.registerPreviewTemplate(n, live(n));
})();
