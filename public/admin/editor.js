// '페이지 꾸미기' 입력칸: 실제 사이트 화면(/admin/edit/<페이지>/)을 띄우고 그 위에서 바로 고치게 합니다.
// 편집 동작은 src/scripts/visual-edit.ts 에 있고, 여기서는 값·사진 올리기·메뉴 이동만 관리자 프로그램과 이어 줍니다.
(() => {
  const { Component } = CMS.React ?? window.React ?? {}, h = window.h;
  const plain = (v) => (v && typeof v.toJS === 'function' ? v.toJS() : v);
  class PageEditor extends (Component ?? class {}) {
    constructor(props) {
      super(props);
      this.state = { mode: innerWidth < 760 ? 'phone' : 'pc' };
      const p = () => this.props;
      this.host = {
        value: plain(props.value),
        onChange: (v) => p().onChange(v),
        addFile: (f) => p().addFile(new File([f], f.name, { type: f.type })), // 편집 화면(iframe)의 파일을 이 창의 파일로 바꿔 넘깁니다
        pickFile: (o) => p().pickFile(o),
        asset: (path) => { const a = p().getAsset?.(path); return a && String(a.url || a); },
        go: (to) => { location.hash = '#/collections/' + to.replace('/', '/entries/'); },
        mode: this.state.mode,
        width: (mode) => this.setState({ mode }, this.fit),
        ready: (api) => { this.api = api; },
      };
      window.veHost = this.host;
      // PC 보기는 실제 PC 폭(최소 1200px)으로 그린 뒤 칸에 맞게 줄여서, 좁은 화면에서도 PC 배치를 그대로 보여 줍니다
      this.fit = () => {
        const f = this.box?.firstElementChild; if (!f) return;
        const W = this.box.clientWidth, H = this.box.clientHeight, w = this.state.mode === 'phone' ? Math.min(390, W) : Math.max(1200, W), z = Math.min(1, W / w);
        Object.assign(f.style, { width: w + 'px', height: H / z + 'px', transform: `scale(${z})`, marginLeft: Math.max(0, (W - w) / 2) + 'px' });
      };
    }
    componentDidMount() { this.ro = new ResizeObserver(this.fit); this.ro.observe(this.box); }
    componentDidUpdate(prev) { if (prev.value !== this.props.value) this.api?.set(plain(this.props.value)); }
    componentWillUnmount() { this.ro?.disconnect(); if (window.veHost === this.host) delete window.veHost; }
    render() {
      const page = this.props.field.get('page');
      return h('div', { className: 'xict-ve', ref: (x) => { this.box = x; } },
        h('iframe', { id: this.props.forID, src: new URL(`edit/${page}/index.html`, location.href.split('#')[0]).href, title: '페이지 편집 화면' }));
    }
  }
  CMS.registerWidget('xict-page', PageEditor);
  // 위쪽 막대(뒤로, 저장)만 남기고 화면을 꽉 채웁니다
  document.head.append(Object.assign(document.createElement('style'), { textContent: `
    .xict-ve { position: fixed; z-index: 3; inset: 56px 0 0; overflow: hidden; background: #C9D0DC; } .xict-ve iframe { display: block; border: 0; background: #fff; transform-origin: 0 0; }
  ` }));
})();
