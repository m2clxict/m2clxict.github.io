"""One-off migration: turn the text copied from the old Google Site into structured YAML.

Run once:  python3 migration/convert.py
After this, edit the YAML files in src/data/ directly — the raw files are kept only for reference.
"""
import re, pathlib, yaml

ROOT = pathlib.Path(__file__).resolve().parent.parent
RAW = ROOT / "migration" / "raw"
OUT = ROOT / "src" / "data"
(OUT / "publications").mkdir(parents=True, exist_ok=True)

MONTHS = {m: i + 1 for i, m in enumerate(["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"])}
HANGUL_NAME = re.compile(r"^[가-힣]{2,4}(\((남|여)\))?$")
LATIN_NAME = re.compile(r"^(and\s+)?[A-Z][A-Za-z'\-]+(\s+[A-Z][A-Za-z'\-\.]+){0,3}(\s+et al\.)?$|^\.\.\.$|^…$")


class Dumper(yaml.SafeDumper):
    pass


def _str(d, s):
    return d.represent_scalar("tag:yaml.org,2002:str", s, style='"' if (":" in s or "#" in s or s[:1] in "[{&*!|>'\"%@`-? " or s != s.strip()) else None)


Dumper.add_representer(str, _str)


def dump(path, data, header):
    text = yaml.dump(data, Dumper=Dumper, allow_unicode=True, sort_keys=False, width=4000)
    path.write_text(header + "\n" + text, encoding="utf-8")
    print(f"{path.relative_to(ROOT)}: {len(data)} entries")


def clean(s):
    return re.sub(r"\s+", " ", s).strip().strip(",").strip()


def year_of(s):
    ys = re.findall(r"(?<!\d)(19[89]\d|20[0-3]\d)(?!\d)", s)
    return int(ys[-1]) if ys else None


def month_of(s):
    m = re.search(r"\b(19|20)\d{2}[.\-/ ]\s?(\d{1,2})\b", s)
    if m:
        v = int(m.group(2))
        if 1 <= v <= 12:
            return v
    m = re.search(r"\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?", s)
    if m:
        return MONTHS[m.group(1).lower()]
    m = re.search(r"(\d{1,2})월", s)
    if m:
        return int(m.group(1))
    return None


def split_quoted(line):
    """authors, "title," venue  →  (authors, title, venue)"""
    q = [m.start() for m in re.finditer(r"[\"“”]", line)]
    if len(q) >= 2:
        a, b = q[0], q[1]
        authors = clean(line[:a])
        title = clean(line[a + 1:b])
        venue = clean(line[b + 1:])
        return authors, title, venue
    return None


KNOWN = set()


def learn_names():
    for f in RAW.glob("*.txt"):
        for line in f.read_text(encoding="utf-8").splitlines():
            q = split_quoted(re.sub(r"^\[\w+\]\s*", "", line.strip()))
            if q:
                for n in re.split(r",|\band\b", q[0]):
                    n = n.strip()
                    if n:
                        KNOWN.add(n.lower())


def is_name(segs, i):
    if i >= len(segs):
        return False
    s = segs[i].strip()
    if not s:
        return False
    if HANGUL_NAME.match(s) or s in ("...", "…"):
        return True
    if not LATIN_NAME.match(s) or len(s.split()) > 4:
        return False
    core = re.sub(r"^and\s+|\s+et al\.$", "", s).strip()
    if core.lower() in KNOWN or "you" in core.lower().split():
        return True
    return len(core.split()) >= 2 and is_name(segs, i + 1)


def split_unquoted(line):
    segs = []
    for s in line.split(","):
        segs.extend([x for x in re.split(r"\s+and\s+", s.strip())] if re.search(r"^[A-Z][\w-]+ [A-Z][\w-]+\s+and\s+[A-Z]", s.strip()) else [s.strip()])
    authors = []
    i = 0
    while i < len(segs):
        if is_name(segs, i):
            authors.append(segs[i])
            i += 1
        else:
            break
    if i == 0 or i >= len(segs):
        return clean(line), "", ""
    title = segs[i].strip().strip('"')
    venue = clean(", ".join(segs[i + 1:]))
    return ", ".join(authors), title, venue


def pubs(name, kind, has_index):
    out, status = [], "published"
    for raw in (RAW / f"{name}.txt").read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line:
            continue
        if line.startswith("## "):
            status = line[3:].strip()
            continue
        index = None
        m = re.match(r"^\[(\w+)\]\s*", line)
        if m:
            index = m.group(1).upper()
            line = line[m.end():]
        doi = None
        d = re.search(r"\(?\s*https?://(?:dx\.)?doi\.org/(10\.[^\s)]+)\s*\)?", line)
        if d:
            doi = d.group(1).rstrip(".")
            line = (line[:d.start()] + line[d.end():]).strip()
        parts = split_quoted(line) or split_unquoted(line)
        authors, title, venue = parts
        venue = venue.rstrip(".").strip()
        if status == "under-review":
            year = 2026
        else:
            year = year_of(venue) or year_of(line)
        e = {"title": title, "authors": authors, "venue": venue, "year": year}
        mo = month_of(venue)
        if mo:
            e["month"] = mo
        if has_index and index:
            e["index"] = "Scopus" if index == "SCOPUS" else index
        if status != "published":
            e["status"] = status
        if doi:
            e["doi"] = doi
        out.append(e)
    dump(OUT / "publications" / f"{name}.yaml", out,
         f"# {kind}\n# 새 논문은 맨 위에 추가하세요. 필수: title, authors, venue, year  /  선택: month, index(SCI|SCIE|Scopus), status(under-review), doi, url")
    return out


def patents_intl():
    out, sec = [], "granted"
    for raw in (RAW / "international-patents.txt").read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line:
            continue
        if line.startswith("## "):
            sec = line[3:].strip()
            continue
        parts = [p.strip() for p in line.split(" / ", 2)]
        if sec == "filed":
            date, number, title = parts
        else:
            number, date, title = parts
        inv = None
        m = re.search(r"\(([^()]*;[^()]*)\)\s*$", title)
        if m:
            inv = [clean(x) for x in m.group(1).split(";")]
            title = title[:m.start()].strip()
        e = {"title": title.replace("…", "").replace("...", "").strip(), "number": number, "date": date, "status": "pct" if number.startswith("PCT") else ("filed" if sec == "filed" else "granted")}
        cc = re.match(r"^(EP|US|CN|GB|PCT)", number)
        if cc:
            e["office"] = cc.group(1)
        if inv:
            e["inventors"] = ", ".join(inv)
        out.append(e)
    dump(OUT / "publications" / "international-patents.yaml", out,
         "# International patents\n# status: granted | filed | pct   /   office: US | EP | CN | GB | PCT")


def patents_dom():
    out, sec = [], "granted"
    for raw in (RAW / "domestic-patents.txt").read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line:
            continue
        if line.startswith("## "):
            sec = line[3:].strip()
            continue
        date_part, number, title = [p.strip() for p in line.split(" / ", 2)]
        st = "granted"
        m = re.match(r"([\d.]+)\s*\((등록|출원|PCT)\)", date_part)
        if m:
            date_part = m.group(1)
            st = {"등록": "granted", "출원": "filed", "PCT": "pct"}[m.group(2)]
        e = {"title": title, "number": number.replace(" ", ""), "date": date_part, "status": st}
        tm = re.search(r"\(([^()]+)\)\s*$", title)
        if tm:
            inner = tm.group(1)
            names = [x.strip() for x in inner.split(",")]
            if all(HANGUL_NAME.match(n) for n in names):
                e["title"] = title[:tm.start()].strip()
                e["inventors"] = ", ".join(names)
            elif re.search(r"[A-Za-z]{3,}", inner) and not re.search(r"[가-힣]", inner):
                e["title"] = title[:tm.start()].strip()
                e["title_en"] = inner.strip()
        out.append(e)
    dump(OUT / "publications" / "domestic-patents.yaml", out,
         "# Domestic patents (국내 특허)\n# status: granted(등록) | filed(출원) | pct   /   date: YYYY.MM.DD")


def projects():
    out = []
    for raw in (RAW / "projects.txt").read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line:
            continue
        m = re.search(r"\((\d{4}\.\d{2}\.\d{2})\s*-\s*(\d{4}\.\d{2}\.\d{2})\)", line)
        title = clean(line[:m.start()])
        rest = line[m.end():].lstrip(".,").strip()
        number = None
        nm = re.search(r"\((RS-[\w-]+|No\.\s*[\w-]+)\)\s*$", rest)
        if nm:
            number = nm.group(1).replace("No. ", "").strip()
            rest = rest[:nm.start()].strip()
        role = None
        rm = re.search(r"\[([^\]]+)\]", rest)
        if rm:
            role = rm.group(1).strip()
            rest = (rest[:rm.start()] + rest[rm.end():]).strip()
        rest = clean(rest).rstrip("/").strip()
        funder, program = (rest.split(" / ", 1) + [None])[:2] if " / " in rest else (rest, None)
        sub = None
        sm = re.search(r"\(본 과제명:\s*([^)]+)\)", title)
        if sm:
            sub = sm.group(1).strip()
            title = clean(title[:sm.start()])
        e = {"title": title, "start": m.group(1), "end": m.group(2), "funder": clean(funder)}
        if program:
            e["program"] = clean(program)
        if role:
            e["role"] = role
        if number:
            e["number"] = number
        if sub:
            e["parent"] = sub
        out.append(e)
    dump(OUT / "projects.yaml", out,
         "# 연구 과제 — 새 과제는 맨 위에 추가하세요. 진행/종료는 end 날짜로 자동 판단합니다.\n# 필수: title, start(YYYY.MM.DD), end, funder  /  선택: program, role, number, parent")


if __name__ == "__main__":
    learn_names()
    pubs("international-journals", "International journals", True)
    pubs("international-conferences", "International conferences", False)
    pubs("domestic-journals", "Domestic journals (국내 학술지)", False)
    pubs("domestic-conferences", "Domestic conferences (국내 학술대회)", False)
    patents_intl()
    patents_dom()
    projects()
