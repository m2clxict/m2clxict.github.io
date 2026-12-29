import { defineConfig } from 'astro/config';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';

// 3D 장면이 불러오는 파일(사람 모델·지구 텍스처)은 이름이 그대로라 브라우저·GitHub 캐시에 옛 버전이 남을 수 있습니다.
// 내용으로 만든 짧은 해시를 주소 끝(?v=)에 붙여, 파일이 바뀌면 바로 새 파일을 받게 합니다.
const ver = (f) => { try { return createHash('md5').update(readFileSync(new URL('./public/' + f, import.meta.url))).digest('hex').slice(0, 8); } catch { return '0'; } };
const ASSET_V = { people: ver('models/people.json'), day: ver('textures/earth_day.webp'), night: ver('textures/earth_night.webp'), spec: ver('textures/earth_spec.webp'), clouds: ver('textures/earth_clouds.webp'), photo: createHash('md5').update(readdirSync(new URL('./public/world', import.meta.url), { recursive: true }).map(String).sort().map((f) => ver('world/' + f)).join('')).digest('hex').slice(0, 8) };

// GitHub Pages: 조직 페이지(m2clxict.github.io)는 base '/'.
// 다른 이름의 저장소에 올리면 배포 워크플로가 BASE_PATH 를 '/저장소이름' 으로 넘겨 줍니다.
// PREVIEW=1 은 상대 경로 미리보기 빌드(preview-dist/)용입니다. 평소에는 신경 쓰지 않아도 됩니다.
const preview = !!process.env.PREVIEW;
export default defineConfig({
  site: process.env.SITE_URL || 'https://xict.mju.ac.kr',
  base: process.env.BASE_PATH || '/',
  trailingSlash: 'ignore',
  outDir: preview ? './preview-dist' : './dist',
  build: { format: 'directory', assets: preview ? 'assets' : '_astro' },
  vite: { define: { __ASSET_V__: JSON.stringify(ASSET_V) }, build: { chunkSizeWarningLimit: 900, modulePreload: preview ? false : undefined } },
});
