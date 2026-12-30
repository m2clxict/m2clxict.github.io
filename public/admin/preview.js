// 관리자 화면 오른쪽 '미리보기': 페이지 꾸미기에서 글·사진 블록이 사이트에 어떻게 보일지 바로 보여 줍니다.
// 구조는 src/components/FreeBlock.astro 와 같아야 합니다(모양은 /admin/site.css = 사이트 스타일 그대로).
(() => {
  const h = window.h, FREE = ['text', 'photo', 'split', 'gallery', 'video'];
  // 고정 블록은 내용 대신 이름표로 자리만 보여 줍니다
  const FIXED = {
    intro: ['연구실 소개 문구 · 숫자 · 원칙', 'white'], areas: ['연구 분야', 'dark'], projects: ['진행 중인 연구과제', 'white'], news: ['최근 소식', 'gray'], join: ['학생 모집 · 연락처', 'blue'],
    names: ['이름 풀이 · 소개 글', 'auto'], principles: ['연구 원칙', 'auto'], stats: ['숫자로 보기', 'auto'], directions: ['연구 방향', 'auto'], contact: ['주소 · 연락처', 'auto'], main: ['이 페이지의 본문', 'white'],
  };
  const yt = (v) => (String(v || '').match(/(?:youtu\.be\/|[?&]v=|\/(?:embed|shorts|live)\/)([\w-]{11})/) || [])[1];
  // 글: 굵게·기울임·링크·목록·소제목만 바꿔 보여 줍니다. 글자는 모두 이스케이프한 뒤 표시를 바꿉니다.
  const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const inline = (t) => esc(t).replace(/\\([*_[\]()~`>#.!+-])/g, '$1').replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>').replace(/(^|\W)_([^_\n]+)_(?=\W|$)/g, '$1<em>$2</em>').replace(/\[([^\]]+)\]\((https?:[^)\s]+|\/[^)\s]*|mailto:[^)\s]+)\)/g, '<a href="$2">$1</a>');
  const md = (t) => String(t || '').split(/\n{2,}/).map((p) => {
    const ls = p.split('\n');
    if (/^#{1,6} /.test(p)) return '<h3>' + inline(p.replace(/^#+ /, '')) + '</h3>';
    if (ls.every((l) => /^\s*[-*] /.test(l))) return '<ul>' + ls.map((l) => '<li>' + inline(l.replace(/^\s*[-*] /, '')) + '</li>').join('') + '</ul>';
    if (ls.every((l) => /^\s*\d+\. /.test(l))) return '<ol>' + ls.map((l) => '<li>' + inline(l.replace(/^\s*\d+\. /, '')) + '</li>').join('') + '</ol>';
    return p.trim() ? '<p>' + ls.map((l) => inline(l.replace(/\\$/, ''))).join('<br>') + '</p>' : '';
  }).join('');
  // 고친 블록이 미리보기에 보이도록 그쪽으로 넘깁니다
  let was = null;
  const follow = (page, blocks, doc) => {
    const now = blocks.map((b) => JSON.stringify(b));
    if (was && was.page === page) {
      const i = now.findIndex((x, k) => x !== was.now[k]);
      if (i >= 0) setTimeout(() => doc.querySelector(`[data-i="${i}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 60);
    }
    was = { page, now };
  };
  const make = (page) => function Preview({ entry, getAsset, document: doc }) {
    const data = entry.get('data').toJS();
    follow(page, (data.blocks || []).filter(Boolean), doc);
    const src = (v) => { const a = v && getAsset(v); return a ? String(a.url || a) : v; };
    let prev = '';
    const tx = (b) => (b.label || b.title || b.body) && h('div', { className: 'fb-tx' },
      b.label && h('p', { className: 'label' }, b.label),
      b.title && h('h2', { className: 'h-ko fb-pre' }, b.title),
      b.body && h('div', { className: 'fb-body', dangerouslySetInnerHTML: { __html: md(b.body) } }),
      b.button_text && b.button_link && h('span', { className: 'btn btn-dark fb-btn' }, b.button_text));
    const empty = (t) => h('div', { className: 'pv-empty' }, t);
    const fig = (b, size) => h('figure', { className: 'fb-fig', 'data-size': size }, b.image ? h('img', { src: src(b.image), alt: '' }) : empty('사진을 골라 주세요'), b.caption && h('figcaption', null, b.caption));
    const free = (b) => {
      if (b.type === 'split') return h('div', { className: 'fb-two', 'data-side': b.side || 'right', 'data-share': b.share || '50' }, tx(b) || h('div', { className: 'fb-tx' }, empty('제목과 글을 적어 주세요')), fig(b));
      if (b.type === 'photo') return [tx(b), fig(b, b.size || 'normal')];
      if (b.type === 'gallery') { const im = [].concat(b.images || []).filter(Boolean); return [tx(b), im.length ? h('div', { className: 'fb-grid', 'data-cols': b.cols || 3, 'data-crop': b.crop === false ? '0' : '1' }, im.map((s, i) => h('span', { className: 'fb-z', key: i }, h('img', { src: src(s), alt: '' })))) : empty('사진들을 골라 주세요')]; }
      if (b.type === 'video') return [tx(b), h('figure', { className: 'fb-fig', 'data-size': b.size || 'normal' }, h('div', { className: 'fb-vid' }, yt(b.video) ? h('img', { src: 'https://i.ytimg.com/vi/' + yt(b.video) + '/hqdefault.jpg', alt: '' }) : empty('유튜브 주소를 붙여 넣어 주세요')), b.caption && h('figcaption', null, b.caption))];
      return tx(b) || empty('제목이나 글을 적어 주세요');
    };
    return h('main', { className: 'pv' },
      page === 'home' && h('div', { className: 'pv-fix pv-dark' }, h('b', null, '맨 위 도시 · 지구 장면'), h('span', null, '항상 맨 처음에 나옵니다')),
      data.top && h('section', { className: 'page-top' }, h('div', { className: 'wrap' }, data.top.label && h('p', { className: 'label' }, data.top.label), h('h1', { className: 'h-en' }, data.top.title), data.top.lead && h('p', { className: 'lead fb-pre' }, data.top.lead))),
      (data.blocks || []).filter(Boolean).map((b, i) => {
        const isFree = FREE.includes(b.type), want = isFree ? b.bg || 'auto' : (FIXED[b.type] || ['', 'white'])[1];
        if (b.show === false) return h('div', { className: 'pv-off', 'data-i': i, key: i }, '숨김: ' + (b.title || (FIXED[b.type] || ['글·사진 블록'])[0]));
        const tone = want === 'auto' ? (prev === 'white' ? 'gray' : 'white') : want; prev = tone;
        if (!isFree) return h('div', { className: 'pv-fix pv-' + tone, 'data-i': i, key: i }, h('b', null, (FIXED[b.type] || [b.type])[0]), b.title && h('span', null, b.title));
        return h('section', { className: 'section fb' + (tone === 'gray' ? ' alt' : tone === 'dark' ? ' dark' : ''), 'data-i': i, key: i }, h('div', { className: `wrap fb-${b.type} al-${b.align || 'left'}` }, free(b)));
      }));
  };
  CMS.registerPreviewStyle(new URL('site.css', location.href.split('#')[0]).href);
  CMS.registerPreviewStyle(`
    .pv { zoom: .62; --pad: 48px; } .pv .fb-tx .h-ko { font-size: 38px; }
    .pv .page-top { padding: 48px 0 36px; } .pv .section { padding: 56px 0; } .pv .page-top h1 { font-size: 40px; }
    .pv-fix { display: flex; flex-wrap: wrap; gap: 4px 16px; align-items: baseline; padding: 34px var(--pad); border-bottom: 1px dashed #C3C9D4; } .pv-fix b { font-size: 18px; } .pv-fix span { font-size: 14px; opacity: .7; white-space: pre-line; }
    .pv-gray { background: var(--bg2); } .pv-dark { background: #0B0D12; color: #fff; } .pv-blue { background: var(--blue); }
    .pv-off { padding: 12px var(--pad); font-size: 14px; color: #6B7280; background: repeating-linear-gradient(135deg, #fff 0 8px, #F1F3F7 8px 16px); }
    .pv-empty { display: grid; place-items: center; min-height: 160px; border: 2px dashed #C3C9D4; color: #6B7280; font-size: 15px; }
    .pv .fb-vid img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
  `, { raw: true });
  for (const p of ['home', 'about', 'research', 'projects', 'publications', 'professor', 'members', 'alumni', 'news']) CMS.registerPreviewTemplate(p, make(p));
})();
