// 저장하면 사이트에 반영됐는지(GitHub 의 공개된 배포 기록)를 화면 위쪽에 알려 줍니다.
(() => {
  const REPO = 'm2clxict/m2clxict.github.io';
  const css = `
    .ez-t, .ez-t button { font-family: 'Noto Sans KR', system-ui, sans-serif; word-break: keep-all; }
    .ez-t { position: fixed; z-index: 130; left: 50%; top: 66px; translate: -50% 0; width: max-content; max-width: calc(100vw - 32px); padding: 14px 20px; background: #0B0D12; color: #fff; font-size: 15px; line-height: 1.6; box-shadow: 0 8px 30px rgba(11, 13, 18, .3); } .ez-t.ok { background: #17603A; } .ez-t.bad { background: #A3121D; }
    @media (max-width: 900px) { .ez-t { top: auto; bottom: 76px; } }
    .ez-t a { margin-left: 12px; color: #fff; text-decoration: underline; } .ez-t button { margin-left: 12px; border: 0; background: none; color: inherit; font-size: 16px; cursor: pointer; }`;
  const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; };
  document.head.append(el('style', { textContent: css }));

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
  if (window.xictPanel) return; // 편집 화면 오른쪽 칸에서는 바깥 화면이 알려 줍니다
  window.xictWatch = watch;
  window.CMS?.registerEventListener?.({ name: 'postSave', handler: () => { if (!window.xictSaving) watch(); } });
})();
