// 모든 데이터(YAML)를 읽고 형식을 검사합니다.
// 필수 항목이 빠지거나 형식이 틀리면 빌드가 실패하고, 어느 파일의 몇 번째 항목인지 알려 줍니다.
import fs from 'node:fs';
import path from 'node:path';
import yaml from 'js-yaml';
import { z } from 'astro/zod';
import { FREE, youtubeId } from './free-block';

const DATA = path.resolve('src/data');

function load<T extends z.ZodTypeAny>(rel: string, schema: T): z.infer<T> {
  const file = path.join(DATA, rel);
  let raw: unknown;
  try {
    // CORE_SCHEMA: 날짜처럼 보이는 값(2026-06-17)도 글자 그대로 읽습니다. 관리자 페이지(CMS)가 따옴표 없이 저장해도 안전합니다.
    raw = yaml.load(fs.readFileSync(file, 'utf8'), { schema: yaml.CORE_SCHEMA });
  } catch (e: any) {
    throw new Error(`\n[데이터 오류] src/data/${rel} 의 YAML 문법이 잘못되었습니다.\n${e.message}\n`);
  }
  const r = schema.safeParse(raw);
  if (!r.success) {
    const lines = r.error.issues.slice(0, 8).map((i) => {
      const where = i.path.map((p) => (typeof p === 'number' ? `${p + 1}번째 항목` : p)).join(' → ');
      return `  - ${where || '(파일 전체)'}: ${i.message}`;
    });
    throw new Error(`\n[데이터 오류] src/data/${rel}\n${lines.join('\n')}\n`);
  }
  return r.data;
}

const str = z.string().trim();
const opt = z.string().trim().optional().nullable().transform((v) => v || undefined);
const ym = z.union([z.string(), z.number()]).transform(String);

// ---------- publications ----------
const paper = z.object({
  title: str.min(1),
  authors: str.min(1),
  venue: str.min(1),
  year: z.preprocess((v) => (typeof v === 'string' && /^\d+$/.test(v.trim()) ? Number(v) : v), z.number().int().min(1980).max(2100).nullable()), // 관리자 페이지는 글자('2026')로 저장합니다
  month: z.number().int().min(1).max(12).optional(),
  index: z.enum(['SCI', 'SCIE', 'Scopus']).optional(),
  status: z.enum(['under-review', 'accepted']).optional(),
  doi: opt,
  url: opt,
});
const patent = z.object({
  title: str.min(1),
  title_en: opt,
  number: str.min(1),
  date: ym,
  status: z.enum(['granted', 'filed', 'pct']),
  office: opt,
  inventors: opt,
});
export type Paper = z.infer<typeof paper>;
export type Patent = z.infer<typeof patent>;

export const publications = {
  intlJournals: load('publications/international-journals.yaml', z.array(paper)),
  intlConferences: load('publications/international-conferences.yaml', z.array(paper)),
  domJournals: load('publications/domestic-journals.yaml', z.array(paper)),
  domConferences: load('publications/domestic-conferences.yaml', z.array(paper)),
  intlPatents: load('publications/international-patents.yaml', z.array(patent)),
  domPatents: load('publications/domestic-patents.yaml', z.array(patent)),
};

// ---------- projects ----------
const dateStr = z.string().regex(/^\d{4}\.\d{2}\.\d{2}$/, 'YYYY.MM.DD 형식이어야 합니다');
const project = z.object({
  title: str.min(1),
  start: dateStr,
  end: dateStr,
  funder: str.min(1),
  program: opt,
  role: opt,
  number: opt,
  parent: opt,
});
export type Project = z.infer<typeof project>;
export const projects = load('projects.yaml', z.array(project));
const today = new Date().toISOString().slice(0, 10).replace(/-/g, '.');
export const isOngoing = (p: Project) => p.end >= today;

// ---------- research ----------
export const research = load(
  'research.yaml',
  z.object({
    areas: z.array(z.object({ title: str, tags: z.array(str).default([]) })),
    featured: z.array(
      z.object({
        status: z.enum(['ongoing', 'completed']),
        funder: str,
        title: str,
        subtitle: opt,
        period: str,
        keywords: z.array(str).default([]),
        goals: z.array(str).default([]),
        figure: opt,
        // 그림: 경로 문자열 또는 { src, caption }
        figures: z.array(z.union([str.transform((src) => ({ src, caption: '' })), z.object({ src: str, caption: opt.transform((c) => c ?? '') })])).default([]),
      }),
    ),
  }),
);

// ---------- people ----------
export const professor = load(
  'people/professor.yaml',
  z.object({
    name: str, name_ko: str, degree: str, title: str, email: str, office: opt, office_hour: opt, photo: opt,
    career: z.array(z.object({ period: str, org: str })),
    education: z.array(z.object({ year: ym, degree: str, school: str })),
    activity: z.array(z.object({ period: ym, role: str })),
    awards: z.array(z.object({ date: ym, title: str, by: opt })),
    membership: z.array(z.object({ since: ym, org: str })),
  }),
);
const PROGRAM = { phd: 'Ph.D. Student', integrated: 'Integrated M.S./Ph.D.', ms: 'M.S. Student', undergrad: 'Undergraduate Researcher' } as const;
const PROGRAM_KO = { phd: '박사과정', integrated: '석박통합과정', ms: '석사과정', undergrad: '학부연구생' } as const;
export const programLabel = (p: keyof typeof PROGRAM) => ({ en: PROGRAM[p], ko: PROGRAM_KO[p] });
export const members = load(
  'people/members.yaml',
  z.array(z.object({
    id: str, name: str, name_en: opt,
    program: z.enum(['phd', 'integrated', 'ms', 'undergrad']),
    department: opt, since: z.union([z.string(), z.number()]).optional().nullable().transform((v) => (v ? String(v) : undefined)),
    interests: z.array(str).default([]), email: opt, photo: opt,
    contact: z.boolean().optional(), // true 이면 홈 Join Us 에 연락처로 표시
  })),
);
export const alumni = load(
  'people/alumni.yaml',
  z.array(z.object({ name: str, degree: opt, year: z.union([z.string(), z.number()]).optional().nullable(), affiliation: opt })),
);

// ---------- lab information ----------
// 맨 위 이름 옆 표시(brand), About 페이지 전체, 맨 아래 주소
export const lab = load('lab.yaml', z.object({
  brand: opt, title: str.min(1), lead: str,
  names: z.array(z.object({ heading: str, note: opt, letters: z.array(z.object({ letter: str, en: str, ko: opt })) })).default([]),
  intro: str, home_intro: str,
  since: z.coerce.number().int().min(1900).max(2100),
  stat_labels: z.object({ since: str, journals: str, projects: str, patents: str }),
  principles_title: opt,
  principles: z.array(z.object({ title: str, body: str })),
  contact: z.object({ address: str, address_en: opt, rooms: str, map_query: str, footer: str }),
}));

// ---------- news ----------
export const news = load(
  'news.yaml',
  z.array(z.object({
    date: z.string().regex(/^\d{4}-\d{2}(-\d{2})?$/, 'YYYY-MM-DD 또는 YYYY-MM 형식이어야 합니다'),
    category: z.enum(['award', 'grant', 'conference', 'notice', 'paper']),
    title: str.min(1),
    detail: opt,
    link: opt,
    image: opt, // 대표 사진. 예: /images/news/2026-06-ksic-summer-1.jpg (public/images/news/ 에 사진을 넣고 경로를 적습니다)
    alt: opt, // 사진 설명(시각장애인용). 없으면 제목을 씁니다.
    gallery: z.array(str).default([]), // 추가 사진들 (News 페이지에 작게 표시)
  })),
).sort((a, b) => b.date.localeCompare(a.date));

// ---------- derived numbers (home) ----------
export const stats = {
  since: lab.since,
  intlJournals: publications.intlJournals.filter((p) => !p.status).length,
  projects: projects.length,
  patents: publications.domPatents.length + publications.intlPatents.length,
  papers: Object.entries(publications).filter(([k]) => !k.includes('Patents')).reduce((n, [, v]) => n + v.length, 0),
};

// lab names to highlight in author lists
export const labNames = [
  professor.name, professor.name_ko, 'Cheolwoo YOU', 'YOU, Cheol Woo',
  ...members.flatMap((m) => [m.name, m.name_en].filter(Boolean) as string[]),
];

// ---------- home hero ----------
// 검색엔진 설정. 소유 확인 코드는 <meta> 태그를 통째로 붙여 넣어도 content 값만 꺼내 씁니다.
const code = opt.transform((v) => (v && (v.match(/content\s*=\s*["']([^"']+)["']/i)?.[1] ?? v).trim()) || undefined)
  .refine((v) => !v || /^[\w\-=.+/]+$/.test(v), '소유 확인 코드에 쓸 수 없는 글자가 있습니다. <meta ...> 태그를 그대로 붙여 넣어 주세요.');
export const site = load('site.yaml', z.object({ name: str.min(1), home_title: str.min(1), searchable: z.boolean().default(false), search_members: z.boolean().default(false), google_verification: code, naver_verification: code }));

export const home = load(
  'home.yaml',
  z.object({
    real_video: z.boolean().default(true),
    intro: z.object({ eyebrow: str, line1: str, line2: str, highlight: str, sub: str }),
    chapters: z.array(z.object({ num: ym, label: str, dark: z.boolean().default(false), title: str, body: str, tag: opt })).length(4, '장은 4개여야 합니다(장면과 맞춰져 있음)'),
  }),
);

// ---------- 페이지 구성 (관리자 페이지 → 페이지 꾸미기) ----------
export { FREE };
// src/data/layout/*.yaml 의 blocks 목록 순서대로 화면에 나옵니다. 고정 블록(소식 목록 등)과 자유 블록(글·사진·영상)을 섞어 씁니다.
// 여기서는 값이 이상해도 빌드를 멈추지 않습니다: 사진 파일이 없거나 모르는 블록이면 그 블록만 건너뜁니다.
const pick = <T extends [string, ...string[]]>(v: T) => z.enum(v).catch(v[0]);
const list = z.union([str.transform((s) => [s]), z.array(str)]).nullish().transform((v) => (v ?? []).filter(Boolean));
const block = z.object({
  type: str, show: z.boolean().catch(true),
  label: opt, title: opt, body: opt,
  // 자유 블록
  bg: pick(['auto', 'white', 'gray', 'dark']),
  align: pick(['left', 'center', 'right']),
  image: opt, alt: opt, caption: opt, tsize: z.enum(['s', 'm', 'l']).catch('m'),
  w: z.coerce.number().min(20).max(100).catch(70), // 사진·영상 폭(%)
  side: pick(['right', 'left']), share: z.coerce.number().min(25).max(75).catch(50), // 글+사진에서 사진이 차지하는 폭(%)
  images: list, cols: z.coerce.number().int().min(2).max(4).catch(3), crop: z.boolean().catch(true),
  video: opt, button_text: opt, button_link: opt,
  // 고정 블록
  show_stats: z.boolean().catch(true), show_principles: z.boolean().catch(true), principles_title: opt,
  count: z.coerce.number().int().min(1).max(12).catch(4),
});
export type Block = z.infer<typeof block> & { tone?: string };

const exists = (src?: string) => { if (!src || /^https?:/.test(src)) return true; try { return fs.existsSync(path.join('public', src)) || fs.existsSync(path.join('public', decodeURI(src))); } catch { return false; } };

/** 페이지 구성을 읽어 화면에 그릴 블록만 순서대로 돌려줍니다. fixed: 이 페이지의 고정 블록과 배경색('auto' 는 앞 블록과 번갈아). */
function layout(name: string, fixed: Record<string, string>) {
  const rel = `layout/${name}.yaml`;
  const { page: raw } = load(rel, z.object({ page: z.object({
    top: z.object({ label: opt, title: str.catch(name), lead: opt }).optional(),
    blocks: z.array(block).nullish().transform((v) => v ?? []),
  }) }));
  // 관리자 편집 화면용: 고정 블록을 숨긴 것·지운 것까지 모두 한 번씩
  const edit = Object.keys(fixed).map((type) => ({ ...(raw.blocks.find((b) => b.type === type) ?? block.parse({ type })), show: true, count: 8, show_stats: true, show_principles: true, tone: fixed[type] === 'auto' ? 'white' : fixed[type] })) as Block[];
  for (const b of edit) { b.title ??= ' '; b.label ??= ' '; b.body ??= ' '; b.principles_title ??= ' '; }
  const seen = new Set<string>();
  const skip = (b: Block, why: string) => { console.warn(`[페이지 구성] src/data/${rel}: '${b.title ?? b.type}' 블록을 건너뜁니다 (${why})`); return false; };
  const blocks = (raw.blocks.map((b) => ({ ...b })) as Block[]).filter((b) => {
    if (b.type in fixed) { if (seen.has(b.type)) return skip(b, '같은 고정 블록이 두 번'); seen.add(b.type); return b.show; }
    if (!FREE.includes(b.type)) return skip(b, '모르는 종류');
    if (!b.show) return false;
    if (!exists(b.image)) { console.warn(`[페이지 구성] 사진 없음: ${b.image}`); b.image = undefined; }
    b.images = b.images.filter(exists);
    if (b.type === 'photo' && !b.image) return skip(b, '사진이 없음');
    if (b.type === 'gallery' && !b.images.length) return skip(b, '사진이 없음');
    if (b.type === 'video' && !youtubeId(b.video)) return skip(b, '유튜브 주소가 아님');
    if ((b.type === 'text' || b.type === 'split') && !b.title && !b.body && !b.image) return skip(b, '내용이 없음');
    return true;
  });
  // 본문(목록)은 지울 수 없습니다. 목록에서 빠졌으면 맨 앞에 다시 넣습니다.
  if ('main' in fixed && !seen.has('main')) blocks.unshift({ ...block.parse({ type: 'main' }) });
  let prev = '';
  for (const b of blocks) {
    const want = b.type in fixed ? fixed[b.type] : b.bg;
    b.tone = want === 'auto' ? (prev === 'white' ? 'gray' : 'white') : want;
    prev = b.tone;
  }
  return { top: raw.top!, blocks, edit, fixed, raw: raw as { top?: typeof raw.top; blocks: Block[] } };
}
// 값은 그 블록의 배경(본문은 '끝나는 쪽' 배경): 자유 블록의 '자동' 배경이 바로 앞과 겹치지 않게 하는 데 씁니다.
const main = (tone: string) => ({ main: tone });
export const layouts = {
  home: layout('home', { intro: 'white', areas: 'dark', projects: 'white', news: 'gray', join: 'blue' }),
  about: layout('about', { names: 'auto', principles: 'auto', stats: 'auto', directions: 'auto', contact: 'auto' }),
  research: layout('research', main('white')), projects: layout('projects', main('gray')), publications: layout('publications', main('gray')), news: layout('news', main('white')),
  professor: layout('professor', main('white')), members: layout('members', main('white')), alumni: layout('alumni', main('white')),
};
