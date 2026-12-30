// 관리자 페이지: 실제 사이트 화면 위에서 바로 고치기
// 값은 { top?, blocks[] } 하나이고, 바뀔 때마다 host.onChange 로 관리자 프로그램에 넘깁니다. 저장·업로드는 관리자 프로그램이 합니다.
import { FREE, freeHTML, youtubeId, type Free } from '../lib/free-block';
import { createLive, flash } from './live';

type B = Free & { type: string; count?: number; [k: string]: any };
type Item = { k: number; b: B; el?: HTMLElement };
type Host = {
  value?: any; onChange?: (v: any) => void; addFile?: (f: File) => Promise<string>; pickFile?: (o: any) => Promise<any>;
  asset?: (p: string) => string | undefined; go?: (to: string, opt?: { add?: boolean; hint?: string }) => void; from?: { at?: string }; mode?: 'pc' | 'phone'; width?: (m: 'pc' | 'phone') => void; ready?: (api: any) => void;
};
const D = JSON.parse(document.getElementById('ve-data')!.textContent!) as { page: string; base: string; fixed: Record<string, string>; info: Record<string, string[]>; value: any; names: string[]; live: { name: string; root?: string; kind?: string; value: any }[] };
let host: Host = {};
try { if (parent !== window && (parent as any).veHost) host = (parent as any).veHost; } catch { /* 다른 사이트 안에 들어 있으면 연습 화면으로 */ }
const demo = !host.onChange;

const $ = <T extends HTMLElement = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector<T>(s);
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', html = '') => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; return e; };
const root = $('#ve-blocks')!;
const topEl = $('.page-top');
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v ?? null));
const phone = () => innerWidth <= 760;

// ── 값 ────────────────────────────────────────────────
let n = 0;
let top: Record<string, string> | undefined;
let items: Item[] = [];
const DEF: Record<string, B> = {
  split: { type: 'split', show: true, title: '', body: '', side: 'right', share: 50, bg: 'auto' },
  photo: { type: 'photo', show: true, w: 70, align: 'left', bg: 'auto' },
  gallery: { type: 'gallery', show: true, images: [], cols: 3, crop: true, bg: 'auto' },
  text: { type: 'text', show: true, title: '', body: '', align: 'left', bg: 'auto' },
  video: { type: 'video', show: true, w: 70, align: 'left', bg: 'auto' },
};
const load = (v: any) => { v = clone(v) ?? {}; top = v.top ?? undefined; items = (v.blocks ?? []).filter((b: any) => b && (b.type in D.fixed || FREE.includes(b.type))).map((b: B) => ({ k: ++n, b })); };
const tidy = (b: B) => Object.fromEntries(Object.entries(b).filter(([, v]) => v !== '' && v !== undefined && v !== null && !(Array.isArray(v) && !v.length)));
const dump = () => ({ ...(top ? { top: { ...tidy(top as any), title: top.title || ' ' } } : {}), blocks: items.map((i) => tidy(i.b)) });

const past: string[] = [], future: string[] = [];
let now = '', timer = 0;
// 관리자 프로그램은 같은 값을 항목 순서만 바꿔 되돌려 주기도 합니다. 내가 보낸 값이면 다시 그리지 않습니다(글 쓰던 자리가 사라지지 않게).
const canon = (v: any): string => (Array.isArray(v) ? `[${v.map(canon)}]` : v && typeof v === 'object' ? `{${Object.keys(v).sort().filter((k) => v[k] !== undefined && v[k] !== null && v[k] !== '').map((k) => k + ':' + canon(v[k]))}}` : JSON.stringify(v));
const mine: string[] = [];
const emit = () => { const v = dump(); mine.push(canon(v)); if (mine.length > 200) mine.shift(); host.onChange?.(clone(v)); };
/** 바뀐 값을 넘기고, 실행 취소 기록에 남깁니다. 글을 치는 동안에는 잠깐 모았다가 한 번에 남깁니다. */
const commit = (typing = false) => {
  clearTimeout(timer);
  const push = () => { const s = JSON.stringify(dump()); if (s !== now) { past.push(now); if (past.length > 100) past.shift(); future.length = 0; now = s; } bar(); };
  if (typing) timer = window.setTimeout(push, 500); else push();
  emit();
};
const travel = (from: string[], to: string[]) => {
  clearTimeout(timer);
  const cur = JSON.stringify(dump()); if (cur !== now) { past.push(now); now = cur; if (from === future) return; }
  const s = from.pop(); if (s === undefined) return;
  to.push(now); now = s; pick(null); load(JSON.parse(s)); draw(); emit(); bar();
};
const undo = () => travel(past, future), redo = () => travel(future, past);

// ── 그리기 ────────────────────────────────────────────
const link = (p: string) => D.base.replace(/\/$/, '') + (p.startsWith('/') ? p : `/${p}`);
const src = (p: string) => (/^(blob:|data:|https?:)/.test(p) ? p : link(p));
const stash: Record<string, HTMLElement> = {};
for (const e of [...root.children] as HTMLElement[]) { const t = e.dataset.b; if (t) stash[t] = e; }
const DEFTEXT: Record<string, Record<string, string>> = {};
for (const [t, e] of Object.entries(stash)) { DEFTEXT[t] = {}; e.querySelectorAll<HTMLElement>('[data-t]').forEach((x) => { DEFTEXT[t][x.dataset.t!] = textOf(x).trim(); }); }

function textOf(e: HTMLElement): string { // <br> 과 줄바꿈을 \n 으로
  let s = '';
  e.childNodes.forEach((c) => { if (c.nodeType === 3) s += (c as Text).data; else if ((c as HTMLElement).tagName === 'BR') s += '\n'; else s += textOf(c as HTMLElement); });
  return s.replace(/\u00a0/g, ' ').replace(/[ \t]+\n/g, '\n');
}
const setText = (e: HTMLElement, v: string) => { if (textOf(e).trim() !== v.trim() || (!v && e.innerHTML)) { e.textContent = v; } };
const editable = (r: HTMLElement) => r.querySelectorAll<HTMLElement>('[data-t]').forEach((e) => {
  if (e.isContentEditable) return;
  e.contentEditable = 'plaintext-only'; if (e.contentEditable !== 'plaintext-only') e.contentEditable = 'true';
  e.spellcheck = false;
});

function drawFixed(it: Item) {
  const e = stash[it.b.type], b = it.b;
  e.querySelectorAll<HTMLElement>('[data-t]').forEach((x) => {
    const f = x.dataset.t!;
    x.dataset.ph = { label: '작은 글씨', title: '제목', body: '안내 글', principles_title: '제목' }[f] ?? '';
    setText(x, b[f] ?? '');
    if (x.classList.contains('statement') || x.closest('.join')) x.style.whiteSpace = 'pre-line';
  });
  e.querySelectorAll<HTMLElement>('[data-part]').forEach((x) => { x.style.display = b[x.dataset.part!] === false ? 'none' : ''; });
  if (b.type === 'news') [...e.querySelectorAll('.ngrid > .nc')].forEach((c, i) => { (c as HTMLElement).style.display = i < (b.count ?? 4) ? '' : 'none'; });
  editable(e);
  return e;
}
function drawFree(it: Item) {
  const e = it.el ?? el('section', 'section fb');
  e.innerHTML = `<div class="wrap al-${it.b.align ?? 'left'}">${freeHTML(it.b, { src, link, edit: true })}</div>`;
  editable(e);
  e.querySelectorAll<HTMLElement>('[data-r]').forEach((r) => { r.contentEditable = 'true'; r.spellcheck = false; blank(r); });
  // 저장은 됐지만 아직 사이트에 올라가지 않은 사진은 관리자 프로그램에서 받아 옵니다
  e.querySelectorAll('img').forEach((i) => { i.onerror = () => { const a = i.dataset.src && host.asset?.(i.dataset.src); if (a && a !== i.src) i.src = a; }; });
  const fig = e.querySelector<HTMLElement>('.fb-fig');
  if (fig && (it.b.type === 'split' || it.b.type === 'photo' || it.b.type === 'video')) fig.append(el('span', 've-size', '<b></b>'));
  e.querySelectorAll<HTMLElement>('.fb-z').forEach((z) => z.append(el('span', 've-x', '×')));
  return e;
}
const drawOne = (it: Item) => { it.el = it.b.type in D.fixed ? drawFixed(it) : drawFree(it); it.el.dataset.k = String(it.k); return it.el; };
function tones() {
  let prev = '';
  for (const it of items) {
    const want = it.b.type in D.fixed ? D.fixed[it.b.type] : it.b.bg || 'auto', c = it.el!.classList;
    c.toggle('ve-off', it.b.show === false);
    if (it.b.show === false) { it.el!.dataset.name = name(it.b); continue; }
    const tone = want === 'auto' ? (prev === 'white' ? 'gray' : 'white') : want; prev = tone;
    if (FREE.includes(it.b.type) || want === 'auto') { c.toggle('alt', tone === 'gray'); if (FREE.includes(it.b.type)) c.toggle('dark', tone === 'dark'); }
  }
}
function order() {
  const keep = new Set(items.map((i) => i.el));
  [...root.children].forEach((c) => { if (!keep.has(c as HTMLElement)) c.remove(); });
  items.forEach((i, at) => { if (root.children[at] !== i.el) root.insertBefore(i.el!, root.children[at] ?? null); });
  tones(); $('#ve-empty')?.remove();
}
function draw() {
  items.forEach(drawOne); order();
  if (topEl && top) topEl.querySelectorAll<HTMLElement>('[data-t]').forEach((x) => setText(x, top![x.dataset.t!] ?? ''));
  if (topEl) editable(topEl);
}
const redraw = (it: Item) => { drawOne(it); tones(); if (cur === it) place(); };
const NAME: Record<string, string> = { split: '글 + 사진', photo: '사진 한 장', gallery: '사진 여러 장', text: '글', video: '유튜브 영상' };
const name = (b: B) => D.info[b.type]?.[0] ?? NAME[b.type];
const itemOf = (t: EventTarget | null) => { const e = (t as HTMLElement)?.closest?.<HTMLElement>('[data-k]'); return e ? items.find((i) => i.el === e) : undefined; };

// ── 글: 꾸밈 글(굵게·링크·목록)을 저장 형식(마크다운)으로 ──────────
const blank = (r: HTMLElement) => r.classList.toggle('ve-blank', !r.textContent!.trim() && !r.querySelector('li, img'));
const mdText = (t: string) => t.replace(/\u00a0/g, ' ').replace(/([\\`*_[\]<])/g, '\\$1');
function inline(x: Node): string {
  if (x.nodeType === 3) return mdText((x as Text).data.replace(/\s*\n\s*/g, ' '));
  if (x.nodeType !== 1) return '';
  const e = x as HTMLElement, inner = [...e.childNodes].map(inline).join('');
  const wrap = (m: string) => { const [, a, t, z] = inner.match(/^(\s*)([\s\S]*?)(\s*)$/)!; return t ? a + m + t + m + z : inner; };
  if (e.tagName === 'BR') return '\n';
  if (e.tagName === 'B' || e.tagName === 'STRONG') return wrap('**');
  if (e.tagName === 'I' || e.tagName === 'EM') return wrap('*');
  if (e.tagName === 'A' && inner.trim()) return `[${inner}](${(e.getAttribute('href') || '').replace(/[()\s]/g, encodeURIComponent)})`;
  return inner;
}
function toMarkdown(r: HTMLElement): string {
  const out: string[] = []; let run = '';
  const flush = () => { const t = run.split('\n').map((l) => l.trim().replace(/^(#{1,6} |[-+>] |\d+[.)] )/, '\\$1')).join('\n').trim(); if (t) out.push(t); run = ''; };
  const list = (l: Element, pad = ''): string => [...l.children].map((li, i) => {
    const sub = [...li.children].filter((c) => /^[UO]L$/.test(c.tagName));
    const own = [...li.childNodes].filter((c) => !sub.includes(c as Element)).map(inline).join('').trim().replace(/\n+/g, ' ');
    return `${pad}${l.tagName === 'OL' ? `${i + 1}.` : '-'} ${own}` + sub.map((s) => '\n' + list(s, pad + '   ')).join('');
  }).join('\n');
  const walk = (p: Node) => p.childNodes.forEach((c) => {
    const t = (c as HTMLElement).tagName;
    if (t === 'UL' || t === 'OL') { flush(); out.push(list(c as Element)); }
    else if (/^H[1-6]$/.test(t ?? '')) { flush(); const x = inline(c).trim(); if (x) out.push('### ' + x); }
    else if (t === 'P' || t === 'DIV' || t === 'BLOCKQUOTE') { flush(); walk(c); flush(); }
    else run += inline(c);
  });
  walk(r); flush();
  return out.join('\n\n');
}

document.addEventListener('input', (e) => {
  const x = (e.target as HTMLElement).closest<HTMLElement>('[data-t], [data-r]'); if (!x) return;
  const it = itemOf(x), f = x.dataset.t ?? x.dataset.r!;
  if (x.dataset.t && !x.textContent) x.innerHTML = ''; // 다 지우면 안내 글씨가 다시 보이게
  const v = x.dataset.r ? toMarkdown(x) : textOf(x).replace(/^\n+|\n+$/g, '');
  if (x.dataset.r) blank(x);
  if (it) it.b[f] = v; else if (top && topEl?.contains(x)) top[f] = v; else return;
  commit(true); place();
});
document.addEventListener('paste', (e) => {
  const x = (e.target as HTMLElement).closest?.('[data-t], [data-r]'); if (!x) return;
  const f = [...(e.clipboardData?.files ?? [])].filter((y) => y.type.startsWith('image/'));
  e.preventDefault();
  if (f.length && itemOf(x)) return void put(itemOf(x)!, f);
  document.execCommand('insertText', false, e.clipboardData?.getData('text/plain') ?? '');
});
// 화면 안의 링크·버튼은 편집 중에 눌리지 않게 합니다
document.addEventListener('click', (e) => {
  const t = e.target as HTMLElement, go = t.closest<HTMLElement>('[data-go]');
  if (go) { e.preventDefault(); return leave(go.dataset.go!, { add: go.dataset.add !== undefined }); }
  if (t.closest('#ve-ui') || t.closest('.ve-url')) return;
  if (t.closest('a, summary, .fb-z, button, input, form')) { e.preventDefault(); e.stopPropagation(); }
  const g = t.closest('[data-t], [data-r]') ? null : goal(t); if (g) leave(...g);
}, true);
// 목록·소개처럼 오른쪽 칸에서 고치는 내용: 누른 항목을 찾아 바로 펼칩니다
const CAT: Record<string, string> = { 'international-journals': 'intl-journals', 'international-conferences': 'intl-conferences', 'domestic-journals': 'dom-journals', 'domestic-conferences': 'dom-conferences', 'international-patents': 'intl-patents', 'domestic-patents': 'dom-patents' };
const ONE = '.nc, .mem, .row, .proj, .area, .prow, .pillar, .contacts li, .alum li, .dirs li, .cat li, .cvb li, .nm, .stats > div, .contact > div, .ngh, .prof .photo, .prof h2, .prof .lead, .lead';
const area = (t: HTMLElement) => { const it = itemOf(t); if (!it || !(it.b.type in D.fixed) || it.b.show === false) return; const c = t.closest('section.cat'); return c ? 'research/' + CAT[c.id] : D.info[it.b.type]?.[2]; };
const goal = (t: HTMLElement): [string, { hint?: string }] | null => {
  const one = t.closest<HTMLElement>(ONE), to = one && root.contains(one) ? area(t) : undefined; if (!to || !one) return null;
  const mail = one.querySelector('a[href^="mailto"]'); if (mail && (one.matches('.contact > div') || one.matches('.contacts li:first-child'))) return ['pages/professor', { hint: mail.getAttribute('href')!.slice(7) }];
  const k = one.querySelector(one.matches('.contact > div') ? '.pre' : one.matches('.stats > div') ? 'span' : 'h2, h3, h4, .t, .en, b, .k + span') ?? one, c = k.cloneNode(true) as HTMLElement; if (k.matches('.mem h3')) c.querySelector('.mono')?.remove(); c.querySelector('small')?.remove();
  return [to, { hint: (c.textContent ?? '').trim() }];
};
const leave = (to: string, opt: { add?: boolean; hint?: string } = {}) => { if (host.go) host.go(to, opt); else tip('연습 화면이라 다른 메뉴로는 가지 않습니다'); };

// ── 블록 도구 ──────────────────────────────────────────
const ui = el('div'); ui.id = 've-ui'; document.body.append(ui);
const tools = el('div', 've-tools'), adders = [el('button', 've-add'), el('button', 've-add')], frame = el('div', 've-frame'), rich = el('div', 've-rich'), pop = el('div', 've-pop'), line = el('div', 've-line'), dock = el('div', 've-dock');
ui.append(frame, line, ...adders, tools, rich, pop, dock);
for (const x of [tools, rich, pop, line, ...adders, frame]) x.hidden = true;
const ic = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const I = {
  drag: ic('<g fill="currentColor" stroke="none"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></g>'),
  up: ic('<path d="M12 19V5M6 11l6-6 6 6"/>'), down: ic('<path d="M12 5v14M6 13l6 6 6-6"/>'), swap: ic('<path d="M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4"/>'),
  left: ic('<path d="M4 5v14M8 8h11M8 16h7"/>'), center: ic('<path d="M12 3v18M6 8h12M8 16h8"/>'), right: ic('<path d="M20 5v14M5 8h11M9 16h7"/>'),
  eye: ic('<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'), off: ic('<path d="M3 3l18 18M10 5.2A10 10 0 0 1 12 5c6 0 10 7 10 7a18 18 0 0 1-3 3.6M6.5 6.6A17 17 0 0 0 2 12s4 7 10 7a10 10 0 0 0 4.4-1"/>'),
  copy: ic('<rect x="8" y="8" width="12" height="12"/><path d="M16 8V4H4v12h4"/>'), trash: ic('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>'), minus: ic('<path d="M5 12h14"/>'), plus: ic('<path d="M5 12h14M12 5v14"/>'),
  crop: ic('<path d="M7 2v15h15M2 7h15v15"/>'), btn: ic('<rect x="3" y="7" width="18" height="10"/><path d="M8 12h8"/>'), tag: ic('<path d="M4 7h10M4 13h16M4 18h13"/>'), link: ic('<path d="M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.7-5.7L12 7M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.7 5.7L12 17"/>'),
  pen: ic('<path d="M4 20h4L19 9l-4-4L4 16v4z"/>'), list: ic('<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>'), undo: ic('<path d="M8 5L4 9l4 4M4 9h10a6 6 0 0 1 0 12h-3"/>'), redo: ic('<path d="M16 5l4 4-4 4M20 9H10a6 6 0 0 0 0 12h3"/>'),
  pc: ic('<rect x="3" y="4" width="18" height="12"/><path d="M9 20h6"/>'), phone: ic('<rect x="7" y="3" width="10" height="18" rx="1.5"/><path d="M11 18h2"/>'),
};
let cur: Item | null = null;
const b = (icon: string, title: string, fn: (e: MouseEvent) => void, cls = '') => { const x = el('button', cls, icon); x.type = 'button'; x.title = title; x.ariaLabel = title; x.addEventListener('click', fn); return x; };
const set = (it: Item, p: Partial<B>) => { Object.assign(it.b, p); redraw(it); commit(); build(it); };

function build(it: Item) {
  tools.replaceChildren(); const x = it.b, free = FREE.includes(x.type), at = items.indexOf(it), sep = () => tools.append(el('i'));
  const grip = b(I.drag, '끌어서 옮기기', () => {}, 've-grip'); grip.addEventListener('pointerdown', (e) => drag(e, it));
  tools.append(grip, el('b', '', name(x)), b(I.up, '위로', () => move(it, at - 1)), b(I.down, '아래로', () => move(it, at + 1)));
  (tools.children[2] as HTMLButtonElement).disabled = at === 0; (tools.children[3] as HTMLButtonElement).disabled = at === items.length - 1;
  if (x.show !== false) {
    if (free) sep();
    if (x.type === 'split') tools.append(b(I.swap, '사진과 글 좌우 바꾸기', () => set(it, { side: x.side === 'left' ? 'right' : 'left' })));
    if (['text', 'photo', 'video'].includes(x.type)) for (const [a, t] of [['left', '왼쪽'], ['center', '가운데'], ['right', '오른쪽']] as const) tools.append(b(I[a], t, () => set(it, { align: a }), (x.align ?? 'left') === a ? 'on' : ''));
    if (x.type === 'gallery') tools.append(b(I.minus, '한 줄에 한 장 덜', () => set(it, { cols: Math.max(2, (x.cols ?? 3) - 1) })), el('b', '', `한 줄 ${x.cols ?? 3}장`), b(I.plus, '한 줄에 한 장 더', () => set(it, { cols: Math.min(4, (x.cols ?? 3) + 1) })), b(I.crop, '같은 크기로 맞추기', () => set(it, { crop: x.crop === false }), x.crop === false ? '' : 'on'));
    if (free) {
      const s = ['s', 'm', 'l'], c = s.indexOf(x.tsize ?? 'm');
      tools.append(b('<span style="font-size:13px">가</span>', '제목 작게', () => set(it, { tsize: s[Math.max(0, c - 1)] })), b('<span style="font-size:19px">가</span>', '제목 크게', () => set(it, { tsize: s[Math.min(2, c + 1)] })));
      if (x.type === 'text' || x.type === 'split') tools.append(b(I.tag, '제목 위 작은 글씨', () => set(it, { label: x.label === undefined ? '' : undefined }), x.label !== undefined ? 'on' : ''), b(I.btn, '버튼 넣기', () => { set(it, x.button_text === undefined ? { button_text: '', button_link: '' } : { button_text: undefined, button_link: undefined }); if (x.button_text !== undefined) it.el!.querySelector<HTMLElement>('[data-t="button_text"]')?.focus(); }, x.button_text !== undefined ? 'on' : ''));
      sep();
      for (const [v, t] of [['auto', '배경: 자동'], ['white', '배경: 흰색'], ['gray', '배경: 연한 회색'], ['dark', '배경: 검정']]) tools.append(b(v === 'auto' ? '자동' : '', t, () => set(it, { bg: v }), `ve-bg ${v} ${(x.bg ?? 'auto') === v ? 'on' : ''}`));
    }
    if (x.type === 'intro') { sep(); for (const [f, t] of [['show_stats', '숫자'], ['show_principles', '원칙']]) tools.append(b(t, `${t} 보이기`, () => set(it, { [f]: x[f] === false }), `ve-w ${x[f] === false ? '' : 'on'}`)); }
    if (x.type === 'news') { sep(); for (const c of [4, 8]) tools.append(b(`${c}개`, `소식 ${c}개 보이기`, () => set(it, { count: c }), `ve-w ${(x.count ?? 4) === c ? 'on' : ''}`)); }
  }
  const info = D.info[x.type];
  if (info?.[1] && x.show !== false) { sep(); if (info[3]) tools.append(b(I.plus + info[3], info[3], () => leave(info[2], { add: true }), 've-w on')); tools.append(b(I.pen + info[1], info[1], () => leave(info[2]), 've-w')); }
  sep();
  if (x.type !== 'main') tools.append(b(x.show === false ? I.eye : I.off, x.show === false ? '다시 보이기' : '숨기기 (지우지 않음)', () => set(it, { show: x.show === false })));
  if (free) tools.append(b(I.copy, '똑같이 하나 더', () => { const c: Item = { k: ++n, b: clone(x) }; items.splice(items.indexOf(it) + 1, 0, c); drawOne(c); order(); commit(); pick(c, true); }));
  if (x.type !== 'main') tools.append(b(I.trash, '지우기', () => { items = items.filter((i) => i !== it); pick(null); order(); commit(); tip(`'${name(x)}' 지움`, ['되돌리기', undo]); }));
}
function pick(it: Item | null, scroll = false) {
  if (cur !== it) { cur?.el?.classList.remove('ve-cur'); cur = it; it?.el?.classList.add('ve-cur'); if (it) build(it); closePop(); }
  if (it && scroll) it.el!.scrollIntoView({ block: it.el!.offsetHeight > innerHeight * .8 ? 'start' : 'center', behavior: 'smooth' });
  place();
}
const HEAD = 24;
function place() {
  const on = !!cur?.el?.isConnected && !dragging;
  for (const x of [tools, frame, ...adders]) x.hidden = !on;
  if (!on) return;
  const r = cur!.el!.getBoundingClientRect();
  Object.assign(frame.style, { top: r.top + 'px', height: r.height + 'px' });
  const h = tools.offsetHeight, y = Math.max(8, Math.min(r.top + 10, r.bottom - h - 8));
  tools.style.top = Math.max(8, y) + 'px'; tools.hidden = r.bottom < HEAD || r.top > innerHeight;
  adders[0].style.top = r.top + 'px'; adders[1].style.top = r.bottom + 'px';
  adders[0].hidden = r.top < HEAD; adders[1].hidden = r.bottom > innerHeight - 10 || r.bottom < HEAD;
}
adders.forEach((a, i) => { a.type = 'button'; a.innerHTML = I.plus; a.title = a.ariaLabel = '여기에 넣기'; a.addEventListener('click', () => openAdd(cur ? items.indexOf(cur) + i : items.length, a)); });
document.addEventListener('pointerover', (e) => { if (dragging || busy || !pop.hidden || e.pointerType === 'touch') return; const a = document.activeElement as HTMLElement; if (a?.isContentEditable && cur?.el?.contains(a)) return; const it = itemOf(e.target); if (it && it !== cur) pick(it); });
document.addEventListener('pointerdown', (e) => { const t = e.target as HTMLElement; if (t.closest('#ve-ui')) return; closePop(); const it = itemOf(t); if (it) pick(it); else if (!t.closest('.page-top')) pick(null); }, true);
// 오른쪽 칸을 열고 닫아 화면 폭이 바뀌어도 보던 자리를 그대로 둡니다
let hold: { e: Element; y: number } | null = null, wide = innerWidth, high = innerHeight;
const keep = () => { if (innerWidth !== wide || innerHeight !== high) return; const e = document.elementsFromPoint(innerWidth / 2, Math.min(260, innerHeight / 3)).find((x) => root.contains(x) && x !== root && !x.matches('[data-k]')); hold = e ? { e, y: e.getBoundingClientRect().top } : null; };
addEventListener('scroll', keep, { passive: true }); document.addEventListener('pointerdown', keep, true);
addEventListener('resize', () => { const w = innerWidth !== wide; wide = innerWidth; high = innerHeight; if (w && hold?.e.isConnected && !document.documentElement.classList.contains('ve-mini')) scrollBy({ top: hold.e.getBoundingClientRect().top - hold.y, behavior: 'instant' }); });
addEventListener('scroll', () => { place(); if (!pop.hidden && pop.dataset.stay !== '1') closePop(); }, { passive: true });
addEventListener('resize', () => { place(); bar(); });
new ResizeObserver(place).observe(root);

function move(it: Item, to: number) {
  const from = items.indexOf(it); to = Math.max(0, Math.min(items.length - 1, to)); if (from === to) return;
  items.splice(from, 1); items.splice(to, 0, it); order(); commit(); build(it); pick(it, true);
}

// ── 끌어서 옮기기: 잡는 동안 페이지를 줄여 전체를 보여 줍니다 ──────────
let dragging: Item | null = null, busy = false;
function drag(e: PointerEvent, it: Item) {
  if (e.button) return; e.preventDefault();
  const z = phone() ? .4 : .3, sx = e.clientX, sy = e.clientY; let started = false, to = items.indexOf(it), my = sy, raf = 0;
  const ghost = el('div', 've-ghost', `${I.drag}<b>${name(it.b)}</b>`);
  const begin = () => {
    started = true; getSelection()?.removeAllRanges(); (document.activeElement as HTMLElement)?.blur?.(); dragging = it; place(); document.documentElement.classList.add('ve-mini'); root.style.setProperty('zoom', String(z)); it.el!.classList.add('ve-held'); ui.append(ghost); line.hidden = false;
    const r = it.el!.getBoundingClientRect(); scrollTo({ top: scrollY + r.top + r.height / 2 - my, behavior: 'instant' }); tick();
  };
  const aim = () => {
    let at = items.length; const rs = items.map((i) => i.el!.getBoundingClientRect());
    for (let i = 0; i < rs.length; i++) if (my < rs[i].top + rs[i].height / 2) { at = i; break; }
    line.style.top = (at < rs.length ? rs[at].top : rs[rs.length - 1].bottom) + 'px'; to = at;
  };
  const tick = () => { const d = my < 110 ? my - 110 : my > innerHeight - 90 ? my - innerHeight + 90 : 0; if (d) scrollBy({ top: d / 5, behavior: 'instant' }); aim(); raf = requestAnimationFrame(tick); };
  const mv = (x: PointerEvent) => { my = x.clientY; if (!started && Math.hypot(x.clientX - sx, my - sy) > 5) begin(); Object.assign(ghost.style, { left: x.clientX + 'px', top: my + 'px' }); };
  const end = (ok: boolean) => {
    removeEventListener('pointermove', mv); removeEventListener('pointerup', done); removeEventListener('pointercancel', stop); removeEventListener('keydown', key, true);
    if (!started) return; cancelAnimationFrame(raf); aim(); ghost.remove(); line.hidden = true; root.style.removeProperty('zoom'); document.documentElement.classList.remove('ve-mini'); it.el!.classList.remove('ve-held'); dragging = null;
    const from = items.indexOf(it); if (ok && to !== from && to !== from + 1) { items.splice(from, 1); items.splice(to > from ? to - 1 : to, 0, it); order(); commit(); }
    cur = null; pick(it); it.el!.scrollIntoView({ block: 'center', behavior: 'instant' }); place();
  };
  const done = () => end(true), stop = () => end(false), key = (k: KeyboardEvent) => { if (k.key === 'Escape') end(false); };
  addEventListener('pointermove', mv); addEventListener('pointerup', done); addEventListener('pointercancel', stop); addEventListener('keydown', key, true);
}

// ── 새 블록 넣기 ────────────────────────────────────────
const P = '<rect class="p" ', G = '<path class="t" d="';
const PIC: Record<string, string> = {
  split: `${G}M8 16h22M8 24h26M8 31h20"/>${P}x="44" y="10" width="34" height="28"/>`, photo: `${P}x="14" y="8" width="58" height="32"/>`, gallery: `${P}x="8" y="13" width="21" height="22"/>${P}x="32" y="13" width="21" height="22"/>${P}x="56" y="13" width="21" height="22"/>`,
  text: `${G}M8 13h40M8 22h68M8 29h64M8 36h50"/>`, video: `${P}x="14" y="8" width="58" height="32"/><path class="w" d="M38 17l13 7-13 7z"/>`,
};
function openAdd(at: number, by: HTMLElement) {
  pop.replaceChildren(el('p', '', '무엇을 넣을까요?')); pop.className = 've-pop ve-new';
  const g = el('div', 'g'); pop.append(g);
  const add = (v: B) => { const it: Item = { k: ++n, b: clone(v) }; items.splice(at, 0, it); drawOne(it); order(); commit(); closePop(); pick(it, true); it.el!.querySelector<HTMLElement>('h2[data-t]')?.focus({ preventScroll: true }); };
  for (const t of ['split', 'photo', 'gallery', 'text', 'video']) { const x = el('button', '', `<svg viewBox="0 0 86 48" aria-hidden="true">${PIC[t]}</svg>${NAME[t]}`); x.type = 'button'; x.addEventListener('click', () => add(DEF[t])); g.append(x); }
  const gone = Object.keys(D.fixed).filter((t) => !items.some((i) => i.b.type === t));
  if (gone.length) { pop.append(el('p', '', '지운 부분 다시 넣기')); const r = el('div', 'r'); gone.forEach((t) => { const x = el('button', '', name({ type: t })); x.type = 'button'; x.addEventListener('click', () => { const old = (D.value.blocks ?? []).find((y: B) => y.type === t) ?? {}; add({ type: t, show: true, ...Object.fromEntries(Object.entries({ ...DEFTEXT[t], ...Object.fromEntries(Object.keys(DEFTEXT[t]).map((k) => [k, old[k] ?? DEFTEXT[t][k]])) }).filter(([, v]) => v)) }); }); r.append(x); }); pop.append(r); }
  show(by.getBoundingClientRect());
}
function show(r: DOMRect, stay = false) {
  pop.hidden = false; pop.dataset.stay = stay ? '1' : '';
  const w = pop.offsetWidth, h = pop.offsetHeight;
  pop.style.left = Math.max(8, Math.min(r.left + r.width / 2 - w / 2, innerWidth - w - 8)) + 'px';
  pop.style.top = Math.max(8, r.bottom + 8 + h > innerHeight ? r.top - h - 8 : r.bottom + 8) + 'px';
}
function closePop() { pop.hidden = true; }

// ── 사진 ────────────────────────────────────────────────
const upload = async (f: File) => (host.addFile ? host.addFile(f) : URL.createObjectURL(f));
async function put(it: Item, files: File[], at?: number) {
  files = files.filter((f) => f.type.startsWith('image/') || /\.(heic|heif)$/i.test(f.name)); if (!files.length) return tip('사진 파일만 넣을 수 있습니다');
  busy = true; const t = tip('사진을 넣는 중입니다…');
  try {
    const urls: string[] = []; for (const f of files) urls.push(await upload(f));
    insert(it, urls, at); t.remove();
  } catch (e: any) { tip(`사진을 넣지 못했습니다. ${e?.message ?? ''}`); }
  busy = false;
}
function insert(it: Item, urls: string[], at?: number) {
  if (it.b.type === 'gallery') { const im = [...(it.b.images ?? [])]; if (at !== undefined) im.splice(at, 1, ...urls); else im.push(...urls); set(it, { images: im }); }
  else if (it.b.type === 'photo' && urls.length > 1) { Object.assign(it.b, DEF.gallery, { title: it.b.title, images: [...(it.b.image ? [it.b.image] : []), ...urls], image: undefined }); redraw(it); commit(); build(it); tip('여러 장이라 "사진 여러 장"으로 바꿨습니다', ['되돌리기', undo]); }
  else if (it.b.type === 'photo' || it.b.type === 'split') set(it, { image: urls[0] });
  else { const x: Item = { k: ++n, b: { ...clone(urls.length > 1 ? DEF.gallery : DEF.photo), ...(urls.length > 1 ? { images: urls } : { image: urls[0] }) } }; items.splice(items.indexOf(it) + 1, 0, x); drawOne(x); order(); commit(); pick(x, true); }
}
const file = el('input'); file.type = 'file'; file.accept = 'image/*,.heic,.heif'; file.hidden = true; ui.append(file);
let target: [Item, number?] | null = null;
file.addEventListener('change', () => { const f = [...(file.files ?? [])]; file.value = ''; if (f.length && target) put(target[0], f, target[1]); });
const choose = (it: Item, at?: number) => { target = [it, at]; file.multiple = it.b.type === 'gallery' || it.b.type === 'photo'; file.click(); };
function photoMenu(it: Item, by: HTMLElement, at?: number) {
  const has = at !== undefined || !!it.b.image; pop.className = 've-pop ve-menu'; pop.replaceChildren();
  const add = (t: string, fn: () => void) => { const x = el('button', '', t); x.type = 'button'; x.addEventListener('click', () => { closePop(); fn(); }); pop.append(x); };
  add(has ? '다른 사진으로 바꾸기' : '내 기기에서 고르기', () => choose(it, at));
  if (host.pickFile) add('올려 둔 사진에서 고르기', async () => { const r = await host.pickFile!({ kind: 'image', multiple: it.b.type === 'gallery' && at === undefined, allowURL: false }); const u = [r].flat().filter(Boolean).map((x: any) => x.value); if (u.length) insert(it, u, at); });
  if (at !== undefined) add('이 사진 빼기', () => set(it, { images: it.b.images!.filter((_, i) => i !== at) }));
  else if (has) add('사진 빼기', () => set(it, { image: undefined }));
  if (host.pickFile || has) show(by.getBoundingClientRect()); else choose(it, at);
}
// 사진을 누르면 메뉴, 끌면 자리 옮기기(글+사진은 좌우, 사진 한 장은 왼쪽·가운데·오른쪽, 여러 장은 순서)
root.addEventListener('pointerdown', (e) => {
  const t = e.target as HTMLElement, it = itemOf(t); if (!it || e.button || !FREE.includes(it.b.type)) return;
  const sz = t.closest<HTMLElement>('.ve-size'); if (sz) return resize(e, it, sz);
  if (t.closest('.ve-x')) { const i = Number(t.closest<HTMLElement>('.fb-z')!.dataset.i); return set(it, { images: it.b.images!.filter((_, j) => j !== i) }); }
  const hole = t.closest<HTMLElement>('[data-hole]'); if (hole) { const up = () => { removeEventListener('pointerup', up); photoMenu(it, hole); }; return addEventListener('pointerup', up); }
  const im = t.closest<HTMLElement>('.fb-z, .fb-fig img'); if (!im || it.b.type === 'video') return;
  if (e.pointerType === 'mouse') e.preventDefault(); (document.activeElement as HTMLElement)?.blur?.();
  const at = im.classList.contains('fb-z') ? Number(im.dataset.i) : undefined, box = it.el!.querySelector('.wrap')!.getBoundingClientRect(), x0 = e.clientX, y0 = e.clientY; let on = false, over: HTMLElement | null = null;
  const mv = (m: PointerEvent) => {
    if (!on && Math.hypot(m.clientX - x0, m.clientY - y0) > 8) { on = true; busy = true; im.classList.add('ve-fly'); tools.hidden = true; }
    if (!on) return; im.style.transform = `translate(${m.clientX - x0}px, ${m.clientY - y0}px)`;
    if (at !== undefined) { im.style.pointerEvents = 'none'; const z = document.elementFromPoint(m.clientX, m.clientY)?.closest<HTMLElement>('.fb-z') ?? null; if (z !== over) { over?.classList.remove('ve-over'); over = z && it.el!.contains(z) ? z : null; over?.classList.add('ve-over'); } }
  };
  const up = (u: PointerEvent) => {
    removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
    if (!on) { if (u.type === 'pointerup') photoMenu(it, im, at); return; }
    busy = false; im.classList.remove('ve-fly'); im.style.transform = im.style.pointerEvents = ''; const f = (u.clientX - box.left) / box.width;
    if (u.type === 'pointercancel') return place();
    if (at !== undefined) { over?.classList.remove('ve-over'); if (over) { const l = [...it.b.images!], [p] = l.splice(at, 1); l.splice(Number(over.dataset.i), 0, p); set(it, { images: l }); } }
    else if (it.b.type === 'split') set(it, { side: f < .5 ? 'left' : 'right' });
    else set(it, { align: f < .36 ? 'left' : f > .64 ? 'right' : 'center' });
    place();
  };
  addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up);
});
function resize(e: PointerEvent, it: Item, h: HTMLElement) {
  e.preventDefault(); busy = true; document.documentElement.classList.add('ve-ew');
  const box = it.el!.querySelector('.wrap')!, cs = getComputedStyle(box), l = box.getBoundingClientRect().left + parseFloat(cs.paddingLeft), w = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), tag = h.querySelector('b')!; let v = it.b.share ?? it.b.w ?? 50;
  const split = it.b.type === 'split', fig = h.closest<HTMLElement>('.fb-fig')!, two = it.el!.querySelector<HTMLElement>('.fb-two'); h.classList.add('on');
  const mv = (m: PointerEvent) => {
    let f = (m.clientX - l) / w * 100;
    if (split) f = it.b.side === 'left' ? f : 100 - f; else if (it.b.align === 'right') f = 100 - f; else if (it.b.align === 'center') f = Math.abs(f - 50) * 2;
    v = Math.round(Math.max(split ? 25 : 20, Math.min(split ? 75 : 100, f)) / 5) * 5; tag.textContent = v + '%';
    if (split) { two!.style.setProperty('--s', v + 'fr'); two!.style.setProperty('--r', 100 - v + 'fr'); } else fig.style.setProperty('--w', v + '%');
    place();
  };
  const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); busy = false; document.documentElement.classList.remove('ve-ew'); set(it, split ? { share: v } : { w: v }); };
  addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up);
}
// 컴퓨터에서 사진을 끌어다 놓기
const isFile = (e: DragEvent) => [...(e.dataTransfer?.types ?? [])].includes('Files');
let hot: HTMLElement | null = null;
const heat = (x: HTMLElement | null) => { if (hot !== x) { hot?.classList.remove('ve-hot'); hot = x; x?.classList.add('ve-hot'); } };
addEventListener('dragover', (e) => { if (!isFile(e)) return; e.preventDefault(); const it = itemOf(e.target); heat((e.target as HTMLElement).closest?.<HTMLElement>('.fb-fig, .fb-grid') ?? it?.el ?? null); });
addEventListener('dragleave', (e) => { if (!e.relatedTarget) heat(null); });
addEventListener('drop', (e) => { if (!isFile(e)) return; e.preventDefault(); heat(null); const it = itemOf(e.target) ?? items[items.length - 1]; if (it) put(it, [...e.dataTransfer!.files]); });
// 유튜브 주소
root.addEventListener('input', (e) => { const i = e.target as HTMLInputElement; if (!i.closest('.ve-url')) return; e.stopPropagation(); const it = itemOf(i)!; if (youtubeId(i.value)) set(it, { video: i.value.trim() }); else i.closest('.ve-url')!.classList.toggle('bad', i.value.length > 8); });
root.addEventListener('click', (e) => { const v = (e.target as HTMLElement).closest('.fb-vid'); const it = itemOf(v); if (v && it && youtubeId(it.b.video)) ask('유튜브 주소', it.b.video ?? '', v.getBoundingClientRect(), (x) => { if (youtubeId(x)) set(it, { video: x }); else tip('유튜브 영상 주소가 아닙니다'); }); }, true);

// ── 글 도구(선택하면 뜸)와 주소 입력 ────────────────────────
function ask(label: string, v: string, r: DOMRect, ok: (v: string) => void, hint = '') {
  pop.className = 've-pop ve-ask'; pop.innerHTML = `<form><label>${label}<input type="text"></label><button>확인</button></form>${hint ? `<p>${hint}</p>` : ''}`; const i = pop.querySelector('input')!; i.value = v;
  pop.querySelector('form')!.addEventListener('submit', (e) => { e.preventDefault(); closePop(); ok(i.value.trim()); });
  pop.querySelector('button')!.addEventListener('click', (e) => { e.preventDefault(); closePop(); ok(i.value.trim()); }); show(r, true); i.focus(); i.select();
}
const LINK = '다른 사이트는 https:// 부터, 우리 사이트는 /news 처럼 적습니다';
document.execCommand?.('defaultParagraphSeparator', false, 'p');
const cmd = (c: string, v?: string) => { document.execCommand('styleWithCSS', false, 'false'); document.execCommand(c, false, v); };
const RT: [string, string, () => void][] = [
  ['<b>가</b>', '굵게', () => cmd('bold')], ['<em>가</em>', '기울임', () => cmd('italic')],
  [I.link, '링크', () => { const s = getSelection()!, r = s.getRangeAt(0).cloneRange(), a = (s.anchorNode as any)?.parentElement?.closest('a'); ask('연결할 주소', a?.getAttribute('href') ?? '', r.getBoundingClientRect(), (v) => { const h = (r.startContainer as any).parentElement?.closest('[data-r]'); h?.focus(); s.removeAllRanges(); s.addRange(r); if (v) cmd('createLink', v); else cmd('unlink'); }, LINK); }],
  [I.list, '목록', () => cmd('insertUnorderedList')], ['소제목', '소제목', () => { const h = (getSelection()!.anchorNode as any)?.parentElement?.closest('h3'); cmd('formatBlock', h ? 'p' : 'h3'); }],
];
RT.forEach(([i, t, fn]) => { const x = b(i, t, fn); x.addEventListener('pointerdown', (e) => e.preventDefault()); rich.append(x); });
document.addEventListener('selectionchange', () => {
  const s = getSelection(), h = (s?.anchorNode as any)?.parentElement?.closest?.('[data-r]') ?? ((s?.anchorNode as HTMLElement)?.closest?.('[data-r]'));
  rich.hidden = !h || !s || s.isCollapsed || dragging !== null; if (rich.hidden) return;
  const r = s!.getRangeAt(0).getBoundingClientRect(); rich.style.left = Math.max(8, Math.min(r.left, innerWidth - rich.offsetWidth - 8)) + 'px'; rich.style.top = (r.top - rich.offsetHeight - 10 < 8 ? r.bottom + 10 : r.top - rich.offsetHeight - 10) + 'px';
});
// 버튼 글씨를 고치는 동안 연결 주소를 묻습니다
root.addEventListener('focusout', (e) => { const x = e.target as HTMLElement, it = itemOf(x); if (x.dataset?.t === 'button_text' && it && x.textContent!.trim() && !it.b.button_link) ask('버튼을 누르면 갈 주소', '', x.getBoundingClientRect(), (v) => { it.b.button_link = v; commit(); }, LINK); });
root.addEventListener('dblclick', (e) => { const x = (e.target as HTMLElement).closest<HTMLElement>('[data-t="button_text"]'), it = itemOf(x); if (x && it) ask('버튼을 누르면 갈 주소', it.b.button_link ?? '', x.getBoundingClientRect(), (v) => { it.b.button_link = v; commit(); }, LINK); });

// ── 아래쪽 막대: 실행 취소, PC/폰, 넣기 ──────────────────────
let mode: 'pc' | 'phone' = host.mode ?? 'pc';
const dU = b(I.undo, '실행 취소 (Ctrl+Z)', undo), dR = b(I.redo, '다시 실행 (Ctrl+Y)', redo), dP = b(I.pc, 'PC 화면으로 보기', () => width('pc')), dM = b(I.phone, '휴대폰 화면으로 보기', () => width('phone'));
const width = (m: 'pc' | 'phone') => { mode = m; const it = cur; host.width?.(m); bar(); setTimeout(() => { it?.el?.scrollIntoView({ block: 'center', behavior: 'instant' }); place(); }, 120); };
dock.append(dU, dR, el('i'), ...(host.width ? [dP, dM, el('i')] : []), b(I.plus + '맨 아래에 넣기', '맨 아래에 새로 넣기', (e) => openAdd(items.length, e.currentTarget as HTMLElement), 've-w'));
if (demo) dock.prepend(el('b', '', '연습 화면 · 저장되지 않음'));
function bar() { dU.disabled = !past.length; dR.disabled = !future.length; dP.classList.toggle('on', mode === 'pc'); dM.classList.toggle('on', mode === 'phone'); }
function tip(t: string, act?: [string, () => void]) {
  ui.querySelector('.ve-tip')?.remove(); const x = el('div', 've-tip'); x.textContent = t; if (act) { const y = b(act[0], act[0], () => { x.remove(); act[1](); }); x.append(y); }
  ui.append(x); setTimeout(() => x.remove(), 6000); return x;
}
addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && !e.altKey) { const k = e.key.toLowerCase(); if (k === 'z' || k === 'y') { e.preventDefault(); (k === 'y' || e.shiftKey ? redo : undo)(); } }
  if (e.key === 'Escape') { closePop(); (document.activeElement as HTMLElement)?.blur?.(); }
}, true);

// ── 시작 ────────────────────────────────────────────────
document.documentElement.classList.add('ve');
load(host.value ?? D.value); draw(); now = JSON.stringify(dump()); mine.push(canon(dump())); bar();
// 논문·특허: 종류마다 추가 버튼
root.querySelectorAll<HTMLElement>('section.cat').forEach((c) => { const x = el('button', 've-go', '+ 추가'); x.type = 'button'; x.dataset.go = 'research/' + CAT[c.id]; x.dataset.add = ''; c.querySelector('.catt')?.append(x); });
root.querySelectorAll<HTMLElement>(ONE).forEach((x) => { if (x.closest('[data-b]')) x.classList.add('ve-one'); });
const lives: Record<string, ReturnType<typeof createLive>> = {};
const live = (nm: string, v: any, asset?: any) => {
  const d = D.live.find((x) => x.name === nm); if (!d || !v) return;
  const fn = (lives[nm] ??= createLive({ name: nm, page: D.page, base: D.base, value: d.value, names: D.names, kind: d.kind }, (d.root && $(d.root)) || document));
  let e: HTMLElement | null = null; try { e = fn(v, asset); } catch (x) { console.error(x); }
  const nw = items.find((i) => i.b.type === 'news' && D.page === 'home'); if (nw) drawFixed(nw);
  root.querySelectorAll<HTMLElement>(ONE).forEach((x) => x.classList.add('ve-one')); flash(e); place();
};
// 사이트의 고치기 버튼에서 왔으면 그 부분으로 이동합니다
const start = () => {
  const at = host.from?.at; if (!at) { if (D.page !== 'home' && D.page !== 'about') { const m = items.find((i) => i.b.type === 'main'); if (m) pick(m); } return; }
  const nth = at.match(/^fb(\d+)$/), it = nth ? items.filter((i) => FREE.includes(i.b.type) && i.b.show !== false)[+nth[1]] : items.find((i) => i.b.type === at), sec = document.getElementById(at);
  if (it) { pick(it); it.el!.scrollIntoView({ block: 'start', behavior: 'instant' }); scrollBy({ top: -80, behavior: 'instant' }); } else if (sec) { pick(items.find((i) => i.b.type === 'main') ?? null); sec.scrollIntoView({ block: 'start', behavior: 'instant' }); }
};
start();
host.ready?.({ live, set: (v: any) => { if (mine.includes(canon(v ?? {}))) return; pick(null); load(v); draw(); past.length = future.length = 0; now = JSON.stringify(dump()); mine.push(canon(dump())); bar(); } });
(window as any).ve = { get value() { return dump(); }, undo, redo, toMarkdown };
