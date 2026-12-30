// 관리자 화면의 미리보기가 쓰는 사이트 스타일. 사이트와 같은 파일을 그대로 내보내므로 디자인을 바꾸면 미리보기도 같이 바뀝니다.
import global from '../../styles/global.css?raw';
import blocks from '../../styles/blocks.css?raw';
// 미리보기 칸은 좁지만 PC 배치로 보여 주려고 자유 블록의 휴대폰용 규칙은 뺍니다(화면은 preview.js 에서 축소).
export const GET = () => new Response(global + blocks.replace(/@media \(max-width: 760px\) \{[\s\S]*?\n\}/, ''), { headers: { 'content-type': 'text/css; charset=utf-8' } });
