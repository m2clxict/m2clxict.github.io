// 관리자 화면: 입력한 값을 실제 사이트 화면에 바로 반영합니다.
// 바뀐 항목만 다시 그리고 나머지는 사이트가 만든 그대로 둡니다. 각 항목의 HTML 은 해당 부품(.astro)과 같게 맞춰 두었습니다.
import { esc } from '../lib/free-block';
import { boldNames } from '../lib/names';
type R = Record<string, any>;
export type LiveData = { name: string; page?: string; base: string; value: any; names: string[]; at?: number[]; kind?: string };
/** 화면(ROOT) 안에서 name 자료를 그리는 함수를 만듭니다. 돌려준 함수에 새 값을 주면 화면이 바뀌고, 처음 바뀐 곳을 돌려줍니다. */
export function createLive(D: LiveData, ROOT: ParentNode = document) {
  let asset: ((p: string) => string | undefined) | undefined;
  const $ = <T extends HTMLElement = HTMLElement>(s: string, r: ParentNode = ROOT) => r.querySelector<T>(s);
  const $$ = (s: string, r: ParentNode = ROOT) => [...r.querySelectorAll<HTMLElement>(s)];
  const src = (p: string) => (/^(blob:|data:|https?:)/.test(p) ? p : asset?.(p) || D.base.replace(/\/$/, '') + p);
  const blankish = (v: any) => v === undefined || v === null || v === '' || v === false || (Array.isArray(v) && !v.length);
  const canon = (v: any): string => (Array.isArray(v) ? `[${v.map(canon)}]` : v && typeof v === 'object' ? `{${Object.keys(v).sort().filter((k) => !blankish(v[k])).map((k) => k + ':' + canon(v[k]))}}` : String(v ?? '').trim());
  const s = (v: any) => esc(v === undefined || v === null ? '' : String(v));
  const arr = (v: any): any[] => (Array.isArray(v) ? v : v ? [v] : []).filter((x) => !blankish(x));
  // 부품 안에서만 듣는 스타일(data-astro-cid-…)을 새로 만든 HTML 에도 붙입니다
  const cids = (e: Element) => [...e.attributes].map((a) => a.name).filter((n) => n.startsWith('data-astro-cid'));
  const html = (e: HTMLElement, h: string) => { const c = cids(e); e.innerHTML = h; e.querySelectorAll('*').forEach((x) => c.forEach((n) => x.setAttribute(n, ''))); return e; };

  let hit: HTMLElement | null = null, first = true;
  const changed = (e: HTMLElement | null | undefined) => { if (e && !hit) hit = e; };
  /** 글자 하나: 값이 달라졌을 때만 */
  const text = (e: HTMLElement | null, v: any, h?: string) => { if (!e) return; const n = h ?? s(v), k = '§' + n; if ((e as any)._v === k) return; const fresh = (e as any)._v === undefined && (h ? false : e.textContent!.trim() === String(v ?? '').trim()); (e as any)._v = k; if (fresh) return; html(e, n); e.style.display = n ? '' : 'none'; changed(e); };

  // ── 목록 ────────────────────────────────────────────────
  type Spec = { els: () => HTMLElement[]; order: (l: R[]) => number[]; fill: (e: HTMLElement, x: R) => void; place: (els: HTMLElement[], l: R[]) => void };
  const made = new Map<string, { of: Map<string, HTMLElement[]>; proto: HTMLElement }>();
  function list(id: string, spec: Spec, base: R[], now: R[]) {
    if (!made.has(id)) {
      const els = spec.els(), of = new Map<string, HTMLElement[]>();
      spec.order(base).forEach((bi, i) => { if (els[i]) { const k = canon(base[bi]); of.set(k, [...(of.get(k) ?? []), els[i]]); } });
      if (!els[0]) return;
      made.set(id, { of, proto: els[0].cloneNode(true) as HTMLElement });
    }
    const m = made.get(id)!, used = new Set<HTMLElement>(), ord = spec.order(now), sorted = ord.map((i) => now[i]);
    const els = sorted.map((x) => {
      const k = canon(x); let e = (m.of.get(k) ?? []).find((y) => !used.has(y));
      if (!e) { e = m.proto.cloneNode(true) as HTMLElement; spec.fill(e, x); m.of.set(k, [...(m.of.get(k) ?? []), e]); if (!first) changed(e); }
      used.add(e); return e;
    });
    spec.place(els, sorted);
  }
  const last = (k: string) => (k === '—' ? '~' : k); // 연도를 아직 안 쓴 새 글은 맨 위에
  const same = (l: R[]) => l.map((_, i) => i);
  const put = (c: HTMLElement | null, els: HTMLElement[]) => { if (!c) return; if (c.children.length !== els.length || els.some((e, i) => c.children[i] !== e)) c.replaceChildren(...els); };
  /** 연도별 묶음 */
  const groups = (wrap: () => HTMLElement, box: string, head: string, inner: string, key: (x: R) => string, first_?: string) => {
    let proto: HTMLElement | null = null; const all = new Map<string, HTMLElement>();
    return (els: HTMLElement[], l: R[]) => {
      const w = wrap(); if (!proto) { $$(box, w).forEach((g) => { all.set($(head, g)!.textContent!.trim(), g); proto ??= g.cloneNode(true) as HTMLElement; }); }
      const by = new Map<string, HTMLElement[]>(); l.forEach((x, i) => { const k = key(x); by.set(k, [...(by.get(k) ?? []), els[i]]); });
      const keys = [...by.keys()].sort((a, b) => (a === first_ ? -1 : b === first_ ? 1 : last(b).localeCompare(last(a))));
      const gs = keys.map((k) => { let g = all.get(k); if (!g) { g = proto!.cloneNode(true) as HTMLElement; $(head, g)!.textContent = k; all.set(k, g); } put($(inner, g), by.get(k)!); return g; });
      const old = $$(box, w).filter((x) => !gs.includes(x)); old.forEach((x) => x.remove()); gs.forEach((g, i) => { const at = $$(box, w)[i]; if (at !== g) w.insertBefore(g, at ?? null); });
    };
  };

  // ── 화면별 ──────────────────────────────────────────────
  const ini = (n = '') => (/[가-힣]/.test(n) ? n.slice(-2) : n.split(/\s+/).map((w) => w[0] ?? '').join('').slice(0, 2).toUpperCase());
  const PROG: R = { phd: ['Ph.D. Student', '박사과정', 0], integrated: ['Integrated M.S./Ph.D.', '석박통합과정', 1], ms: ['M.S. Student', '석사과정', 2], undergrad: ['Undergraduate Researcher', '학부연구생', 3] };
  const bold = boldNames(D.names);
  const li = (k: string, v: any, sub?: any) => `<span class="mono k">${s(k)}</span><span>${s(v)}${sub ? `<small>${s(sub)}</small>` : ''}</span>`;
  const today = new Date().toISOString().slice(0, 10).replace(/-/g, '.');
  const joins = (v: R) => arr(v.items).filter((m) => m.contact && m.email);
  const box = (e: HTMLElement | null, on: boolean) => { if (e) e.style.display = on ? '' : 'none'; };

  const SHOW: Record<string, (v: R, b: R) => void> = {
    members: (v, b) => D.page === 'home' ? list('jc', { els: () => $$('.contacts > li'), order: same, fill: (e, m) => { $('.who', e)!.innerHTML = `<b>${s(m.name)}</b><span>${s(PROG[m.program]?.[1])}</span>`; html($('.who', e)!, $('.who', e)!.innerHTML); const t = $('.em', e)!; [...t.childNodes].forEach((n) => { if (n.nodeType === 3) n.remove(); }); t.append(m.email ?? ''); }, place: (els) => { const c = $('.contacts'); if (c) put(c, [...$$('.contacts > li').slice(0, 1), ...els]); } }, [{ professor: 1 }, ...joins(b)], joins(v)) : list('m', {
      els: () => $$('.mlist > .mem'), order: (l) => same(l).sort((x, y) => (PROG[l[x].program]?.[2] ?? 9) - (PROG[l[y].program]?.[2] ?? 9)),
      fill: (e, m) => {
        const p = PROG[m.program] ?? ['', '', 9];
        $('.pic', e)!.innerHTML = m.photo ? `<img src="${s(src(m.photo))}" alt="">` : `<div class="ph">${s(ini(m.name))}</div>`;
        $('.info', e)!.innerHTML = `<h3>${s(m.name) || '이름'}${m.name_en ? `<span class="mono">${s(m.name_en)}</span>` : ''}</h3><p class="prog">${p[1]} · <span class="mono">${p[0]}</span></p><p class="dep">${s(m.department)}${m.since ? ` · ${s(m.since)} ~` : ''}</p>${arr(m.interests).length ? `<div class="ri"><p class="mono">Research interests</p><p>${s(arr(m.interests).join(', '))}</p></div>` : ''}${m.email ? `<a class="mail mono">${s(m.email)}</a>` : ''}`;
      }, place: (els) => put($('.mlist'), els),
    }, b.items, arr(v.items)),
    alumni: (v, b) => list('a', { els: () => $$('.alum > li'), order: same, fill: (e, a) => { const x = [a.degree, a.year].filter(Boolean).join(' · '); e.innerHTML = `<b>${s(a.name) || '이름'}</b><span>${s(a.affiliation) || '—'}</span>${x ? `<small class="mono">${s(x)}</small>` : ''}`; }, place: (els) => put($('.alum'), els) }, b.items, arr(v.items)),
    news: (v, b) => D.page === 'home' ? list('hn', {
      els: () => $$('.ngrid > .nc'), order: (l) => same(l).sort((x, y) => String(l[y].date ?? '').localeCompare(String(l[x].date ?? ''))).slice(0, 8),
      fill: (e, n) => void html(e, `<p class="cat">${s(String(n.category ?? '').toUpperCase())}</p><h3>${s(n.title) || '제목'}</h3><p class="date">${s(String(n.date ?? '').split('-').join('. '))}</p>${n.image ? `<div class="ph"><img src="${s(src(n.image))}" alt=""></div>` : ''}`),
      place: (els) => put($('.ngrid'), els),
    }, b.items, arr(v.items)) : list('n', {
      els: () => $$('.ngrid > .nc'), order: (l) => same(l).sort((x, y) => String(l[y].date ?? '').localeCompare(String(l[x].date ?? ''))),
      fill: (e, n) => { const im = [n.image, ...arr(n.gallery)].filter(Boolean); html(e, `<p class="cat">${s(String(n.category ?? '').toUpperCase())}</p><h3>${s(n.title) || '제목'}</h3>${n.detail ? `<p class="det">${s(n.detail)}</p>` : ''}<p class="date">${s(String(n.date ?? '').split('-').join('. '))}</p>${n.image ? `<div class="ph sl"><div class="track">${im.map((p) => `<a class="slide"><img src="${s(src(p))}" alt=""></a>`).join('')}</div>${im.length > 1 ? `<div class="dots">${im.map((_, k) => `<button type="button" class="dot${k ? '' : ' on'}"></button>`).join('')}</div>` : ''}</div>` : ''}`); },
      place: placeNews,
    }, b.items, arr(v.items)),
    projects: (v, b) => {
      const on = (p: R) => String(p.end ?? '9') >= today, per = (p: R) => `${String(p.start ?? '').slice(0, 7)} – ${String(p.end ?? '').slice(0, 7)}`;
      const fill = (cls: string) => (e: HTMLElement, p: R) => void html(e, `<div class="when mono">${s(per(p))}</div><div class="what"><h2>${s(p.title) || '과제명'}</h2>${p.parent ? `<p class="sm">본 과제: ${s(p.parent)}</p>` : ''}<p class="sm">${s(p.funder)}${p.program ? ` / ${s(p.program)}` : ''}${p.number ? `<span class="mono"> · ${s(p.number)}</span>` : ''}</p></div>${p.role ? `<span class="pill ${cls}">${s(p.role)}</span>` : ''}`);
      const a = $('.list')!.closest<HTMLElement>('.section')!, z = $('.yr .list')!.closest<HTMLElement>('.section')!, now = arr(v.items);
      list('po', { els: () => $$('.row', a), order: same, fill: fill('blue'), place: (els) => put($('.list', a), els) }, b.items.filter(on), now.filter(on));
      // 완료 과제: 화면은 연도별이므로 항목 순서를 연도 내림차순으로 맞춥니다
      const yr = (l: R[]) => same(l).sort((x, y) => String(l[y].end).slice(0, 4).localeCompare(String(l[x].end).slice(0, 4)));
      list('pd', { els: () => $$('.row', z), order: yr, fill: fill('gray'), place: placeDone }, b.items.filter((p: R) => !on(p)), now.filter((p) => !on(p)));
      $('.label', a)!.textContent = `Ongoing · ${now.filter(on).length}`; $('.label', z)!.textContent = `Completed · ${now.filter((p) => !on(p)).length}`;
    },
    professor: (v, b) => {
      text($('.prof h2'), 0, `${s(v.name)}, ${s(v.degree)}`); text($('.prof .lead'), 0, `${s(v.name_ko)} 교수 · ${s(v.title)}`);
      text($('.prof dl'), 0, `<div><dt>Email</dt><dd>${s(v.email)}</dd></div>${v.office ? `<div><dt>Office</dt><dd>${s(v.office)}</dd></div>` : ''}${v.office_hour ? `<div><dt>Office hour</dt><dd>${s(v.office_hour)}</dd></div>` : ''}`);
      if ((v.photo ?? '') !== (b.photo ?? '') || made.has('photo')) { made.set('photo', null as any); text($('.prof .photo'), 0, v.photo ? `<img src="${s(src(v.photo))}" alt="">` : `<div class="ph">${s(ini(v.name))}</div>`); }
      const rows = (id: string, sel: string, now: R[], base: R[], f: (x: R) => string) => list(id, { els: () => $$(`${sel} > li`), order: same, fill: (e, x) => { e.innerHTML = f(x); }, place: (els) => put($(sel), els) }, base, now);
      rows('ca', '#career ul', arr(v.career), arr(b.career), (c) => li(c.period, c.org)); rows('ed', '#education ul', arr(v.education), arr(b.education), (c) => li(c.year, c.degree, c.school));
      rows('aw', '#awards ul', arr(v.awards), arr(b.awards), (c) => li(c.date, c.title, c.by)); rows('me', '#membership ul', arr(v.membership), arr(b.membership), (c) => li(`${c.since ?? ''} –`, c.org));
      const cur = (a: R) => /present|현재/i.test(a.period ?? ''), ag = $$('#activity .ag'); if (ag[0]) ag[0].id = 'ag0'; if (ag[1]) ag[1].id = 'ag1';
      rows('a0', '#ag0 ul', arr(v.activity).filter(cur), arr(b.activity).filter(cur), (c) => li(c.period, c.role)); rows('a1', '#ag1 ul', arr(v.activity).filter((a) => !cur(a)), arr(b.activity).filter((a) => !cur(a)), (c) => li(c.period, c.role));
    },
    research: (v, b) => {
      const secs = D.page === 'home' || D.page === 'about' ? [] : $$('.section').filter((x) => $('.proj', x) || /과제/.test($('h2', x)?.textContent ?? ''));
      (['ongoing', 'completed'] as const).forEach((st, i) => { const w = $('.wrap', secs[i]); if (!w) return;
        list('r' + i, { els: () => $$('.proj', w), order: same, fill: (e, p) => html(e, `<div class="meta"><span class="pill ${String(p.funder).includes('ETRI') ? 'red' : 'blue'}">${s(p.funder)}</span><span class="mono period">${s(p.period)}</span></div><div class="body"><h3>${s(p.title) || '과제명'}</h3>${p.subtitle ? `<p class="subt">${s(p.subtitle)}</p>` : ''}<div class="chips kw">${arr(p.keywords).map((k) => `<span class="chip">${s(k)}</span>`).join('')}</div><ul>${arr(p.goals).map((g) => `<li>${s(g)}</li>`).join('')}</ul>${figs(arr(p.figures).map((f) => (typeof f === 'string' ? { src: f } : f)).filter((f) => f.src))}</div>`) as any, place: (els) => { $$('.proj', w).forEach((x) => { if (!els.includes(x)) x.remove(); }); els.forEach((x, k) => { const at = $$('.proj', w)[k]; if (at !== x) w.insertBefore(x, at ?? null); }); } }, b.featured.filter((p: R) => p.status === st), arr(v.featured).filter((p) => p.status === st)); });
      list('ar', { els: () => $$('.areas > .area'), order: same, fill: (e, a) => html(e, `<span class="num"></span><h3>${s(a.title) || '분야'}</h3>${arr(a.tags).length ? `<div class="chips">${arr(a.tags).map((t) => `<span class="chip">${s(t)}</span>`).join('')}</div>` : ''}`) as any, place: (els) => { put($('.areas'), els); els.forEach((e, i) => { $('.num', e)!.textContent = String(i + 1).padStart(2, '0'); }); } }, b.areas, arr(v.areas));
      list('dr', { els: () => $$('.dirs:not(.principles) > li'), order: same, fill: (e, a) => html(e, `<span class="mono"></span><b>${s(a.title)}</b>`) as any, place: (els) => { const c = $('.dirs:not(.principles)'); if (!c) return; put(c, els); els.forEach((e, i) => { $('.mono', e)!.textContent = String(i + 1).padStart(2, '0'); }); } }, b.areas, arr(v.areas));
      const on = (l: R[]) => l.filter((p) => p.status === 'ongoing');
      list('pw', { els: () => $$('.prow'), order: same, fill: (e, p) => { $('.pmeta', e)!.innerHTML = `<span class="pill ${String(p.funder).includes('ETRI') ? 'red' : 'blue'}">${s(p.funder)}</span><span class="mono per">${s(String(p.period ?? '').replace(/\.\d{2}(?= –|$)/g, ''))}</span>`; $('.pbody', e)!.innerHTML = `<h3>${s(p.title) || '과제명'}</h3><p class="mono">${s(arr(p.keywords).slice(0, 5).join(' · '))}</p>`; html($('.pmeta', e)!, $('.pmeta', e)!.innerHTML); html($('.pbody', e)!, $('.pbody', e)!.innerHTML); }, place: (els) => { const w = $('[data-b="projects"] .wrap'); if (!w) return; $$('.prow', w).forEach((x) => { if (!els.includes(x)) x.remove(); }); els.forEach((x, i) => { x.classList.toggle('last', i === els.length - 1); const at = $$('.prow', w)[i]; if (at !== x) w.insertBefore(x, at ?? null); }); } }, on(b.featured), on(arr(v.featured)));
    },
    lab: (v, b) => {
      const H = $('.page-top h1'); if (H && ((v.title ?? '') !== b.title || (H as any)._v)) text(H, v.title); text($('.page-top .lead'), v.lead);
      const NONE = document.createElement('div'), one = (t: string) => $(`[data-b="${t}"]`) ?? NONE;
      // 이름 풀이: 로고 글씨(xICT, M2CL)는 이미 그려진 모양을 다시 씁니다
      if (one('names') !== NONE && (canon(v.names) !== canon(b.names) || made.has('names'))) {
        const L = (made.get('names') as any) ?? (() => { const m: R = {}; b.names.forEach((g: R, i: number) => { const e = $$('.ng', one('names'))[i]; m[g.heading] = $('.ngh b', e)!.innerHTML; g.letters.forEach((c: R, k: number) => { m[g.heading + '|' + c.letter] = $$('.nm b', e)[k].innerHTML; }); }); return m; })(); made.set('names', L);
        const holder = $$('.ng', one('names')), lead = $('.lead', one('names'))!, cid = cids(lead), k = canon(v.names);
        if ((lead as any)._n !== k) { (lead as any)._n = k; holder.forEach((x) => x.remove());
          arr(v.names).forEach((g) => { const n = arr(g.letters).length, c = n <= 5 ? Math.max(n, 1) : Math.min(5, Math.ceil(n / 2)), e = document.createElement('div'); e.className = 'ng'; cid.forEach((a) => e.setAttribute(a, ''));
            html(e, `<p class="ngh"><b>${L[g.heading] ?? s(g.heading)}</b>${g.note ? `<span>${s(g.note)}</span>` : ''}</p><div class="name" data-n="${c}" style="--n:${c}">${arr(g.letters).map((x) => `<div class="nm"><b>${L[g.heading + '|' + x.letter] ?? s(x.letter)}</b><span class="en">${s(x.en)}</span>${x.ko ? `<span class="ko">${s(x.ko)}</span>` : ''}</div>`).join('')}</div>`); lead.before(e); });
          changed($('.ng', one('names'))); }
      }
      text($('.lead', one('names')), v.intro); text($('[data-b="intro"] .lead'), v.home_intro); text($('.stats b', one('intro')), v.since);
      const pr = one('principles'); text($('.labname', pr), v.principles_title);
      list('pr', { els: () => $$('.principles li', pr), order: same, fill: (e, x) => html(e, `<span class="mono"></span><div><b>${s(x.title)}</b><p>${s(x.body)}</p></div>`) as any, place: (els) => { put($('.principles', pr), els); els.forEach((e, i) => { $('.mono', e)!.textContent = String(i + 1).padStart(2, '0'); }); } }, b.principles, arr(v.principles));
      list('ph', { els: () => $$('[data-b="intro"] .pillar'), order: same, fill: (e, x) => html(e, `<span class="num"></span><h4>${s(x.title)}</h4><p>${s(x.body)}</p>`) as any, place: (els) => { put($('[data-b="intro"] .pillars'), els); els.forEach((e, i) => { $('.num', e)!.textContent = String(i + 1).padStart(2, '0'); }); } }, b.principles, arr(v.principles));
      const st = $$('.stats > div', one('stats')); if (st[0]) { text($('b', st[0]), v.since); ['since', 'journals', 'projects', 'patents'].forEach((k, i) => text($('span', st[i]), v.stat_labels?.[k])); }
      const c = $$('.contact > div', one('contact')), C = v.contact ?? {}; if (c[0]) { text($('.pre', c[0]), C.address); text($('.en', c[0]), C.address_en); text($('.pre', c[1]), C.rooms); }
    },
    home: (v, b) => {
      const I = v.intro ?? {}; if (D.page === 'home') { text($('.ve-hero p'), I.eyebrow); text($('.ve-hero h1'), 0, `${s(I.line1)}<br>${s(I.line2)} <em>${s(I.highlight)}</em>`); return; } text($('.ch0 .eyebrow'), I.eyebrow); text($('.ch0 h1'), 0, `${s(I.line1)}<br>${s(I.line2)} <span>${s(I.highlight)}</span>`); text($('.ch0 .sub'), I.sub);
      const br = (t: any) => s(t).replace(/&lt;br\s*\/?&gt;/g, '<br>');
      $$('.chap').forEach((e, i) => { const c = v.chapters?.[i], o = b.chapters[i]; if (!c) return; const was = hit;
        if (c.label !== o.label || (e as any)._l) { (e as any)._l = 1; text($('.clabel', e), 0, `<span>${s(c.num)}</span><span class="ln"></span>${s(c.label)}`); }
        text($('h2', e), 0, br(c.title)); text($('.cbody', e), 0, br(c.body)); text($('.ctag', e), c.tag);
        if (!first && hit && hit !== was) { hit = null; go(i + 1); } });
      if (hit && !first) { hit = null; go(0); }
    },
  };
  const figs = (f: R[]) => (f.length ? `<div class="figs${f.length > 1 ? ' many' : ''}${f.length % 2 ? '' : ' even'}">${f.map((x, k) => `<figure class="fig"><button type="button" class="zoom"><img src="${s(src(x.src))}" alt=""></button><figcaption><span class="mono">FIG. ${k + 1}</span>${s(x.caption)}</figcaption></figure>`).join('')}</div>` : '');
  function placeNews(els: HTMLElement[], l: R[]) { gNews(els, l); }
  const gNews = groups(() => $('.yr')!.parentElement!, '.yr', 'h2', '.ngrid', (n) => String(n.date ?? '').slice(0, 4) || '날짜 없음');
  let doneWrap: HTMLElement; const gDone = groups(() => (doneWrap ??= $('.yr')!.parentElement!), '.yr', 'h3', '.list', (p) => String(p.end ?? '').slice(0, 4));
  function placeDone(els: HTMLElement[], l: R[]) { gDone(els, l); }
  const go = (i: number) => { const t = $('.track')!; scrollTo({ top: t.offsetTop + D.at[i] * (t.offsetHeight - innerHeight), behavior: 'instant' }); };

  // 논문·특허
  const ST: R = { granted: ['등록', 'blue'], filed: ['출원', 'gray'], pct: ['PCT', 'red'] };
  const pk = D.kind === 'patent' ? (p: R) => String(p.date ?? '').slice(0, 4) || '—' : (p: R) => (p.status === 'under-review' ? 'Under review' : String(p.year || '—'));
  let pubWrap: HTMLElement; const gPub = groups(() => (pubWrap ??= $('[data-yr]')!.parentElement!), '[data-yr]', 'h3', 'ol', pk, 'Under review');
  const byYear = (l: R[]) => { const k = l.map(pk); return same(l).sort((a, b) => (k[a] === k[b] ? 0 : k[a] === 'Under review' ? -1 : k[b] === 'Under review' ? 1 : last(k[b]).localeCompare(last(k[a])))); };
  const pubs = (v: R, b: R) => list('p', { els: () => $$('[data-yr] ol > li'), order: byYear, place: gPub, fill: (e, p) => void html(e, D.kind === 'patent'
    ? `<p class="t">${s(p.title) || '발명의 명칭'}</p>${p.title_en ? `<p class="a">${s(p.title_en)}</p>` : ''}${p.inventors ? `<p class="a">${bold(s(p.inventors))}</p>` : ''}<p class="v"><span class="mono">${s(p.number)}</span> · <span class="mono">${s(p.date)}</span><span class="pill ${ST[p.status]?.[1] ?? ''}">${ST[p.status]?.[0] ?? ''}</span></p>`
    : `<p class="t">${s(p.title) || '제목'}</p><p class="a">${bold(s(p.authors))}</p><p class="v">${s(p.venue)}${p.index ? `<span class="pill blue">${s(p.index)}</span>` : ''}${p.status === 'under-review' ? '<span class="pill gray">Under review</span>' : ''}${p.doi ? '<a class="doi mono">DOI</a>' : ''}${p.url ? '<a class="doi mono">LINK</a>' : ''}</p>`) }, b.items, arr(v.items));


  return (v: R, a?: typeof asset): HTMLElement | null => { asset = a ?? asset; hit = null; (SHOW[D.name] ?? pubs)(v, D.value); const h = first ? null : hit; first = false; return h; };
}
let timer = 0;
/** 방금 바뀐 곳을 보여 줍니다 */
export function flash(e: HTMLElement | null) {
  if (!e?.isConnected) return; clearTimeout(timer); document.querySelectorAll('.lv-hit').forEach((x) => x.classList.remove('lv-hit', 'out'));
  const r = e.getBoundingClientRect(); if (r.top < 90 || r.bottom > innerHeight) e.scrollIntoView({ block: r.height > innerHeight * .7 ? 'start' : 'center', behavior: 'instant' });
  e.classList.add('lv-hit'); timer = window.setTimeout(() => e.classList.add('out'), 1200);
}
