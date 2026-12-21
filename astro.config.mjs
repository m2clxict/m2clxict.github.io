import { defineConfig } from 'astro/config';

// GitHub Pages: 조직 페이지(m2clxict.github.io)는 base '/'.
// 다른 이름의 저장소에 올리면 배포 워크플로가 BASE_PATH 를 '/저장소이름' 으로 넘겨 줍니다.
// PREVIEW=1 은 상대 경로 미리보기 빌드(preview-dist/)용입니다. 평소에는 신경 쓰지 않아도 됩니다.
const preview = !!process.env.PREVIEW;
export default defineConfig({
  site: process.env.SITE_URL || 'https://m2clxict.github.io',
  base: process.env.BASE_PATH || '/',
  trailingSlash: 'ignore',
  outDir: preview ? './preview-dist' : './dist',
  build: { format: 'directory', assets: preview ? 'assets' : '_astro' },
  vite: { build: { chunkSizeWarningLimit: 900, modulePreload: preview ? false : undefined } },
});
