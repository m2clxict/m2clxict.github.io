// 사이트 내부 링크는 항상 u('/publications') 처럼 써야 GitHub Pages 하위 경로에서도 동작합니다.
const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');
export const u = (p: string) => (p.startsWith('http') ? p : `${BASE}${p.startsWith('/') ? p : `/${p}`}`);
