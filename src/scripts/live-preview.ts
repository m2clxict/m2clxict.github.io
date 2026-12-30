// 관리자 → 홈 → '첫 화면 장면의 글'을 고칠 때 보이는 실제 첫 화면
import { createLive } from './live';
const show = createLive(JSON.parse(document.getElementById('lv-data')!.textContent!));
let host: any = {}; try { host = parent; } catch { /* 다른 사이트 안 */ }
document.documentElement.classList.add('lv');
addEventListener('click', (e) => { if ((e.target as HTMLElement).closest('a[href], button.zoom')) { e.preventDefault(); e.stopPropagation(); } }, true);
show(JSON.parse(document.getElementById('lv-data')!.textContent!).value);
try { host.xictScene?.((v: any, a: any) => show(v, a)); } catch { /* 주소를 직접 연 경우 */ }
