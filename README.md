# xICT Lab 홈페이지

명지대학교 이동통신 및 확장지능 초연결 연구실(xICT Lab, formerly M²CL) 홈페이지 소스입니다.

- 주소: https://m2clxict.github.io (학교 도메인 연결 시 https://xict.mju.ac.kr)
- 만든 도구: [Astro](https://astro.build) 정적 사이트 + GitHub Pages 자동 배포
- 내용은 전부 `src/data/` 의 **YAML 파일**에 있습니다. 코드를 몰라도 이 파일만 고치면 사이트가 바뀝니다.

---

## 0. 가장 쉬운 방법: 관리자 페이지 (`/admin`)

사이트 맨 아래 **관리자** 링크(또는 `https://m2clxict.github.io/admin/`)로 들어가면 뉴스·재학생·졸업생·논문·특허·과제와
홈 첫 화면 문구·연구실 소개·교수님 정보·Research 페이지까지 양식에 맞춰 쓰고 사진도 끌어다 올릴 수 있습니다. 저장하면 GitHub 에 커밋되고 **1~2분 뒤** 사이트에 반영됩니다.

- 로그인은 **아이디·비밀번호**로 합니다(GitHub 계정 불필요). 계정은 관리자가 **Administration → Users** 에서 만들어 줍니다.
  - 로그인 서버: Sveltia CMS Additions, Cloudflare Worker `sveltia-cms-additions.m2cl-xict-ad5.workers.dev`
    (Cloudflare 계정과 m2clxict GitHub 의 `sveltia-cms-additions` 저장소). 설정은 `public/admin/config.yml` 의 `auth_type`, `base_url`.
  - 관리자 비밀값(ADMIN_SECRET)은 연구실 비밀번호 관리자에만 보관합니다. 관리자 비밀번호를 잊으면 로그인 화면 **Use Admin Secret** → **Reset Admin Password**.
  - 사이트 주소가 바뀌면(예: xict.mju.ac.kr) **Administration → Domains** 에 새 주소를 추가해야 로그인됩니다.
  - 연구실을 떠난 사람의 계정은 바로 지웁니다.
- **관리자 모드**: `/admin` 에 로그인해 연 뒤 3시간 동안(관리자 페이지가 열려 있으면 계속) 사이트 각 페이지 오른쪽 아래에 **연필 버튼**이, 부분마다 '소식 고치기' 같은 버튼이 뜹니다. 연필을 누르면 메뉴 없이 그 페이지의 편집 화면이 바로 열리고, 부분 버튼은 그 부분을 바로 엽니다(`src/components/EditFab.astro`). 방문자에게는 보이지 않습니다.
- 사진은 휴대폰 원본 그대로 끌어다 놓으면 됩니다. 올릴 때 자동으로 긴 변 1600px WebP 로 줄어들고, 파일 이름의 공백·괄호도 하이픈으로 바뀝니다.
- 저장할 때마다 커밋이 하나씩 생깁니다. 형식이 틀리면 배포만 실패하고 사이트는 이전 상태로 남습니다(Actions 탭에 ❌).
- **저장 안내**: 저장하면 사이트 반영이 끝났는지, 실패했는지 화면 위쪽에 알려 줍니다(`public/admin/start.js`).
- **편집 화면**: 페이지마다 화면이 하나입니다. 실제 사이트 화면이 그대로 뜨고, 글은 눌러서 쓰고, 사진은 끌어다 놓고, 블록은 ⠿ 를 잡고 끌어 옮깁니다. 소식·구성원·논문·과제·교수님 정보는 화면에서 그 글을 누르면 오른쪽 칸에 입력칸이 열리고, 입력하는 대로 왼쪽 화면이 바뀝니다. **저장** 버튼 하나로 모두 저장합니다(Ctrl+S).
  - 데이터: `src/data/layout/*.yaml`(형식은 `src/lib/data.ts` 의 `block`). 자유 블록 모양: `src/lib/free-block.ts` + `src/styles/blocks.css`(사이트와 편집 화면이 같이 씀). 편집 동작: `src/scripts/visual-edit.ts`. 관리자 프로그램과 잇는 곳: `public/admin/editor.js`.
  - 사진 파일이 없거나 모르는 블록은 건너뛰고 빌드합니다(사이트가 멈추지 않음). 하위 페이지의 본문(목록)은 지울 수 없습니다.
- **오른쪽 칸**(개발자용): 관리자 프로그램을 `/admin/?panel=1` 로 한 번 더 띄워 입력칸만 보이게 한 것입니다. `public/admin/editor.js`(위쪽 막대·칸 열기·저장), `boot.js`·`panel.js`(칸 안쪽), `src/scripts/live.ts`(입력값을 왼쪽 화면에 반영). 부품(.astro)의 HTML 을 바꾸면 `live.ts` 도 같게 맞춰 주세요. 첫 화면 메뉴에서 숨긴 항목은 `config.yml` 에 `hide: true` 로 적혀 있습니다.
- **부분별 버튼**: 관리자 모드에서는 사이트 각 부분 오른쪽 위에 '소식 고치기', '위치·숨기기' 같은 버튼이 뜹니다(`data-ed` 속성).
- 상단 메뉴 구성, 전체 디자인(글씨체·색), 3D 장면은 관리자 페이지에서 바꿀 수 없습니다(6장, 개발자용).
- 설정 파일: `public/admin/config.yml`. 데이터 항목을 바꾸면 `src/lib/data.ts` 도 같이 바꿔야 합니다.

## 1. 내용 수정하는 법 (GitHub 웹에서, 설치 불필요)

1. GitHub 에서 고칠 파일을 엽니다. 예: `src/data/news.yaml`
2. 오른쪽 위 연필 아이콘(✏️ Edit)을 누릅니다.
3. 아래 예시 형식대로 고칩니다. **들여쓰기(공백 2칸)와 `-` 기호를 지켜 주세요.**
4. **Commit changes…** → *Create a new branch and start a pull request* 를 고르고 PR 을 만듭니다.
5. PR 화면에서 자동 검사(✅/❌)가 끝날 때까지 기다립니다.
   - ✅ 이면 담당자가 **Merge** → 2~3분 뒤 사이트에 반영됩니다.
   - ❌ 이면 *Details* 를 눌러 로그에서 `[데이터 오류]` 줄을 찾으세요. 어느 파일의 몇 번째 항목이 틀렸는지 적혀 있습니다.

> 형식이 틀린 내용은 사이트에 절대 반영되지 않습니다. 겁내지 말고 고쳐 보세요.
>
> 첫 화면 문구는 `src/data/home.yaml` 에 있습니다. 줄을 바꾸고 싶은 자리에 `<br>` 을 넣으세요.

### 어떤 파일을 고치나요?

| 바꾸고 싶은 것 | 파일 |
|---|---|
| 뉴스(수상·선정·학회) | `src/data/news.yaml` |
| 논문 | `src/data/publications/international-journals.yaml` 등 4개 |
| 특허 | `src/data/publications/international-patents.yaml`, `domestic-patents.yaml` |
| 연구 과제 목록 | `src/data/projects.yaml` |
| 연구 분야 / 과제 상세 설명 | `src/data/research.yaml` |
| 재학생 | `src/data/people/members.yaml` |
| 졸업생 | `src/data/people/alumni.yaml` |
| 교수님 이력 | `src/data/people/professor.yaml` |
| 연구실 소개(About 전체), 맨 위 로고 옆 이름, 맨 아래 주소 | `src/data/lab.yaml` (관리자 페이지 → 페이지 문구 → 연구실 소개) |
| 홈 첫 화면 문구(스크롤 장면 설명) | `src/data/home.yaml` (관리자 페이지 → 페이지 문구 → 홈 첫 화면) |

---

## 2. 자주 하는 일 — 복사해서 쓰는 예시

### 뉴스 추가 (`news.yaml` 맨 위에)
```yaml
- date: "2027-02-05"          # YYYY-MM-DD (날짜를 모르면 "2027-02")
  category: award             # award | grant | conference | notice | paper
  title: 홍길동 연구원, 2027년도 한국통신학회 동계종합학술발표회 우수논문상
  detail: 논문 제목 또는 한 줄 설명   # 없으면 줄 삭제
```

뉴스 카드에는 사진이 함께 나옵니다. 사진을 `public/images/news/` 에 올리고 그 항목에 아래 두 줄을 더하세요. 가로세로 4:3 비율(예: 1200×900)이 가장 잘 맞습니다. 사진이 없으면 연구 분야 그림(3D 장면) 5장 중 하나가 자동으로 들어갑니다.

```yaml
  image: /images/news/2026-06-ksic.jpg
  alt: 하계종합학술발표회에서 발표하는 곽희주 연구원
```

홈 화면에는 날짜가 가장 최근인 4개가 자동으로 나옵니다.

### Research 페이지 과제 그림 바꾸기
`public/images/research/` 의 그림은 지금 임시 그림입니다. 같은 파일 이름으로 덮어쓰면 바로 바뀝니다.

| 과제 | 파일 |
|---|---|
| Cell-Free Massive MIMO 빔 포커싱 (NRF, 2026–2030) | `cellfree-beamfocus.jpg` |
| 기지국 에너지 초절감 Air Interface (NRF, 2024–2027) | `energy-air-interface.jpg` |
| 저궤도 위성 네트워크 슬라이스 (ETRI, 2025–2026) | `leo-network-slice.jpg` |
| 스트리밍 3차원 디지털미디어 (IITP, 2023–2025) | `3d-media-streaming.jpg` |
| 6G STAR-MAC (IITP, 2021–2025) | `star-mac.jpg` |

파일 형식이나 이름을 바꾸려면 `src/data/research.yaml` 의 `figure:` 경로도 같이 고치세요.

### 국제 저널 논문 추가 (`international-journals.yaml` 맨 위에)
```yaml
- title: Paper Title Here
  authors: Gildong Hong, Somin Park, Cheolwoo You
  venue: IEEE Transactions on Wireless Communications, Vol. 26, pp. 100-112, Mar. 2027
  year: 2027
  month: 3                    # 선택
  index: SCIE                 # 선택: SCI | SCIE | Scopus
  doi: 10.1109/TWC.2027.1234567   # 선택: https://doi.org/ 뒤의 부분만
```
심사 중인 논문은 `status: under-review` 를 추가하면 맨 위 *Under review* 에 묶여 나옵니다.
학회·국내 논문 파일도 같은 형식입니다(`index` 는 생략).

### 특허 추가
```yaml
- title: 특허 제목
  number: 10-2027-0012345
  date: "2027.01.20"
  status: filed               # granted(등록) | filed(출원) | pct
  inventors: 홍길동, 유철우     # 선택
```

### 과제 추가 (`projects.yaml` 맨 위에)
```yaml
- title: 과제명
  start: "2027.03.01"
  end: "2030.02.28"
  funder: 한국연구재단
  program: 중견연구           # 선택
  role: 연구책임              # 선택
  number: RS-2027-00000000    # 선택
```
진행 중/종료는 `end` 날짜로 자동 분류됩니다.

### 새 학생 입학 / 졸업
- 입학: `members.yaml` 에 항목 추가 (`program`: `phd` | `integrated` | `ms` | `undergrad`)
- 졸업: `members.yaml` 에서 지우고 `alumni.yaml` 에 `- { name: 홍길동, degree: MS, year: 2027, affiliation: 삼성전자 }` 추가

### 사진 넣기
1. `public/images/people/` 폴더에 사진을 올립니다 (GitHub 웹: *Add file → Upload files*). 파일명은 영문, 예: `park-somin.jpg`
2. 해당 사람의 `photo:` 에 `/images/people/park-somin.jpg` 라고 적습니다.
   - 권장 크기: 정사각형 또는 4:5, 800px 안팎, 500KB 이하
- 연구 그림은 `public/images/research/` 에 올리고 `research.yaml` 의 `figure:` 에 경로를 적습니다.

---

## 3. 운영 규칙 (권장)

- **main 브랜치 보호**: Settings → Branches → *Add rule* → `main` → *Require a pull request before merging* + *Require status checks* (Build & Deploy) 를 켜 두면, 검사를 통과하지 못한 수정은 합쳐지지 않습니다.
- 저장소 관리 권한(Owner)은 교수님 계정에 두고, 학생은 Member(Write) 로 추가합니다. 졸업생은 Member 에서 제외합니다.
- 매 학기 초에 담당 학생 1명을 정해 뉴스·논문 업데이트를 맡기면 사이트가 낡지 않습니다.

---

## 4. 처음 한 번만: GitHub Pages 켜기

> **검색 노출**은 관리자 페이지 → 페이지 문구 → *검색엔진 설정*(`src/data/site.yaml`)에서 켜고 끕니다. 구글·네이버 소유 확인 코드도 여기에 붙여 넣습니다. 학생·졸업생 페이지는 기본으로 검색에서 빠집니다. 사이트맵 주소는 `https://xict.mju.ac.kr/sitemap.xml` 입니다.

저장소 **Settings → Pages → Build and deployment → Source** 를 **GitHub Actions** 로 바꿉니다. 이후 main 에 반영될 때마다 자동 배포됩니다.

### 학교 도메인(xict.mju.ac.kr) 연결

1. 전산정보원에 **도메인(DNS) 신청서**를 제출해 `xict.mju.ac.kr` 의 **CNAME 레코드 → `m2clxict.github.io`** 를 요청합니다.
   (도메인 탈취 방지를 위해 GitHub 가 안내하는 TXT 인증 레코드도 함께 요청하는 것을 권장합니다: 조직 Settings → Pages → *Add a domain* 에서 값 확인)
2. DNS 가 등록되면 저장소 **Settings → Pages → Custom domain** 에 `xict.mju.ac.kr` 입력 → Save → 인증서가 발급되면 **Enforce HTTPS** 체크.
3. 이 저장소는 GitHub Actions 로 배포하므로 `CNAME` 파일은 **필요 없습니다**(있어도 무시됩니다). 사이트 주소는 배포 시 자동으로 새 도메인으로 바뀝니다.

---

## 5. 내 컴퓨터에서 미리 보기 (선택, 개발자용)

```bash
npm install
npm run dev      # http://localhost:4321
npm run build    # 데이터 검사 + dist/ 생성
```

### 폴더 구조
```
src/data/            ← 내용(YAML). 대부분의 수정은 여기서
src/pages/           ← 페이지(홈, research, projects, publications, people, news)
src/components/      ← 헤더·푸터·홈 3D 영역
src/scripts/scene.js ← 홈 3D 장면(three.js)
src/lib/data.ts      ← 데이터 형식 검사 규칙
public/              ← 사진, 지구 텍스처, 파비콘
migration/           ← 옛 구글 사이트에서 옮겨 온 원문과 변환 스크립트(참고용, 다시 실행할 필요 없음)
```

## 크레딧
- 3D: [three.js](https://threejs.org) (MIT)
- 지구 텍스처: three.js 예제 저장소의 NASA 기반 이미지 (`public/textures/`)
- 글꼴: Space Grotesk, Noto Sans KR (Google Fonts, SIL OFL)

## 6. 메뉴와 3D 장면 고치기 (개발자용)

- **상단 메뉴**: `src/lib/nav.ts` 한 파일에서 메뉴 순서·이름·하위 메뉴(Publications 6개, People 3개)를 바꿉니다.
- **홈 3D 장면**: 우주 부분은 `src/scripts/scene.js`, 지상(위성 지상국·도시·차량·XR 광장)은 `src/scripts/city.js` 입니다. 장(章)별 문구는 `src/data/home.yaml` 에 있습니다. 스크롤 순서는 도시(Physical AI·XR) → V2X·UAV → Cell-Free → 위성 지상국 → 대기권 → 저궤도 위성이고, 3D 장면은 원래 궤도→도시 방향(p 0→1)으로 만들어져 있어 `src/scripts/stage.js` 의 `KNOTS` 표가 스크롤 위치를 장면 위치로 거꾸로 바꿔 줍니다. 첫 화면 카메라는 `city.js` 의 `INTRO`(데스크톱)·`INTRON`(휴대폰), 첫 화면 대기 이미지는 `public/hero_poster.jpg` 입니다.
- **홈 사진 장면**: 광장 → 도로 → 위성 지상국 → 하늘 구간은 **하나의 공간**입니다. 3D 도시(`city.js`)의 벽·지붕에 AI 로 만든 사진 5장(`public/world/p1~p5.webp`)을 제자리에 고정해 붙이고, 사진이 없는 벽은 같은 사진에서 뽑은 재료(`w0` 띠창 · `w1` 창 난 벽 · `w2` 유리 · `w3` 옥상)로 채우고, 카메라 하나가 그 안을 지나갑니다(`src/scripts/world.js`, WebGL2). 사진끼리 바꿔치기하지 않으므로 장면이 튀지 않습니다. 우주부터는 기존 3D 입니다. PC 약 4MB, 휴대폰 약 1.4MB 입니다.
  - **바닥**: `gn`(가까운 도로) · `gf`(도로) · `gs`(지상국 잔디) · `gw`(도시 전체)는 사진에서 잰 치수로 새로 그린 평면도입니다. 광장 바닥만 첫 장면 사진을 그대로 붙입니다.
  - **움직이는 차·로봇·드론**: 사진에서 오려 낸 조각(`sp.webp`)입니다. 차선 위치·속도·차 종류는 `world.js` 의 `LANES` 에서 바꿉니다. 찍힌 방향과 다르게 보이는 자리나 높은 곳에서는, 사진 속 차를 펼쳐 입힌 입체 차(`cars.webp`, 모양은 `cars.json`)로 바뀝니다.
  - **스크롤 길이**: 장면마다 얼마나 스크롤해야 넘어가는지는 `src/scripts/warp.js` 의 표에서 바꿉니다. 전체 길이는 `HomeHero.astro` 의 `.track` 높이(화면의 8.5배)입니다.
  - 휴대폰은 작은 그림(`public/world/s/`, 약 1.4MB)을 받습니다. 그림을 바꾸면 `tools/photo/13_pack.py` 로 두 벌을 다시 만드세요.
  - 카메라 길은 `public/world/path.json`(스크롤 위치별 카메라 위치·보는 점), 통신선·라벨은 `public/world/scene.json` 입니다. 끝점이 `lane` 이면 그 차선을 지나는 차를 따라갑니다. `d` 는 도로 위 드론(`u2`), `a` 는 안테나(`A`~`F`)이며 자리는 `world.js` 의 `FLY`·`SITE` 입니다. 선 종류는 다섯째 값으로 `b`(한 점에 모이는 빔), `w`(기지국끼리 잇는 유선망), 비우면 양방향입니다. 빛이 흐르는 속도는 `world.js` 의 `FLOW` 입니다.
  - 사진을 바꿀 때는 **구도를 똑같이** 유지해야 맞습니다.
  - 만든 스크립트(`tools/photo/`): `0 → 1 → 4(오리기) → 3(묶기) → 7(깊이) → 8(사진·가림) → 9(바닥) → 10(첫 장면 손질) → 11(벽 재료) → 12(입체 차) → 13(용량 줄이기)`. 원본 사진·영상이 있는 작업 컴퓨터에서만 돌아갑니다.
  - 느린 기기에서는 자동으로 해상도를 낮추고, WebGL2 가 없거나 데이터 절약 모드, 휴대폰을 가로로 돌렸을 때는 3D 로 나옵니다.
  - **끄는 법**: 관리자 페이지 → 홈 첫 화면 → '실사 사진 장면 사용' 끄기(`home.yaml` 의 `real_video: false`). 화면 오른쪽 아래 'AI 생성 이미지' 표시는 지우지 마세요.
- **사람 모델**(`public/models/people.json`): 외부 캐릭터를 쓰지 않고 `tools/build_people.py` 로 직접 만든 모델입니다. 옷 색 등을 바꾸려면 `PAL` 을 고치고 `pip install numpy scikit-image fast-simplification` 후 `python3 tools/build_people.py public/models/people.json` 을 실행하세요.
- **어느 폴더에서나 열리는 미리보기 빌드**: `PREVIEW=1 npm run build && python3 tools/relativize.py preview-dist`
