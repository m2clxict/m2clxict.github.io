import type { APIRoute } from 'astro';
import { u } from '../lib/url';
// 막을 페이지는 robots.txt 가 아니라 페이지 안의 noindex 로 알립니다(robots.txt 로 막으면 noindex 를 읽지 못함).
export const GET: APIRoute = ({ site }) => new Response(`User-agent: *\nAllow: /\n\nSitemap: ${new URL(u('/sitemap.xml'), site).href}\n`, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
