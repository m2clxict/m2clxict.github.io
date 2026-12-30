/** 저자 목록에서 연구실 사람 이름을 굵게. t 는 이미 HTML 이스케이프된 글이어야 합니다. */
export const boldNames = (list: string[]) => {
  const names = [...new Set(list)].sort((a, b) => b.length - a.length).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const re = new RegExp(`(${names.join('|')})`, 'gi');
  return (t: string) => t.replace(re, '<strong>$1</strong>');
};
