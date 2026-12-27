"""Inline the approved v3 Warm Paper × OLED Charcoal desk theme & shell into standalone pages."""

import argparse
import json
import posixpath
import re
from datetime import datetime
from html import escape
from pathlib import Path
from urllib.parse import urlencode

from rapid.teacher_focus import apply_guide, rapid_focus
from rapid.teacher_video import apply_video, checked_video

DESIGN = Path(__file__).resolve().parent
ROOT = DESIGN.parent
RAPID_COURSES = ("xigai", "psych", "premed")
RAPID = {f"{course}/rapid.html": f"{course}-rapid" for course in RAPID_COURSES}
SUPPLEMENTS = {f"supplement/{course}.html": f"supplement-{course}" for course in RAPID_COURSES}
PAGES = {
    **RAPID,
    **SUPPLEMENTS,
    "supplement/index.html": "supplement-index",
    "xigai/index.html": "dec26-x",
    "xigai/quiz.html": "xigai-quiz",
    "psych/final.html": "dec26-p",
    "premed/final.html": "dec26-y",
    "learn/december.html": "dec26-plan",
    "premed/environment.html": "premed-environment",
    "index.html": "imaging-desk",
    "guide.html": "imaging-guide",
    "learn/index.html": "learn",
    "oral-finals/index.html": "oral-index",
    "oral-finals/labs.html": "oral-labs",
    "oral-finals/plan.html": "oral-plan",
    "oral-finals/practice.html": "oral-practice",
    "oral-finals/materials.html": "oral-materials",
    "diagnostics-finals/index.html": "diagnosis-index",
    "diagnostics-finals/plan.html": "diagnosis-plan",
    "diagnostics-finals/practice.html": "diagnosis-practice",
    "diagnostics-finals/outline.html": "diagnosis-outline",
    "diagnostics-finals/cards.html": "diagnosis-cards",
    "diagnostics-finals/materials.html": "diagnosis-materials",
    "真题卡片.html": "imaging-exam",
    "阅片列表.html": "imaging-list",
    "阅片速记.html": "imaging-notes",
    "quiz/index.html": "imaging-quiz",
    "patho/index.html": "patho",
    "patho/lab-review.html": "patho-lab-review",
    "odontogenic/index.html": "odontogenic",
    "premed/index.html": "premed-guide",
    "premed/quiz.html": "premed-quiz",
    "epi/index.html": "epi-guide",
    "epi/quiz.html": "epi-quiz",
    "dental-materials/index.html": "dental-materials-guide",
    "dental-materials/quiz.html": "dental-materials-quiz",
    "pharm/index.html": "pharm",
    "pharm/guide/index.html": "pharm-guide",
    "pharm/mock/index.html": "pharm-mock",
    "pharm/endodontic/index.html": "pharm-endodontic",
    "pharm/perio/index.html": "pharm-perio",
    "psych/index.html": "psych-index",
    "psych/guide.html": "psych-guide",
    "psych/practice.html": "psych-practice",
    "psych/terms.html": "psych-terms",
}
STYLE_BLOCK = re.compile(r'<style id="study-desk-theme">.*?</style>\n?', re.S)
SHELL_BLOCK = re.compile(r'<script id="study-desk-shell">.*?</script>\n?', re.S)
REVIEW_FLOW_BLOCK = re.compile(r'<script id="study-desk-review-flow">.*?</script>\n?', re.S)
SOURCE_FLOW_BLOCK = re.compile(r'<script id="study-desk-source-flow">.*?</script>\n?', re.S)
BODY = re.compile(r"<body\b([^>]*)>")
SEGMENT = re.compile(r'(<nav class="desk-segment"[^>]*>).*?(</nav>)', re.S)
POPOVER = re.compile(r'<div class="desk-popover"[^>]*\bdata-desk-popover\b[^>]*>')
SECTION_MENU = re.compile(r'\n        <nav class="desk-popover-group desk-section-menu".*?</nav>', re.S)
RESUME_ROUTES = re.compile(r'(<script type="application/json" id="desk-resume-routes">).*?(</script>)', re.S)


def apply_psych_checks(source):
    """Keep the source answers intact, using the review page's own self-check mode."""
    bank = json.loads((ROOT / "psych/rapid.json").read_text(encoding="utf-8"))
    # Remove only the wrappers added here, including checks dropped since the last build.
    source = source.replace(' data-check="rapid"', '')
    source = re.sub(r'<!--rapid-note-->.*?<!--/rapid-note-->', '', source, flags=re.S)
    for paper in bank["papers"]:
        for q in paper["items"]:
            if not q.get("peer") or q["proof"] != "dispute":
                continue
            tag = f'<article id="{q["peer"]}" class="question"'
            if source.count(tag + ">") != 1:
                raise ValueError(f'Missing or duplicated reference for {q["peer"]}')
            start = source.index(tag)
            end = source.index("</article>", start)
            card = source[start:end].replace(tag, tag + ' data-check="rapid"', 1)
            split = card.index("</summary>", card.index('<details class="solution">')) + len("</summary>")
            close = card.rindex("</details>")
            query = urlencode({"paper": paper["id"], "n": q["n"]})
            answer = "、".join(c + " " + q["o"][ord(c) - 65] for c in q["a"])
            note = (
                '<!--rapid-note--><p><strong>' + escape(q["basis"] + " · " + answer) + '</strong></p>'
                '<p>' + escape(q["note"]) + '</p><p class="note">' + escape(q["origin"]) + '</p>'
                '<p><a href="../supplement/psych.html?' + escape(query) + '">'
                + escape(paper["short"] + " " + q["n"]) + ' · 对照课件与依据 →</a></p>'
                '<details><summary>展开原题库答案与附解</summary><!--/rapid-note-->'
            )
            card = (card[:split] + note + card[split:close]
                    + '<!--rapid-note--></details><!--/rapid-note-->' + card[close:])
            source = source[:start] + card + source[end:]
    return source


def render_rapid(page):
    """Build original and supplement views from the same reviewed bank per non-core course."""
    folder = DESIGN / "rapid"
    supplement = page in SUPPLEMENTS
    course = Path(page).stem if supplement else posixpath.dirname(page)
    if course not in RAPID_COURSES:
        raise ValueError(f"{page}: unexpected course")
    bank = json.loads((ROOT / course / "rapid.json").read_text(encoding="utf-8"))
    if bank["course"] != course:
        raise ValueError(f"{page}: incorrect course bank")
    fields = {
        "area": "supplement" if supplement else "original",
        "title": "补充练习" if supplement else "原题速刷",
        "subject": escape(bank["subject"]),
        "course": escape(bank["course"]),
        "data": json.dumps(bank, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c"),
        "script": (folder / "rapid.js").read_text(encoding="utf-8").strip(),
        "style": (folder / "rapid.css").read_text(encoding="utf-8").strip(),
        "segments": "",
        "focus": rapid_focus(bank) if page == "premed/rapid.html" else "",
        "video": '<a class="flow-filter-chip" href="./index.html#video">视频题</a>' if page == "premed/rapid.html" else "",
    }
    if supplement:
        fields["segments"] = (
            '<a href="./index.html">补充目录</a>'
            f'<a href="../{course}/rapid.html">回原题</a>'
            '<span aria-current="page">补充练习</span>'
        )
    elif bank["course"] == "xigai":
        fields["segments"] = "\n          " + "\n          ".join([
            f'<a href="./rapid.html?set={mode}" data-track="{mode}">{label}</a>'
            for mode, label in (("single", "单选"), ("multi", "多选"), ("fill", "填空"))
        ] + ['<a href="./quiz.html#essay">论述</a>']) + "\n        "
    template = (folder / "page.html").read_text(encoding="utf-8")
    return re.sub(r"{{([a-z]+)}}", lambda m: fields[m[1]], template)


def site_nav_item(page, label, destination):
    if page == destination:
        if page in {"psych/final.html", "premed/final.html"}:
            return f'<a aria-current="page" href="#practice">{escape(label)}</a>'
        return f'<span aria-current="page">{escape(label)}</span>'
    href = posixpath.relpath(destination, posixpath.dirname(page) or ".")
    if not href.startswith("../"):
        href = "./" + href
    return f'<a href="{escape(href)}">{escape(label)}</a>'


def apply_navigation(source, page, navigation):
    if page == "learn/index.html":
        routes = json.dumps({page_id: p for p, page_id in PAGES.items() if p != page}, ensure_ascii=False)
        source = RESUME_ROUTES.sub(lambda match: match[1] + routes + match[2], source, count=1)
    if not (group := navigation.get(page)):
        return source

    primary = [site_nav_item(page, label, target) for label, target in group["primary"]]
    secondary = [site_nav_item(page, label, target) for label, target in group["secondary"]]
    markup = "\n          " + "\n          ".join(primary) + "\n        "
    source, segments = SEGMENT.subn(lambda match: match[1] + markup + match[2], source, count=1)
    menu = (
        '\n        <nav class="desk-popover-group desk-section-menu" aria-label="本学科其他页面">\n'
        '          <span class="desk-popover-label">本学科其他页面</span>\n'
        '          <div class="desk-popover-actions">\n'
        + "".join(f"            {item}\n" for item in secondary)
        + "          </div>\n        </nav>"
    )
    source = SECTION_MENU.sub("", source, count=1)
    source, popovers = POPOVER.subn(lambda match: match[0] + menu, source, count=1)
    if segments != 1 or popovers != 1:
        raise ValueError(f"{page}: expected primary navigation and a preferences menu")
    return source


def mark_body(match, page_id):
    attrs = match[1]
    classes = re.search(r'\bclass="([^"]*)"', attrs)
    if classes:
        value = " ".join(dict.fromkeys([*classes[1].split(), "study-page"]))
        attrs = attrs[:classes.start(1)] + value + attrs[classes.end(1):]
    else:
        attrs += ' class="study-page"'
    if 'data-desk-page="' not in attrs:
        attrs += f' data-desk-page="{page_id}"'
    return "<body" + attrs + ">"


# Each course is standalone. Only the separate calendar includes multiple subjects.
EXAM_SLOT = re.compile(r"<!-- exams:(board|runtime) -->.*?<!-- /exams -->", re.S)


def exam_events():
    """Static snapshot for no-script readers. Actual placement follows the viewer's clock."""
    config = json.loads((DESIGN / "exams/events.json").read_text(encoding="utf-8"))
    refs = json.loads((DESIGN / "december/plan.json").read_text(encoding="utf-8"))["courses"]
    events = config["events"]
    for key in ("id", "course"):
        if len({e[key] for e in events}) != len(events):
            raise ValueError(f"Duplicate exam {key}")
    if sorted(e["plan"] for e in events if "plan" in e) != sorted(refs):
        raise ValueError("Each December course needs one exam")
    for e in events:
        if "plan" in e:
            src = refs[e["plan"]]
            if src["path"].split("/")[0] != e["course"]:
                raise ValueError("Exam and lesson subjects differ")
            e.update(short=src["name"], **{k: src[k] for k in ("date", "start", "end")})
        for k in ("start", "end"):
            e[k + "_iso"] = e["date"] + "T" + e[k] + ":00+08:00"
        start = datetime.fromisoformat(e["start_iso"])
        end = datetime.fromisoformat(e["end_iso"])
        if end <= start:
            raise ValueError(f"Invalid time interval for {e['id']}")
        e["done"] = end <= datetime.fromisoformat(config["asOf"])
        e["day"] = ("一二三四五六日")[start.weekday()]
        date = e["date"][5:] if e["date"][:4] == config["asOf"][:4] else e["date"]
        e["label"] = f"{date} 周{e['day']} {e['start']}–{e['end']}"
    return sorted(events, key=lambda e: e["start_iso"])


def exam_board(events):
    def row(e):
        title = escape(e["title"])
        link = (f'<a class="exam-title" href="{escape(e["href"])}">{title}</a>'
                if e.get("href") else f'<span class="exam-title">{title}</span>')
        badge = ('data-status="done" data-urgency="past">已结束' if e["done"]
                 else 'data-status="legacy" hidden>')
        extra = ""
        if "secondary" in e:
            label, url, kind = map(escape, e["secondary"])
            extra = f'<a class="desk-tag exam-secondary" data-kind="{kind}" href="{url}">{label}</a>'
        return (
            f'            <li class="exam-item" id="{escape(e["id"])}" data-exam="{escape(e["course"])}"'
            f' data-short-title="{escape(e["short"])}" data-end="{e["end_iso"]}">\n'
            f'              <time class="exam-time" datetime="{e["start_iso"]}">{e["label"]}</time>\n'
            f'              <div class="exam-row">{link}\n'
            f'                <div class="exam-actions"><span class="desk-tag exam-countdown" {badge}</span>{extra}</div>\n'
            f'              </div>\n'
            f'            </li>'
        )

    active = [row(e) for e in events if not e["done"]]
    archived = [row(e) for e in reversed(events) if e["done"]]
    return "\n".join([
        '          <p class="exam-zone">北京时间 · UTC+8</p>',
        '          <ol class="exam-list" id="exam-upcoming">', *active, '          </ol>',
        '          <p id="exam-empty" hidden>本轮考试已全部结束。</p>',
        '          <a class="exam-title" id="dec-plan-link" href="december.html">12 月 15–29 日复习日程 →</a>',
        '          <details class="exam-done-fold" id="exam-done-fold">',
        f'            <summary>已结束 · {len(archived)} 项</summary>',
        '            <ol class="exam-list" id="exam-ended">', *archived, '            </ol>',
        '          </details>',
    ])


def apply_exams(source, page_id):
    # Course plans and historical guides use the same times as the live schedule.
    stamps = {"oral-plan": "oral-finals", "diagnosis-plan": "diagnostics-finals",
              "patho": "patho", "imaging-guide": "imaging", "pharm-guide": "pharm"}
    if page_id in stamps:
        event = next(e for e in exam_events() if e["course"] == stamps[page_id])
        stamp = re.compile(r"<!-- exams:time -->.*?<!-- /exams -->", re.S)
        if len(stamp.findall(source)) != 1:
            raise ValueError(f"{page_id}: missing course exam time")
        when = f'{event["date"]} 周{event["day"]} {event["start"]}–{event["end"]}（北京时间）'
        text = f'<time datetime="{event["start_iso"]}" data-end="{event["end_iso"]}">{when}</time>'
        return stamp.sub(f"<!-- exams:time -->{text}<!-- /exams -->", source)
    scripts = {"learn": "hub.js", "supplement-index": "supplement.js", "dec26-plan": "agenda.js"}
    if page_id not in scripts:
        return source
    if EXAM_SLOT.findall(source) != (["board", "runtime"] if page_id == "learn" else ["runtime"]):
        raise ValueError(f"{page_id}: missing exam sections")
    events = exam_events()
    folder = DESIGN / "exams"
    data = {e["course"]: [e["start_iso"], e["end_iso"]] for e in events
            if page_id == "learn" or "plan" in e}
    clock = (folder / "clock.js").read_text(encoding="utf-8").strip()
    script = (folder / scripts[page_id]).read_text(encoding="utf-8").strip()
    def embed(m):
        if m[1] == "board":
            content = exam_board(events)
        else:
            times = json.dumps(data, separators=(",", ":"))
            content = (f'<script id="exam-runtime">\n(() => {{\n  \'use strict\';\n'
                       f'  const times = {times};\n{clock}\n{script}\n}})();\n</script>')
        return f"<!-- exams:{m[1]} -->\n{content}\n<!-- /exams -->"

    return EXAM_SLOT.sub(embed, source)


DECEMBER_SLOT = re.compile(r"<!-- december:(style|script) -->.*?<!-- /december -->", re.S)


def apply_december(source, page_id):
    if page_id not in {"dec26-x", "dec26-p", "dec26-y", "dec26-plan"}:
        return source
    folder = DESIGN / "december"

    def read(name):
        return (folder / name).read_text(encoding="utf-8").strip()

    course = None if page_id == "dec26-plan" else page_id[-1]

    def payload(key, data):
        text = json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
        return f'<script id="{key}" type="application/json">{text}</script>'

    def embed(match):
        kind = match[1]
        if kind == "style":
            css = read("pages.css" if course else "agenda.css")
            body = f'<style id="december-css">\n{css}\n</style>'
        else:
            plan = json.loads(read("plan.json"))
            if course:
                plan["courses"] = {course: plan["courses"][course]}
                plan["tasks"] = [t for t in plan["tasks"] if t["k"] == course]
            parts = [payload("december-plan", plan),
                     '<script id="december-agenda">\n' + read("agenda.js") + '\n</script>']
            if course:
                prompts = json.loads(read("prompts.json"))[course]
                data = json.loads(re.search(r'id="deck-data">(.*?)</script>', source, re.S)[1])
                if data["id"] != course or len(prompts) != sum(len(u["cards"]) for u in data["units"]):
                    raise ValueError(f"{page_id}: prompt and card sets differ")
                parts.append(payload("short-prompts", prompts))
                parts.append('<script id="december-review">\n' + read("review.js") + '\n</script>')
            body = "\n".join(parts)
        return f"<!-- december:{kind} -->\n{body}\n<!-- /december -->"

    if DECEMBER_SLOT.findall(source) != ["style", "script"]:
        raise ValueError(f"{page_id}: missing December inline slots")
    return DECEMBER_SLOT.sub(embed, source)


def apply_theme(source, page_id, theme, shell, flows):
    source = STYLE_BLOCK.sub("", source, count=1)
    source = SHELL_BLOCK.sub("", source, count=1)
    source = REVIEW_FLOW_BLOCK.sub("", source, count=1)
    source = SOURCE_FLOW_BLOCK.sub("", source, count=1)
    source, bodies = BODY.subn(lambda match: mark_body(match, page_id), source, count=1)
    if bodies != 1 or "</head>" not in source:
        raise ValueError(f"{page_id}: expected a complete HTML document")
    match = re.search(r'\bdata-desk-flow="([^"]+)"', BODY.search(source)[1])
    flow = flows[match[1]] if match else ""
    return source.replace("</head>", theme + shell + flow + "</head>", 1)


def verify_v3_contract(pages, *, candidates=False):
    """Verify v3 Warm Paper / OLED Charcoal UX guardrails for Codex migrations."""
    errors = []
    manifest_path = DESIGN / "pages-manifest.json"
    manifest = {}
    if manifest_path.exists():
        data = json.loads(manifest_path.read_text(encoding="utf-8"))
        manifest = {p["path"]: p for p in data.get("med_imaging_exam", [])}

    for name in pages:
        text = (ROOT / name).read_text(encoding="utf-8")
        meta = manifest.get(name, {})
        if '<style id="study-desk-theme">' not in text:
            errors.append(f"{name}: missing <style id='study-desk-theme'>")
        if '<script id="study-desk-shell">' not in text:
            errors.append(f"{name}: missing <script id='study-desk-shell'>")
        # Keep the first step local to the subject, including on regeneration.
        if PAGES[name] in {"dec26-x", "dec26-p", "dec26-y"}:
            nav = SEGMENT.search(text)
            if not nav or re.search(r'href="(?:\.\./|/|https?:)', nav[0]):
                errors.append(f"{name}: the subject switcher must stay inside this course")
            if not nav or 'href="#practice"' not in nav[0]:
                errors.append(f"{name}: self-test must be a working link back to the current card")
            if name == "xigai/index.html" and nav:
                if (nav[0].count('role="tab"') != 2 or text.count('role="tabpanel"') != 2
                        or 'href="#outline"' not in nav[0] or 'role="tablist"' not in nav[0]):
                    errors.append(f"{name}: both subject tabs must have an operable panel")
            if 'id="dec-agenda"' in text or 'id="after-task"' in text:
                errors.append(f"{name}: keep the cross-course agenda on the schedule page")
            if not 0 < text.find('id="stem"') < text.find('id="outline"'):
                errors.append(f"{name}: a question must precede the outline")
            if re.search(r'<details [^>]*id="(?:outline|sources)"[^>]*\bopen\b', text):
                errors.append(f"{name}: start with reference material folded")
        if meta.get("v3_migrated") or (candidates and meta):
            if 'class="desk-topbar"' not in text:
                errors.append(f"{name}: v3_migrated page missing minimalist .desk-topbar")
            if 'data-desk-theme-toggle' not in text:
                errors.append(f"{name}: v3_migrated page missing OLED/Day theme toggle")
            # Imaging desk must NEVER hog non-imaging page headers
            if meta.get("subject") != "医学影像学":
                topbar_m = re.search(r'<header class="desk-topbar".*?</header>', text, re.S)
                if topbar_m and "阅片工作台" in topbar_m.group(0):
                    errors.append(f"{name}: non-imaging header still contains '阅片工作台'")
            # Quiz pages must not block first question behind uncollapsed controls
            if meta.get("archetype") == "flow-quiz" and not meta.get("archiveJar"):
                if 'class="flow-dock"' not in text:
                    errors.append(f"{name}: flow-quiz missing iPad thumb .flow-dock")
                if 'data-flow-auto-advance' not in text:
                    errors.append(f"{name}: flow-quiz missing auto-advance preference toggle")
    return errors


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Fail if any target page needs regeneration")
    parser.add_argument("--verify", action="store_true", help="Run v3 UX contract checks on target pages")
    parser.add_argument("--page", action="append", choices=PAGES, help="Regenerate/verify specific page(s)")
    args = parser.parse_args()
    css = (DESIGN / "study-desk.css").read_text(encoding="utf-8").strip()
    js = (DESIGN / "study-desk-shell.js").read_text(encoding="utf-8").strip()
    theme = f'<style id="study-desk-theme">\n{css}\n</style>\n'
    shell = f'<script id="study-desk-shell">\n{js}\n</script>\n'
    review = (ROOT / "finals" / "review.js").read_text(encoding="utf-8").strip()
    flow = (DESIGN / "review-flow.js").read_text(encoding="utf-8").strip()
    review_flow = (
        '<script id="study-desk-review-flow">\n'
        'document.addEventListener("DOMContentLoaded", () => {\n'
        f'{review}\n{flow}\n'
        '}, { once: true });\n</script>\n'
    )
    source = (DESIGN / "source-flow.js").read_text(encoding="utf-8").strip()
    flows = {
        "review": review_flow,
        "source": f'<script id="study-desk-source-flow">\n{source}\n</script>\n',
    }
    stale = []
    pages = args.page if args.page else list(PAGES.keys())
    groups = json.loads((DESIGN / "pages-manifest.json").read_text(encoding="utf-8"))["subject_navigation"]
    navigation = {}
    for group in groups:
        destinations = [target for _, target in group["primary"] + group["secondary"]]
        for page in destinations + group.get("additional_pages", []):
            navigation[page] = group
    for name in pages:
        file = ROOT / name
        generated = name in RAPID or name in SUPPLEMENTS
        before = file.read_bytes() if file.exists() or not generated else b""
        source = render_rapid(name) if generated else before.decode("utf-8")
        newline = "\r\n" if "\r\n" in source else "\n"
        updated = apply_theme(source.replace("\r\n", "\n"), PAGES[name], theme, shell, flows)
        if name == "psych/practice.html":
            updated = apply_psych_checks(updated)
        if name in {"learn/index.html", "premed/index.html"}:
            bank = json.loads((ROOT / "premed/rapid.json").read_text(encoding="utf-8"))
            videos = checked_video(bank)
            if name == "premed/index.html":
                updated = apply_guide(updated, bank, videos)
            updated = apply_video(updated, name, videos)
        updated = apply_navigation(updated, name, navigation)
        updated = apply_december(updated, PAGES[name])
        updated = apply_exams(updated, PAGES[name])
        after = updated.replace("\n", newline).encode("utf-8")
        if before != after:
            stale.append(name)
            if not args.check and not args.verify:
                file.write_bytes(after)
    for name in stale:
        print(name)
    if args.verify:
        errors = verify_v3_contract(pages, candidates=bool(args.page))
        for err in errors:
            print("VERIFY FAIL:", err)
        if errors or stale:
            return 1
        print(f"VERIFY OK ({len(pages)} pages)")
        return 0
    return int(args.check and bool(stale))


if __name__ == "__main__":
    raise SystemExit(main())
