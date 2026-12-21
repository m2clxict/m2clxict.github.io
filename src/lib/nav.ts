// 상단 메뉴 구조. 메뉴를 바꾸려면 이 파일만 고치면 됩니다.
export const pubCats = [
  { slug: 'international-journals', key: 'intlJournals', name: 'International Journals', kind: 'paper' },
  { slug: 'domestic-journals', key: 'domJournals', name: 'Domestic Journals', kind: 'paper' },
  { slug: 'international-conferences', key: 'intlConferences', name: 'International Conferences', kind: 'paper' },
  { slug: 'domestic-conferences', key: 'domConferences', name: 'Domestic Conferences', kind: 'paper' },
  { slug: 'international-patents', key: 'intlPatents', name: 'International Patents', kind: 'patent' },
  { slug: 'domestic-patents', key: 'domPatents', name: 'Domestic Patents', kind: 'patent' },
] as const;

export const peopleSubs = [
  { slug: 'professor', name: 'Professor' },
  { slug: 'members', name: 'Members' },
  { slug: 'alumni', name: 'Alumni' },
] as const;

export type NavItem = { key: string; label: string; href: string; sub?: { label: string; href: string }[] };

export const nav: NavItem[] = [
  { key: 'about', label: 'About', href: '/about' },
  { key: 'research', label: 'Research', href: '/research' },
  { key: 'projects', label: 'Projects', href: '/projects' },
  {
    key: 'publications', label: 'Publications', href: '/publications',
    sub: [{ label: 'All Publications', href: '/publications' }, ...pubCats.map((c) => ({ label: c.name, href: `/publications/${c.slug}` }))],
  },
  {
    key: 'people', label: 'People', href: '/people',
    sub: peopleSubs.map((p) => ({ label: p.name, href: `/people/${p.slug}` })),
  },
  { key: 'news', label: 'News', href: '/news' },
];
