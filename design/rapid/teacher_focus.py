"""Build the premed lecture index and optional route without copying any answer keys."""

import json
import re
from html import escape
from pathlib import Path
from urllib.parse import urlencode


SOURCE = Path(__file__).with_name("premed-focus.json")
CHAPTERS = [1, 4, 5, 6, 7, 14, 15]


def checked_focus(bank):
    data = json.loads(SOURCE.read_text(encoding="utf-8"))
    if bank["course"] != "premed" or [c["number"] for c in data["chapters"]] != CHAPTERS:
        raise ValueError("premed: wrong course or chapter list")
    questions = {
        p["id"] + ":" + q["n"]: q for p in bank["papers"]
        if not p.get("extra") and re.fullmatch(r"w[1-5]", p["id"]) for q in p["items"]
    }
    seen, keys, chapter_of = set(), set(), {}
    for chapter in data["chapters"]:
        for c in chapter["cards"]:
            key = c["id"]
            stamp = re.fullmatch(r"(9\.[123]) (\d\d):([0-5]\d)", c["at"])
            if not stamp or int(stamp[2]) * 60 + int(stamp[3]) >= data["clips"][stamp[1]]["seconds"]:
                raise ValueError(f"{key}: invalid lecture time")
            if key in keys or not re.fullmatch("[a-z-]+", key) or not all(c[f] for f in ("title", "point", "note")):
                raise ValueError(f"{key}: bad lecture card")
            keys.add(key)
            for ref in c["items"] + c.get("review", []):
                q = questions.get(ref)
                if not q or not q.get("a") or q.get("same", ref) in seen:
                    raise ValueError(f"{key}: duplicate or missing original {ref}")
                seen.add(q.get("same", ref))
                graded = bool(q.get("o") and q["proof"] in {"key", "mark"})
                if graded != (ref in c["items"]):
                    raise ValueError(f"{key}: incorrect grading scope for {ref}")
                if graded:
                    chapter_of[ref] = chapter["number"]
    rounds = data["rounds"]
    ids = [ref for r in rounds for ref in r["items"]]
    if (not rounds or len(set(ids)) != len(ids) or not set(ids) <= chapter_of.keys()
            or any(not 1 <= len(r["items"]) <= 10 for r in rounds)
            or len(rounds[0]["items"]) != 10
            or {chapter_of[i] for i in rounds[0]["items"]} != set(CHAPTERS)):
        raise ValueError("premed: invalid teacher groups or incomplete first ten")
    return data


def rapid_focus(bank):
    data = checked_focus(bank)
    cards = [{k: c[k] for k in ("id", "at", "point", "items")}
             for ch in data["chapters"] for c in ch["cards"] if c["items"]]
    value = json.dumps({"rounds": data["rounds"], "cards": cards}, ensure_ascii=False, separators=(",", ":"))
    return '<script id="teacher-focus" type="application/json">' + value.replace("<", "\\u003c") + '</script>\n'


def render_card(c, selected, papers, prompts):
    key = c["id"]
    stamp = c["at"].replace(" ", "&nbsp;")
    out = [
        '<details class="desk-fold">',
        f'<summary id="topic-{key}"><span>{escape(c["title"])} <small class="fold-sub">{stamp}</small></span></summary>',
        '<div class="desk-fold-body">',
        f'<p><strong>{escape(c["point"])}</strong></p>',
    ]
    if "steps" in c:
        out.append('<details><summary>核对老师的算式 · 25:58</summary><ol>')
        out.extend(f'<li>{escape(step)}</li>' for step in c["steps"])
        out.append('</ol></details>')
    out.append(f'<p>{escape(c["note"])}</p>')
    if "table" in c:
        def cell_text(text):
            return escape(text).replace("\n", "<br>")

        out.append(f'<table aria-label="{escape(c["title"])}"><thead><tr>')
        out.extend(f'<th scope="col">{escape(cell)}</th>' for cell in c["table"][0])
        out.append('</tr></thead><tbody>')
        for label, *row in c["table"][1:]:
            head, _, extra = label.partition("\n")
            sub = '<br><small>' + escape(extra) + '</small>' if extra else ''
            out.append(f'<tr><th scope="row">{escape(head)}{sub}</th>' +
                       ''.join(f'<td>{cell_text(cell)}</td>' for cell in row) + '</tr>')
        out.append('</tbody></table>')
    if "link" in c:
        label, href = c["link"]
        out.append(f'<p><a rel="noreferrer" href="{escape(href)}">{escape(label)}</a></p>')
    if prompts:
        # The chapter itself stays short. Only list the matching questions on request.
        if len(prompts) > 1:
            out.append(f'<details><summary>练这部分的视频题 · {len(prompts)} 项</summary>')
        practice = []
        for q in prompts:
            title = "按菌名遮表回忆" if q["id"] == "food-table" else q["title"]
            practice.append(f'<a data-video-ref="{q["id"]}" href="./index.html?video={q["id"]}#video">'
                            f'{escape(title)} · {escape(q["at"])} →</a>')
        out.append('<p>' + ('试做视频题 · ' if len(prompts) == 1 else '') + '<br>'.join(practice) + '</p>')
        if len(prompts) > 1:
            out.append('</details>')
    links = []
    for ref in c["items"] + c.get("review", []):
        paper, n = ref.split(":")
        query = {"set": "focus", "at": ref} if ref in selected else {"paper": paper, "n": n}
        kind = "自核" if ref in c.get("review", []) else "原题"
        label = escape(f'{papers[paper]} · {n}')
        links.append(f'<a href="./rapid.html?{escape(urlencode(query))}" data-original="{ref}">{kind} · {label}</a>')
    if links:
        out.append('<p>' + '<br>'.join(links) + '</p>')
    if key == "food-table":
        out.append('<p><a href="#topic-salmonella">从沙门菌原题开始对照 →</a></p>')
    if key == "insurance":
        out.append('<p><a href="./index.html?video=bill#video">试算老师的 10 万元例题 →</a></p>')
    out.append('</div></details>')
    return out


def apply_guide(source, bank, videos):
    data = checked_focus(bank)
    by_topic = {}
    for group in videos:
        for prompt in group["items"]:
            by_topic.setdefault(prompt["topic"], []).append(prompt)
    infant = next(q for p in bank["papers"] if p["id"] == "ppt6" for q in p["items"] if q["n"] == "P107")
    if "7个月" not in infant["q"] or infant["a"] != "A" or infant["o"][0] != "肝泥":
        raise ValueError("premed: recheck slide 107 against the video before publication")
    selected = {i for r in data["rounds"] for i in r["items"]}
    papers = {p["id"]: p["short"] for p in bank["papers"]}
    out = [
        '<!-- teacher-focus:start -->',
        '<header class="study-hero"><h1>预防医学 · 老师重点</h1></header>',
        '<!-- video-practice:start --><!-- video-practice:end -->',
        '<header class="study-hero" id="teacher">',
        '<h2>按章回看</h2>',
        '<p class="tools"><a href="#video">继续视频题</a> · <a href="./rapid.html?set=focus">配套原题 · 先练 10 题 →</a></p>',
        '</header>',
        '<p><a href="#topic-heat">中暑三型</a> · <a href="#topic-food-table">四种食物中毒</a> · <a href="#topic-bill">医保计算</a></p>',
        '<details class="desk-fold"><summary id="infant-check">一题需自核 · 婴儿辅食的月龄</summary><div class="desk-fold-body">',
        '<p><strong>两处月龄不同。这题退出自动判分。</strong></p>',
        '<p>第 9.3 段 10:57.81 的第 4 题写“女婴，1个月。人工喂养为主。体检发现Hb偏低。目前最适宜添加的辅食是”。</p>',
        '<p>' + '　'.join(f'{chr(65+i)}. {escape(text)}' for i,text in enumerate(infant["o"])) + '</p>',
        '<p>视频标 A。<a href="../supplement/premed.html?paper=ppt6&amp;n=P107">第六章课件第 107 页</a>的第 3 题写的是 <strong>7 个月</strong>，也标 A。'
        '不能把 7 月龄题的答案套给 1 月龄婴儿。辅食通常从 6 月龄开始添加。详见<a href="https://www.who.int/publications/i/item/9789240081864" rel="noreferrer">世界卫生组织辅食指南</a>。</p>',
        '<p><a href="#video">回到视频题 →</a></p></div></details>',
        '<p>先回想，再展开核对。时间从学习通第 9 单元各段视频开头算起。</p>',
    ]
    for ch in data["chapters"]:
        out.extend(['<details class="desk-fold" data-lecture-chapter="{}">'.format(ch["number"]),
                    f'<summary>{escape(ch["title"])} · {escape(ch["topic"])}</summary>',
                    '<div class="desk-fold-body">'])
        for c in ch["cards"]:
            out.extend(render_card(c, selected, papers, by_topic.get(c["id"], [])))
        out.append('</div></details>')
    out.extend([
        '<details class="desk-fold"><summary>三段讲解与选题依据</summary><div class="desk-fold-body">',
        f'<p>2026 年 12 月 27 日复核学习通第 9 单元《{escape(data["unit"])}》。第 8 单元为此前的知识点梳理。</p><ul>',
    ])
    for clip, info in data["clips"].items():
        note = '，04:10 起还讲第五章物理因素' if clip == '9.1' else ''
        out.append(f'<li>{clip} {escape(info["title"])}{note}</li>')
    out.extend([
        '</ul>',
        '<p>视频题先练投影片，再按主题回忆老师的口头提问。“翻页原题”是快速翻页时在画面中出现的题，不能据此推断老师特别强调过。'
        '口述整理和遮表回忆供自己核对。视频中的同题保留投影片选项顺序，'
        '单独保存位置和标记，不重复算入原卷。</p>',
        f'<p>配套原题取自五份已完成原卷。重点路线从中选 {len(selected)} 道有标准答案或满分批阅的选择题，'
        '首组覆盖七章，后面可按组跳选。选题顺序由学习台整理，老师未公布期末题目和分值。</p>',
        '<p>无直接原题的知识点只作回忆。填空和参考答案题另列自核，课堂例题不计分。法规、医保和药名只供核对课堂问法。</p>',
        '</div></details>',
        '<h2>原卷与其他练习</h2>',
        '<p>5 份卷，262 个题次，去重后 231 题。<a href="./rapid.html">练跨卷重现的 31 题</a> · '
        '<a href="./rapid.html?paper=w4">按期中卷练</a> · <a href="./rapid.html?answers=all">原卷答案</a></p>',
        '<!-- teacher-focus:end -->',
    ])
    start, end = out[0], out[-1]
    if source.count(start) != 1 or source.count(end) != 1 or source.index(start) >= source.index(end):
        raise ValueError("premed/index.html: lecture index boundaries missing")
    return source[:source.index(start)] + "\n".join(out) + source[source.index(end) + len(end):]
