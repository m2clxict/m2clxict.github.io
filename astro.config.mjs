import { defineConfig } from 'astro/config';

// GitHub Pages: 조직 페이지(m2clxict.github.io)는 base '/'.
// 다른 이름의 저장소에 올리면 배포 워크플로가 BASE_PATH 를 '/저장소이름' 으로 넘겨 줍니다.
export default defineConfig({
  site: process.env.SITE_URL || 'https://m2clxict.github.io',
  base: process.env.BASE_PATH || '/',
  trailingSlash: 'ignore',
  build: { format: 'directory' },
  vite: { build: { chunkSizeWarningLimit: 900 } },
});
