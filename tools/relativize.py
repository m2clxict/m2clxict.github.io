"""Rewrite root-absolute URLs in a built Astro site to relative ones so it works
from any folder (used for the Claude artifact preview)."""
import os, re, sys
root = sys.argv[1]
SEARCH = '<meta name="claude:search" content="xICT Lab(명지대학교 이동통신 및 확장지능 초연결 연구실) 웹사이트 미리보기입니다. 스크롤하면 저궤도 위성에서 위성 지상국, 도시의 Cell-Free 빔포커싱, 차량·드론 연결, VR 사용자와 배송 로봇까지 이어지는 3D 장면이 나오고, 상단 메뉴로 연구·과제·논문·구성원 페이지를 볼 수 있습니다.">'
for dp, _, fs in os.walk(root):
    for f in fs:
        if not f.endswith('.html'): continue
        p = os.path.join(dp, f)
        rel = os.path.relpath(root, dp)
        pre = '.' if rel == '.' else rel
        s = open(p, encoding='utf-8').read()
        def fix(m):
            attr, q, url = m.group(1), m.group(2), m.group(3)
            path, frag = (url.split('#', 1) + [''])[:2]
            frag = ('#' + frag) if '#' in url else ''
            path = path.rstrip('/')
            if path == '': target = 'index.html'
            elif os.path.splitext(path)[1]: target = path.lstrip('/')
            else: target = path.lstrip('/') + '/index.html'
            return f'{attr}={q}{pre}/{target}{frag}{q}'
        s = re.sub(r'\b(href|src|data-base)=(["\'])(/(?!/)[^"\']*)\2', fix, s)
        s = s.replace('data-base=""', f'data-base="{pre}"')
        s = re.sub(r'data-base(?=[\s>])(?!=)', f'data-base="{pre}"', s)
        s = re.sub(r'url\((/(?!/)[^)]*)\)', lambda m: f'url({pre}{m.group(1)})', s)
        s = s.replace('"base":"/"', f'"base":"{pre}/"')  # 편집 화면(ve-data)
        if p == os.path.join(root, 'index.html') and 'claude:search' not in s:
            s = s.replace('</title>', '</title>\n' + SEARCH, 1)
        open(p, 'w', encoding='utf-8').write(s)
print('ok')
