import { labNames } from './data';
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const names = [...new Set(labNames)].sort((a, b) => b.length - a.length).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
const re = new RegExp(`(${names.join('|')})`, 'gi');
/** 저자 목록에서 교수님·재학생 이름을 굵게 표시 */
export const highlight = (authors: string) => esc(authors).replace(re, '<strong>$1</strong>');
export const initials = (name: string) => (/[가-힣]/.test(name) ? name.slice(-2) : name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase());
