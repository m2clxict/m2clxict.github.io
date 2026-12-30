"""미리보기(preview-dist)에 '관리자 체험판'을 넣습니다. 실제 관리자 프로그램을 그대로 쓰되, 저장은 브라우저 메모리에만 합니다.
사용: python3 tools/demo_admin.py preview-dist <@sveltia/cms 패키지 폴더> <immutable.es.js>"""
import base64, sys, os, json, re, glob, shutil, yaml
out, pkg, imm = sys.argv[1:4]
A = os.path.join(out, 'admin'); C = os.path.join(A, 'cms'); os.makedirs(C + '/chunks', exist_ok=True); os.makedirs(C + '/fonts', exist_ok=True)

js = open(pkg + '/dist/sveltia-cms.js', encoding='utf-8').read()
def sub(pat, rep, n=1):
    global js
    js, k = re.subn(pat, rep, js); assert k == n, (pat, k)
F = {r'material-symbols-outlined:vf@[\d.]+/latin-wght-normal': 'material-symbols-outlined-latin-wght-normal', r'noto-mono@[\d.]+/latin-400-normal': 'noto-mono-latin-400-normal', r'source-sans-3:vf@[\d.]+/latin-wght-italic': 'source-sans-3-latin-wght-italic', r'source-sans-3:vf@[\d.]+/latin-wght-normal': 'source-sans-3-latin-wght-normal'}
for p, n in F.items():
    f = [x for x in glob.glob(pkg + '/npm/assets/*.woff2') if os.path.basename(x).startswith(n)][0]
    shutil.copy(f, f'{C}/fonts/{n}.woff2'); sub(r'https://cdn\.jsdelivr\.net/fontsource/fonts/' + p + r'\.woff2', f'cms/fonts/{n}.woff2')
# 미리보기 칸을 blob 주소 대신 srcdoc 으로(미리보기 사이트의 보안 설정에서도 열리게)
sub(r'(\w+)=URL\.createObjectURL\(new Blob\(\[(\w+)\],\{type:`text/html`\}\)\);', r'\1=\2;')
sub(r'(z\(i\))\.src=a\}', r'\1.srcdoc=a}')
sub(r'loader:\(\)=>\w+\(`immutable`,`dist/immutable\.es\.js`\)', 'loader:()=>import(new URL(`cms/immutable.es.js`,location.href.split(`#`)[0]).href)')
open(C + '/sveltia-cms.js', 'w', encoding='utf-8').write(re.sub(r'\n//# sourceMappingURL=.*', '', js)); shutil.copy(imm, C + '/immutable.es.js'); shutil.copy(pkg + '/LICENSE.txt', C + '/LICENSE.txt')
# 필요한 부품 파일만 따라가며 복사
todo, seen = ['chunks/fs.js', 'chunks/react-dom.js'], set()
while todo:
    n = todo.pop()
    if n in seen: continue
    seen.add(n); t = re.sub(r'\n//# sourceMappingURL=.*', '', open(f'{pkg}/dist/{n}', encoding='utf-8').read())
    os.makedirs(os.path.dirname(f'{C}/{n}'), exist_ok=True); open(f'{C}/{n}', 'w', encoding='utf-8').write(t)
    for m in re.findall(r'(?:from|import)\s*\(?\s*[`"\'](\.{1,2}/[^`"\']+\.js)[`"\']', t): todo.append(os.path.normpath(os.path.join(os.path.dirname(n), m)))
print('부품', len(seen)); shutil.copy(pkg + '/locales/ko.json', C + '/ko.json')

cfg = yaml.safe_load(open('public/admin/config.yml', encoding='utf-8'))
cfg['backend'] = {'name': 'test-repo'}; cfg['load_config_file'] = False; cfg['logo'] = {'src': 'data:image/svg+xml;base64,' + base64.b64encode(open('public/favicon.svg', 'rb').read()).decode()}; cfg['app_title'] = 'xICT Lab 관리자 (체험판)'
for k in ('site_url', 'display_url'): cfg.pop(k, None)
seed = {os.path.relpath(f): open(f, encoding='utf-8').read() for f in glob.glob('src/data/**/*.yaml', recursive=True)}
pics = {f: os.path.getsize(f) for d in ('news', 'people', 'research') for f in glob.glob(f'public/images/{d}/*')}
json.dump({'config': cfg, 'files': seed, 'pics': pics}, open(A + '/demo.json', 'w', encoding='utf-8'), ensure_ascii=False)

open(A + '/demo.js', 'w', encoding='utf-8').write('''// 관리자 체험판: 파일을 브라우저 메모리에만 두는 연습용 저장소. 새로고침하면 처음으로 돌아갑니다.
(() => {
  const err = (n) => new DOMException(n, n), T = Date.now();
  class F {
    kind = 'file'; constructor(name, data, up) { this.name = name; this.data = data; this.up = up; this.at = T; }
    async getFile() { if (typeof this.data === 'function') this.data = await this.data(); return new File([this.data], this.name, { type: this.data.type || '', lastModified: this.at }); }
    async createWritable() { const p = []; return { write: async (d) => { p.push(d && d.data !== undefined ? d.data : d); }, close: async () => { const b = p[0]; this.data = new Blob(p, { type: (b && b.type) || '' }); this.at = Date.now(); share(this); } }; }
    async move(a, b) { const was = path(this), to = typeof a === 'string' ? this.up : a, n = typeof a === 'string' ? a : b || this.name; this.up.m.delete(this.name); this.name = n; this.up = to; to.m.set(n, this); if (was && up) up.xictFS.del(was); share(this); }
    async isSameEntry(o) { return o === this; } async queryPermission() { return 'granted'; }
  }
  class D {
    kind = 'directory'; m = new Map(); constructor(name) { this.name = name; }
    get(n, C, o) { let x = this.m.get(n); if (!x) { if (!o?.create) throw err('NotFoundError'); x = C === D ? new D(n) : new F(n, new Blob([]), this); this.m.set(n, x); } if (!(x instanceof C)) throw err('TypeMismatchError'); return x; }
    async getDirectoryHandle(n, o) { return this.get(n, D, o); } async getFileHandle(n, o) { return this.get(n, F, o); }
    async removeEntry(n) { if (!this.m.delete(n)) throw err('NotFoundError'); }
    async *entries() { yield* [...this.m]; } async *keys() { yield* [...this.m.keys()]; } async *values() { yield* [...this.m.values()]; } [Symbol.asyncIterator]() { return this.entries(); }
    async isSameEntry(o) { return o === this; } async queryPermission() { return 'granted'; }
  }
  // 편집 화면의 오른쪽 칸은 따로 도는 창이라, 저장한 파일을 바깥 창과 서로 맞춰 둡니다
  const path = (f) => { const find = (d, at) => { for (const [n, x] of d.m) { if (x === f) return at + n; if (x instanceof D) { const r = find(x, at + n + '/'); if (r) return r; } } }; return find(repo, ''); };
  const up = window.xictPanel ? parent : null, share = (f) => { const p = path(f); if (!p) return; if (up) up.xictFS.set(p, f.data); };
  const root = new D(''), repo = root.get('sveltia-cms-test', D, { create: true });
  const put = (path, data) => { const p = path.split('/'), n = p.pop(); let d = repo; for (const x of p) d = d.get(x, D, { create: true }); d.m.set(n, new F(n, data, d)); };
  window.xictFS = { set: put, del: (p) => { if (window.xictPanel) return; const a = p.split('/'), n = a.pop(); let d = repo; for (const x of a) d = d?.m.get(x); d?.m.delete(n); }, all: (d = repo, at = '') => [...d.m].flatMap(([n, x]) => (x instanceof D ? window.xictFS.all(x, at + n + '/') : [[at + n, x.data]])) };
  globalThis.FileSystemFileHandle = F; globalThis.FileSystemDirectoryHandle = D;
  const st = { getDirectory: async () => root, estimate: async () => ({ usage: 0, quota: 1e9 }), persist: async () => false, persisted: async () => false };
  try { Object.defineProperty(navigator, 'storage', { configurable: true, value: st }); } catch { navigator.storage.getDirectory = st.getDirectory; }
  // 지난번 연습에서 남은 임시 저장본은 지우고 시작합니다
  if (!up) try { indexedDB.deleteDatabase('test-repo:sveltia-cms-test'); } catch {}
  // 바깥 서버 대신 같이 넣어 둔 한국어 번역을 씁니다. 새 버전 확인은 하지 않습니다.
  const real = window.fetch.bind(window);
  window.fetch = (u, o) => { const s = String(u?.url || u); return /unpkg\\.com.*\\/locales\\//.test(s) ? real('cms/ko.json', o) : /^https:\\/\\/(unpkg|api\\.github)\\.com/.test(s) ? Promise.resolve(new Response('{}', { status: 404 })) : real(u, o); };
  window.xictDemo = true; window.CMS_MANUAL_INIT = true;
  const load = (s) => new Promise((ok, no) => document.body.append(Object.assign(document.createElement('script'), { src: s, onload: ok, onerror: no })));
  const wait = document.getElementById('wait'); if (window.xictPanel) { document.querySelector('.demo').remove(); wait.textContent = '여는 중입니다…'; }
  (async () => {
    const d = await (await fetch('demo.json')).json();
    if (up) { for (const [p, x] of up.xictFS.all()) put(p, x); for (const c of d.config.collections) delete c.hide; }
    else {
      for (const [p, t] of Object.entries(d.files)) put(p, new Blob([t]));
      for (const p of Object.keys(d.pics)) put(p, async () => (await fetch('../' + p.replace('public/', ''))).blob());
    }
    await load('cms/sveltia-cms.js'); await load('editor.js'); await load('panel.js'); await load('start.js');
    try { localStorage.setItem('sveltia-cms.locale', '"ko"'); } catch {}
    CMS.init({ config: d.config });
    // 로그인 화면은 건너뜁니다
    const t = setInterval(() => { if (/^#\\/collections/.test(location.hash) && !document.querySelector('[role=progressbar]')) { clearInterval(t); wait.remove(); return; } const b = [...document.querySelectorAll('button')].find((x) => /테스트 저장소|Test Repository/i.test(x.textContent)); if (b) b.click(); }, 250);
    setTimeout(() => { clearInterval(t); wait.remove(); }, 25000);
  })().catch((e) => { wait.textContent = '체험판을 열지 못했습니다. ' + (e?.message || ''); });
})();
''')
open(A + '/index.html', 'w', encoding='utf-8').write('''<!doctype html>
<html lang="ko">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>xICT Lab 관리자 체험판</title>
    <meta name="claude:search" content="xICT Lab 웹사이트의 관리자 페이지 체험판입니다. 실제 화면 위에서 글·사진·순서를 고치고 소식·구성원·논문을 추가하는 연습을 할 수 있고, 저장해도 실제 사이트는 바뀌지 않습니다." />
    <style>
      #wait { position: fixed; inset: 0; z-index: 200; display: grid; place-items: center; padding: 24px; background: #fff; color: #0B0D12; font: 600 17px/1.6 'Noto Sans KR', system-ui, sans-serif; text-align: center; }
      .demo { position: fixed; z-index: 80; right: 12px; bottom: 12px; padding: 9px 13px; background: #FFE27A; color: #0B0D12; font: 600 13px/1.4 'Noto Sans KR', system-ui, sans-serif; pointer-events: none; }
      @media (max-width: 767px) { .demo { bottom: auto; top: 12px; right: 50%; translate: 50% 0; padding: 7px 10px; font-size: 12px; } }
    </style>
  </head>
  <body>
    <div id="wait">관리자 체험판을 여는 중입니다…</div>
    <div class="demo">체험판 · 실제 사이트는 바뀌지 않습니다</div>
    <script src="boot.js"></script>
    <script src="demo.js"></script>
  </body>
</html>
''')
print('demo ok', sum(os.path.getsize(os.path.join(d, f)) for d, _, fs in os.walk(C) for f in fs) // 1024, 'KB')
