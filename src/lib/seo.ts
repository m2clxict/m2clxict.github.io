// 검색엔진에 보여 줄 페이지 목록과 판단
import { u } from './url';
import { site } from './data';
import { pubCats } from './nav';

const base = ['/', '/about/', '/research/', '/projects/', '/publications/', ...pubCats.map((c) => `/publications/${c.slug}/`), '/people/professor/', '/news/'];
const members = ['/people/', '/people/members/', '/people/alumni/']; // 학생 이름·사진·이메일이 있는 페이지
const preview = !!process.env.PREVIEW;
export const pages = !site.searchable || preview ? [] : [...base, ...(site.search_members ? members : [])].map((p) => u(p));
export const indexable = (path: string) => pages.includes(path);
