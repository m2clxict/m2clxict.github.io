// 관리자 화면에 얹는 '쉬운 메뉴': 처음 쓰는 사람도 할 일을 눌러 바로 그 화면으로 갑니다.
// 저장하면 사이트에 반영됐는지(GitHub 의 공개된 배포 기록)도 알려 줍니다. 로그인 정보는 읽기만 하고 어디에도 보내지 않습니다.
(() => {
  const REPO = 'm2clxict/m2clxict.github.io';
  const MENU = [
    ['자주 하는 일', '', [
      ['소식 쓰기', '제목, 날짜, 사진', 'content/entries/news'],
      ['재학생 추가 · 수정', '사진, 연구 분야, 이메일', 'content/entries/members'],
      ['졸업생 추가 · 수정', '이름, 현 소속', 'content/entries/alumni'],
      ['논문 · 특허 추가', '국내외 저널, 학회, 특허', 'research'],
      ['연구 과제 추가', '과제명, 기간, 지원 기관', 'research/entries/projects'],
      ['교수님 정보', '경력, 활동, 수상', 'pages/entries/professor'],
    ]],
    ['페이지 꾸미기', '실제 사이트 화면 위에서 글을 눌러 고치고, 사진과 블록을 끌어 옮깁니다', [
      ['홈', '', 'layout/entries/home'], ['About', '', 'layout/entries/about'], ['Research', '', 'layout/entries/research'],
      ['Projects', '', 'layout/entries/projects'], ['Publications', '', 'layout/entries/publications'], ['Professor', '', 'layout/entries/professor'],
      ['Members', '', 'layout/entries/members'], ['Alumni', '', 'layout/entries/alumni'], ['News', '', 'layout/entries/news'],
    ]],
    ['글과 설정', '', [
      ['첫 화면 문구', '도시·지구 장면 위 글', 'pages/entries/home'],
      ['연구실 소개 글', '이름 풀이, 원칙, 주소', 'pages/entries/lab'],
      ['연구 분야 · 과제 상세', '그림, 연구 목표', 'pages/entries/research'],
    ]],
  ];
  const css = `
    .ez, .ez * { box-sizing: border-box; } .ez, .ez button, .ez-b, .ez-t { font-family: 'Noto Sans KR', system-ui, sans-serif; word-break: keep-all; }
    .ez-b { position: fixed; z-index: 90; left: 16px; bottom: 16px; padding: 13px 20px; border: 0; background: #0B0D12; color: #fff; font-size: 15px; font-weight: 700; cursor: pointer; } .ez-b:hover { background: #2C6BA5; } @media (max-width: 767px) { .ez-b { bottom: 68px; } }
    .ez { width: min(980px, 100vw); max-width: none; max-height: 100dvh; margin: auto; padding: clamp(20px, 4vw, 40px); border: 0; background: #fff; color: #0B0D12; overflow: auto; } .ez::backdrop { background: rgba(6, 8, 14, .6); }
    .ez h1 { margin: 0; font-size: 26px; letter-spacing: -.02em; } .ez .how { margin: 10px 0 0; padding: 0; font-size: 15px; line-height: 1.7; color: #4A5160; }
    .ez h2 { margin: 32px 0 12px; font-size: 17px; } .ez h2 small { margin-left: 10px; font-size: 14px; font-weight: 400; color: #4A5160; }
    .ez .g { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 210px), 1fr)); gap: 8px; } .ez .g.s { grid-template-columns: repeat(auto-fill, minmax(130px, 1fr)); }
    .ez .g button { min-height: 52px; padding: 13px 16px; border: 1px solid #C3C9D4; background: #fff; color: inherit; text-align: left; font-size: 16px; font-weight: 700; line-height: 1.4; cursor: pointer; } .ez .g button:hover, .ez .g button:focus-visible { border-color: #2C6BA5; background: #EAF3FB; outline: 0; }
    .ez .g span { display: block; margin-top: 2px; font-size: 13.5px; font-weight: 400; color: #4A5160; }
    .ez .x { position: sticky; float: right; top: 0; width: 44px; height: 44px; margin: -8px -8px 0 0; border: 0; background: #fff; color: inherit; font-size: 20px; cursor: pointer; }
    .ez-t { position: fixed; z-index: 95; left: 50%; top: 66px; translate: -50% 0; width: max-content; max-width: calc(100vw - 32px); padding: 14px 20px; background: #0B0D12; color: #fff; font-size: 15px; line-height: 1.6; box-shadow: 0 8px 30px rgba(11, 13, 18, .3); } .ez-t.ok { background: #17603A; } .ez-t.bad { background: #A3121D; }
    .ez-t a { margin-left: 12px; color: #fff; text-decoration: underline; } .ez-t button { margin-left: 12px; border: 0; background: none; color: inherit; font-size: 16px; cursor: pointer; }`;
  const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; };
  document.head.append(el('style', { textContent: css }));

  const d = el('dialog', { className: 'ez' });
  d.append(el('button', { className: 'x', type: 'button', ariaLabel: '닫기', textContent: '✕', onclick: () => d.close() }),
    el('h1', { textContent: '무엇을 고칠까요?' }),
    el('p', { className: 'how', textContent: '고칠 곳을 누르고, 내용을 바꾼 뒤, 오른쪽 위 저장을 누르면 끝입니다. 1~2분 뒤 사이트에 나옵니다.' }));
  for (const [title, sub, items] of MENU) {
    d.append(el('h2', { textContent: title }, sub && el('small', { textContent: sub })),
      el('div', { className: items.every((i) => !i[1]) ? 'g s' : 'g' }, ...items.map(([t, s, to]) =>
        el('button', { type: 'button', textContent: t, onclick: () => { d.close(); location.hash = '#/collections/' + to; } }, s && el('span', { textContent: s })))));
  }
  d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
  const b = el('button', { className: 'ez-b', type: 'button', textContent: '쉬운 메뉴', hidden: true, onclick: () => d.showModal() });
  document.body.append(d, b);

  // 로그인한 뒤에만 보입니다. 주소를 직접 고르지 않고 들어왔으면 쉬운 메뉴를 먼저 엽니다. 글을 고치는 화면에서는 버튼을 숨깁니다.
  let first = !/^#\/.+\/entries\//.test(location.hash);
  const user = () => { try { return !!localStorage.getItem('sveltia-cms.user'); } catch { return false; } };
  const ready = () => user() && /^#\/(collections|assets|workflow|config|search)/.test(location.hash);
  const sync = () => {
    const on = ready();
    b.hidden = !on || /\/(entries|new)(\/|$)/.test(location.hash);
    if (!on && d.open) d.close();
    if (on && first) { first = false; d.showModal(); }
  };
  addEventListener('hashchange', sync); setInterval(sync, 700);

  // 저장 뒤: 배포가 끝났는지 확인해서 알려 줍니다(최대 4분).
  let toast, run = 0;
  const say = (msg, cls = '', link) => {
    toast?.remove();
    toast = el('div', { className: 'ez-t ' + cls, role: 'status' }, msg, link && el('a', { href: link[1], target: '_blank', rel: 'noopener', textContent: link[0] }), el('button', { type: 'button', ariaLabel: '닫기', textContent: '✕', onclick: () => { run++; toast.remove(); } }));
    document.body.append(toast);
    if (cls === 'ok') { const t = toast; setTimeout(() => t.remove(), 8000); }
  };
  const LATE = '저장했습니다. 1~2분 뒤 사이트를 새로고침해 보세요.';
  const watch = async () => {
    if (window.xictDemo) return say('연습 저장을 마쳤습니다. 실제 관리자 페이지에서는 1~2분 뒤 사이트에 반영됩니다.', 'ok');
    const me = ++run, since = Date.now() - 20000;
    say('저장했습니다. 사이트에 반영하는 중입니다. 보통 1~2분 걸립니다.');
    for (let i = 0; i < 16; i++) {
      await new Promise((r) => setTimeout(r, 15000));
      if (me !== run) return;
      try {
        const r = await fetch(`https://api.github.com/repos/${REPO}/actions/runs?branch=main&event=push&per_page=5`, { headers: { accept: 'application/vnd.github+json' } });
        if (!r.ok) return say(LATE);
        const w = (await r.json()).workflow_runs.find((x) => Date.parse(x.created_at) > since);
        if (me !== run) return;
        if (!w || w.status !== 'completed' || w.conclusion === 'cancelled') continue;
        return w.conclusion === 'success'
          ? say('사이트에 반영됐습니다.', 'ok', ['사이트 보기', '../'])
          : say('반영하지 못했습니다. 방금 고친 칸 중 비었거나 형식이 다른 곳이 있는지 확인해 주세요. 사이트는 저장 전 모습 그대로입니다.', 'bad', ['자세히', w.html_url]);
      } catch { return say(LATE); }
    }
    say(LATE);
  };
  window.CMS?.registerEventListener?.({ name: 'postSave', handler: () => { watch(); } });
})();
