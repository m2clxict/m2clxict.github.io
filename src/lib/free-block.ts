// 자유 블록(글 · 사진 · 글+사진 · 여러 사진 · 유튜브)의 모양을 만드는 곳.
// 사이트(FreeBlock.astro)와 관리자 편집 화면(visual-edit.ts)이 이 함수 하나를 같이 쓰므로, 편집 화면과 실제 사이트가 항상 같습니다.
import { marked } from 'marked';

export const FREE = ['text', 'photo', 'split', 'gallery', 'video'];
export const youtubeId = (v?: string) => v?.match(/(?:youtu\.be\/|[?&]v=|\/(?:embed|shorts|live)\/)([\w-]{11})/)?.[1];
export type Free = {
  type: string; title?: string; label?: string; body?: string; image?: string; alt?: string; caption?: string; images?: string[];
  side?: string; share?: number; w?: number; align?: string; cols?: number; crop?: boolean; tsize?: string;
  video?: string; button_text?: string; button_link?: string; bg?: string; show?: boolean;
};
export const esc = (t = '') => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const markdown = (t = '') => marked.parse(t, { breaks: true, async: false }) as string;

/** 블록 안쪽 HTML. src: 사진 주소 바꾸기, link: 내부 링크 앞에 하위 경로 붙이기, edit: 편집 화면(빈 칸도 자리 표시, 고칠 수 있는 글에 data-t) */
export function freeHTML(b: Free, { src, link, edit = false }: { src: (p: string) => string; link: (p: string) => string; edit?: boolean }) {
  const t = (tag: string, cls: string, f: keyof Free, ph: string) => (b[f] || edit ? `<${tag} class="${cls}"${edit ? ` data-t="${f}" data-ph="${ph}"` : ''}>${esc(b[f] as string)}</${tag}>` : '');
  const pic = (p: string, alt: string) => `<img src="${esc(src(p))}" alt="${esc(alt)}" ${edit ? `data-src="${esc(p)}" draggable="false"` : 'loading="lazy" decoding="async"'}>`;
  const hole = (what: string) => (edit ? `<button type="button" class="ve-hole" data-hole>${what}</button>` : '');
  const out = !!b.button_link && /^https?:/.test(b.button_link);
  const btn = edit
    ? (b.button_text !== undefined ? `<span class="btn btn-dark fb-btn" data-t="button_text" data-ph="버튼 글씨">${esc(b.button_text)}</span>` : '')
    : b.button_text && b.button_link ? `<a class="btn btn-dark fb-btn" href="${esc(/^(https?:|mailto:|tel:|#)/.test(b.button_link) ? b.button_link : link(b.button_link))}"${out ? ' target="_blank" rel="noopener"' : ''}>${esc(b.button_text)}</a>` : '';
  const text = (() => {
    const long = b.type === 'text' || b.type === 'split';
    const inner = (b.label || (edit && b.label !== undefined) ? t('p', 'label', 'label', '작은 글씨') : '')
      + t('h2', `h-ko fb-pre ts-${b.tsize ?? 'm'}`, 'title', long ? '제목을 쓰세요' : '제목 (없어도 됩니다)')
      + (long && (b.body || edit) ? `<div class="fb-body"${edit ? ' data-r="body" data-ph="여기에 글을 쓰세요"' : ''}>${markdown(b.body)}</div>` : '')
      + (long ? btn : '');
    return inner ? `<div class="fb-tx">${inner}</div>` : '';
  })();
  const cap = (ph: string) => t('figcaption', '', 'caption', ph);
  const alt = b.alt || b.caption || b.title || '';
  if (b.type === 'split') {
    const fig = b.image ? `<figure class="fb-fig">${pic(b.image, alt)}${cap('사진 설명 (없어도 됩니다)')}</figure>` : edit ? `<figure class="fb-fig">${hole('사진을 끌어다 놓거나 눌러서 고르세요')}</figure>` : '';
    return `<div class="fb-two" data-side="${b.side ?? 'right'}" style="--s:${b.share ?? 50}fr;--r:${100 - (b.share ?? 50)}fr">${text}${fig}</div>`;
  }
  const box = (inner: string, ph: string) => `<figure class="fb-fig fb-w" style="--w:${b.w ?? 70}%">${inner}${cap(ph)}</figure>`;
  if (b.type === 'photo') return text + (b.image ? box(pic(b.image, alt), '사진 설명 (없어도 됩니다)') : edit ? box(hole('사진을 끌어다 놓거나 눌러서 고르세요'), '사진 설명 (없어도 됩니다)') : '');
  if (b.type === 'video') {
    const id = youtubeId(b.video);
    const v = id ? (edit ? `<img src="https://i.ytimg.com/vi/${id}/hqdefault.jpg" alt="" draggable="false"><span class="ve-play">▶</span>` : `<iframe src="https://www.youtube-nocookie.com/embed/${id}" title="${esc(b.title || '유튜브 영상')}" loading="lazy" allow="encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>`)
      : '<label class="ve-url">유튜브 주소를 붙여 넣으세요<input type="url" placeholder="https://youtu.be/..."></label>';
    return text + box(`<div class="fb-vid">${v}</div>`, '영상 설명 (없어도 됩니다)');
  }
  if (b.type === 'gallery') {
    const im = b.images ?? [];
    const tiles = im.map((p, i) => `<button type="button" class="fb-z" data-src="${esc(src(p))}" data-i="${i}" aria-label="사진 ${i + 1} 크게 보기">${pic(p, b.title ? `${b.title} 사진 ${i + 1}` : `사진 ${i + 1}`)}</button>`).join('');
    return text + `<div class="fb-grid" style="--c:${b.cols ?? 3}" data-crop="${b.crop === false ? 0 : 1}">${tiles}${hole(im.length ? '+ 사진 더 넣기' : '사진 여러 장을 끌어다 놓거나 눌러서 고르세요')}</div>`;
  }
  return text;
}
